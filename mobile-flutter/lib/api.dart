import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:web_socket_channel/web_socket_channel.dart';

class PosApi {
  final String baseUrl;
  final String sessionKey;
  const PosApi({required this.baseUrl, required this.sessionKey});

  Uri _uri(String path, [Map<String, String>? query]) {
    final q = {'key': sessionKey, ...?query};
    return Uri.parse('$baseUrl$path').replace(queryParameters: q);
  }

  Future<List<Map<String, dynamic>>> listProducts() async {
    final res = await http.get(_uri('/api/mobile-product/list'));
    if (res.statusCode != 200) {
      throw Exception('Failed to load products (${res.statusCode})');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    return List<Map<String, dynamic>>.from(data['products'] ?? []);
  }

  Future<void> addProduct(Map<String, dynamic> payload) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/mobile-product/add'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'key': sessionKey, ...payload}),
    );
    if (res.statusCode != 200) {
      throw Exception(_messageFrom(res) ?? 'Could not save product (${res.statusCode})');
    }
  }

  Future<void> updateProduct(dynamic id, Map<String, dynamic> payload) async {
    final res = await http.put(
      Uri.parse('$baseUrl/api/mobile-product/update/$id'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'key': sessionKey, ...payload}),
    );
    if (res.statusCode != 200) {
      throw Exception(_messageFrom(res) ?? 'Could not update product (${res.statusCode})');
    }
  }

  Future<void> deleteProduct(dynamic id) async {
    final res = await http.delete(
      Uri.parse('$baseUrl/api/mobile-product/delete/$id'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'key': sessionKey}),
    );
    if (res.statusCode != 200) {
      throw Exception(_messageFrom(res) ?? 'Could not delete product (${res.statusCode})');
    }
  }

  String? _messageFrom(http.Response res) {
    try {
      final data = jsonDecode(res.body);
      if (data is Map && data['detail'] is String) return data['detail'] as String;
      if (data is Map && data['message'] is String) return data['message'] as String;
    } catch (_) {}
    return null;
  }
}

/// WebSocket client that connects to the POS sync hub for live state updates.
///
/// Connects to `ws://<host>:8000/ws/sync?role=biller&name=Mobile App` and
/// emits [`PosSyncEvent`] objects whenever the hub broadcasts a state change.
class PosWebSocket {
  static const int _reconnectDelayMs = 4000;

  final String baseUrl;
  final StreamController<PosSyncEvent> _events = StreamController.broadcast();
  final StreamController<PosSyncStatus> _status = StreamController.broadcast();

  WebSocketChannel? _channel;
  Timer? _reconnectTimer;
  Timer? _pingTimer;
  bool _stopped = false;
  String? _clientId;

  PosWebSocket({required this.baseUrl});

  /// Convert HTTP URL to WS URL (http -> ws, https -> wss).
  String _toWsUrl(String httpUrl) {
    final ws = httpUrl.replaceFirst(RegExp(r'^http:'), 'ws:').replaceFirst(RegExp(r'^https:'), 'wss:');
    return '$ws/ws/sync?role=biller&name=Mobile%20App';
  }

  Stream<PosSyncEvent> get events => _events.stream;
  Stream<PosSyncStatus> get status => _status.stream;

  PosSyncStatus _currentStatus = const PosSyncStatus(disconnected: true);

  void _emitStatus({bool? connected, bool? connecting, bool? disconnected, String? error, int? version}) {
    _currentStatus = _currentStatus.copyWith(
      connected: connected ?? _currentStatus.connected,
      connecting: connecting ?? _currentStatus.connecting,
      disconnected: disconnected ?? !((connected ?? _currentStatus.connected)),
      error: error,
      version: version ?? _currentStatus.version,
      lastSyncAt: DateTime.now(),
    );
    _status.add(_currentStatus);
  }

  void start() {
    if (_started) return;
    _started = true;
    _stopped = false;
    _connect();
  }

  bool _started = false;

  void _connect() {
    if (_stopped) return;
    if (_channel != null) return;

    final wsUrl = _toWsUrl(baseUrl);
    _emitStatus(connecting: true, error: null);

    try {
      _channel = WebSocketChannel.connect(Uri.parse(wsUrl));
      _channel!.stream.listen(
        _onMessage,
        onError: (e) {
          _emitStatus(connected: false, connecting: false, error: 'WebSocket error: $e');
          _scheduleReconnect();
        },
        onDone: () {
          _channel = null;
          _stopPing();
          _emitStatus(connected: false, connecting: false);
          if (!_stopped) {
            _scheduleReconnect();
          }
        },
      );
    } catch (e) {
      _emitStatus(connected: false, connecting: false, error: 'Connection failed: $e');
      _scheduleReconnect();
    }
  }

  void _onMessage(dynamic data) {
    try {
      final msg = jsonDecode(data as String) as Map<String, dynamic>;
      final event = msg['event'] as String?;

      if (event == 'pong') return;

      if (msg['client_id'] != null) {
        _clientId = msg['client_id'] as String;
      }
      if (msg['lan_ips'] != null) {
        // LAN info - could be exposed later
      }
      if (msg['terminals'] != null) {
        // Terminal list - could be exposed later
      }

      if (event == 'hello') {
        _emitStatus(
          connected: true,
          connecting: false,
          version: msg['version'] as int?,
        );
        _startPing();
        _events.add(PosSyncEvent.hello(
          clientId: _clientId,
          version: msg['version'] as int?,
          hasState: msg['has_state'] as bool?,
          state: msg['state'] is Map ? Map<String, dynamic>.from(msg['state']) : null,
        ));
      } else if (event == 'state_sync') {
        _emitStatus(
          connected: true,
          connecting: false,
          version: msg['version'] as int?,
        );
        _events.add(PosSyncEvent.stateSync(
          version: msg['version'] as int?,
          updatedAt: msg['updated_at'] as String?,
          state: msg['state'] is Map ? Map<String, dynamic>.from(msg['state']) : null,
          sale: msg['sale'] is Map ? Map<String, dynamic>.from(msg['sale']) : null,
          ret: msg['ret'] is Map ? Map<String, dynamic>.from(msg['ret']) : null,
          customer: msg['customer'] is Map ? Map<String, dynamic>.from(msg['customer']) : null,
        ));
      } else if (event == 'terminals_changed') {
        // Terminal list changed
      }
    } catch (_) {
      // ignore malformed frames
    }
  }

  void _startPing() {
    _stopPing();
    _pingTimer = Timer.periodic(const Duration(seconds: 20), (_) {
      if (_channel != null) {
        try {
          _channel!.sink.add('ping');
        } catch (_) {
          // ignore
        }
      }
    });
  }

  void _stopPing() {
    _pingTimer?.cancel();
    _pingTimer = null;
  }

  void _scheduleReconnect() {
    _reconnectTimer?.cancel();
    if (_stopped) return;
    _reconnectTimer = Timer(const Duration(milliseconds: _reconnectDelayMs), () {
      _reconnectTimer = null;
      _connect();
    });
  }

  void stop() {
    _stopped = true;
    _started = false;
    _reconnectTimer?.cancel();
    _reconnectTimer = null;
    _stopPing();
    _channel?.sink.close();
    _channel = null;
    _emitStatus(connected: false, connecting: false, disconnected: true);
  }

  void dispose() {
    stop();
    _events.close();
    _status.close();
  }
}

class PosSyncEvent {
  final String type; // 'hello' | 'state_sync'
  final int? version;
  final String? updatedAt;
  final bool? hasState;
  final Map<String, dynamic>? state;
  final Map<String, dynamic>? sale;
  final Map<String, dynamic>? ret;
  final Map<String, dynamic>? customer;

  PosSyncEvent.hello({
    this.version,
    this.clientId,
    this.hasState,
    this.state,
  })  : type = 'hello',
        updatedAt = null,
        sale = null,
        ret = null,
        customer = null;

  PosSyncEvent.stateSync({
    this.version,
    this.updatedAt,
    this.state,
    this.sale,
    this.ret,
    this.customer,
  })  : type = 'state_sync',
        hasState = null,
        clientId = null;

  final String? clientId;
}

class PosSyncStatus {
  final bool connected;
  final bool connecting;
  final bool disconnected;
  final String? error;
  final int? version;
  final DateTime? lastSyncAt;

  const PosSyncStatus({
    this.connected = false,
    this.connecting = false,
    this.disconnected = true,
    this.error,
    this.version,
    this.lastSyncAt,
  });

  PosSyncStatus copyWith({
    bool? connected,
    bool? connecting,
    bool? disconnected,
    String? error,
    int? version,
    DateTime? lastSyncAt,
  }) {
    return PosSyncStatus(
      connected: connected ?? this.connected,
      connecting: connecting ?? this.connecting,
      disconnected: disconnected ?? this.disconnected,
      error: error ?? this.error,
      version: version ?? this.version,
      lastSyncAt: lastSyncAt ?? this.lastSyncAt,
    );
  }
}

class PosConnection {
  final String apiBase;
  final String sessionKey;
  final String hostLabel;
  const PosConnection({required this.apiBase, required this.sessionKey, required this.hostLabel});

  static PosConnection? fromQr(String raw) {
    final uri = Uri.tryParse(raw.trim());
    if (uri == null || uri.host.isEmpty) return null;
    final frag = uri.fragment;
    final fragQuery = frag.contains('?') ? frag.split('?').last : frag;
    final params = Uri.splitQueryString(fragQuery);
    final key = params['key'] ?? params['session'] ?? '';
    if (key.isEmpty) return null;
    // The QR now encodes the API origin, so follow its scheme and port. Older
    // QRs used the frontend URL, which had a different port but the same host.
    final scheme = uri.scheme == 'https' ? 'https' : 'http';
    final port = uri.port != 0 ? uri.port : (scheme == 'https' ? 443 : 80);
    final base = '$scheme://${uri.host}:$port';
    return PosConnection(apiBase: base, sessionKey: key, hostLabel: uri.host);
  }
}
