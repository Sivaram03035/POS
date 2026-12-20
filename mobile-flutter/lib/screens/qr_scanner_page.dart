import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../theme.dart';

class QrScannerPage extends StatefulWidget {
  final String title;
  final String hint;
  const QrScannerPage({
    super.key,
    required this.title,
    this.hint = 'Point the camera at the QR code',
  });

  @override
  State<QrScannerPage> createState() => _QrScannerPageState();
}

class _QrScannerPageState extends State<QrScannerPage> {
  static const MethodChannel _settingsChannel = MethodChannel('pos_add_product/settings');

  bool _handled = false;
  bool _torchOn = false;
  int _generation = 0;
  MobileScannerController _controller = _makeController();

  static MobileScannerController _makeController() => MobileScannerController(
        detectionSpeed: DetectionSpeed.noDuplicates,
        facing: CameraFacing.back,
      );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _restart() {
    _controller.dispose();
    _controller = _makeController();
    _handled = false;
    _torchOn = false;
    setState(() => _generation++);
  }

  Future<void> _openSettings() async {
    try {
      await _settingsChannel.invokeMethod<void>('openAppSettings');
    } on PlatformException {
      // Non-Android platforms do not implement this channel.
    } on MissingPluginException {
      // Older builds without the channel: the user can still open Settings manually.
    }
  }

  void _onDetect(BarcodeCapture capture) {
    if (_handled) return;
    final code = capture.barcodes.firstOrNull?.rawValue;
    if (code == null || code.trim().isEmpty) return;
    _handled = true;
    Navigator.of(context).pop(code.trim());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(widget.title),
        actions: [
          IconButton(
            tooltip: _torchOn ? 'Turn torch off' : 'Turn torch on',
            onPressed: () async {
              if (!_controller.value.isRunning) return;
              await _controller.toggleTorch();
              setState(() => _torchOn = !_torchOn);
            },
            icon: Icon(_torchOn ? Icons.flash_on_rounded : Icons.flash_off_rounded),
          ),
          IconButton(
            tooltip: 'Switch camera',
            onPressed: () {
              if (_controller.value.isRunning) _controller.switchCamera();
            },
            icon: const Icon(Icons.cameraswitch_rounded),
          ),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          MobileScanner(
            key: ValueKey(_generation),
            controller: _controller,
            onDetect: _onDetect,
            placeholderBuilder: (context) => const Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  CircularProgressIndicator(color: Colors.white),
                  SizedBox(height: 14),
                  Text(
                    'Starting camera…',
                    style: TextStyle(color: Colors.white70, fontSize: 13),
                  ),
                ],
              ),
            ),
            errorBuilder: (context, error) => _ScannerError(
              error: error,
              onRetry: _restart,
              onOpenSettings: _openSettings,
            ),
          ),
          IgnorePointer(
            child: CustomPaint(
              painter: _ScanOverlayPainter(),
              child: const SizedBox.expand(),
            ),
          ),
          Positioned(
            left: 24,
            right: 24,
            bottom: 48,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.6),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.white24),
              ),
              child: Row(
                children: [
                  const Icon(Icons.qr_code_scanner_rounded, color: Colors.white, size: 20),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      widget.hint,
                      style: const TextStyle(color: Colors.white, fontSize: 13.5, height: 1.35),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ScannerError extends StatelessWidget {
  const _ScannerError({
    required this.error,
    required this.onRetry,
    required this.onOpenSettings,
  });

  final MobileScannerException error;
  final VoidCallback onRetry;
  final Future<void> Function() onOpenSettings;

  String get _details {
    final message = error.errorDetails?.message;
    if (message != null && message.trim().isNotEmpty) return message.trim();
    final details = error.errorDetails?.details?.toString();
    if (details != null && details.trim().isNotEmpty) return details.trim();
    return '';
  }

  String get _message {
    final detail = _details;
    switch (error.errorCode) {
      case MobileScannerErrorCode.permissionDenied:
        return 'Camera access is blocked. Allow Camera permission in Android '
            'Settings → Apps → POS Add Product → Permissions, then tap Retry.'
            '${detail.isEmpty ? '' : '\n\n$detail'}';
      case MobileScannerErrorCode.unsupported:
        return 'This device does not support camera scanning.'
            '${detail.isEmpty ? '' : '\n\n$detail'}';
      case MobileScannerErrorCode.genericError:
        return 'The camera could not start (${error.errorCode.name}). '
            '${detail.isEmpty ? 'Close other camera apps and try again.' : detail}';
      default:
        return 'The camera could not start (${error.errorCode.name}). '
            '${detail.isEmpty ? 'Please try again.' : detail}';
    }
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 32),
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: Colors.black.withValues(alpha: 0.72),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: Colors.white24),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.videocam_off_rounded, color: Colors.white, size: 38),
            const SizedBox(height: 12),
            const Text(
              'Camera unavailable',
              style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            Text(
              _message,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.white70, fontSize: 13, height: 1.4),
            ),
            const SizedBox(height: 18),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextButton.icon(
                  onPressed: onOpenSettings,
                  icon: const Icon(Icons.settings_rounded, size: 18),
                  label: const Text('Open settings'),
                  style: TextButton.styleFrom(foregroundColor: Colors.white),
                ),
                const SizedBox(width: 8),
                ElevatedButton.icon(
                  onPressed: onRetry,
                  icon: const Icon(Icons.refresh_rounded, size: 18),
                  label: const Text('Retry'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _ScanOverlayPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final overlayPaint = Paint()..color = Colors.black.withValues(alpha: 0.45);
    final boxSize = size.width * 0.68;
    final left = (size.width - boxSize) / 2;
    final top = (size.height - boxSize) / 2 - 40;
    final rect = RRect.fromRectAndRadius(
      Rect.fromLTWH(left, top, boxSize, boxSize),
      const Radius.circular(20),
    );

    final path = Path()..addRect(Rect.fromLTWH(0, 0, size.width, size.height));
    final cutout = Path()..addRRect(rect);
    canvas.drawPath(Path.combine(PathOperation.difference, path, cutout), overlayPaint);

    final borderPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.85)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    canvas.drawRRect(rect, borderPaint);

    final accent = Paint()
      ..color = AppColors.emerald
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    const corner = 28.0;
    // top-left
    canvas.drawLine(Offset(left, top + corner), Offset(left, top + 8), accent);
    canvas.drawLine(Offset(left + 8, top), Offset(left + corner, top), accent);
    // top-right
    canvas.drawLine(Offset(left + boxSize - corner, top), Offset(left + boxSize - 8, top), accent);
    canvas.drawLine(Offset(left + boxSize, top + 8), Offset(left + boxSize, top + corner), accent);
    // bottom-left
    canvas.drawLine(Offset(left, top + boxSize - corner), Offset(left, top + boxSize - 8), accent);
    canvas.drawLine(Offset(left + 8, top + boxSize), Offset(left + corner, top + boxSize), accent);
    // bottom-right
    canvas.drawLine(Offset(left + boxSize - corner, top + boxSize), Offset(left + boxSize - 8, top + boxSize), accent);
    canvas.drawLine(Offset(left + boxSize, top + boxSize - 8), Offset(left + boxSize, top + boxSize - corner), accent);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
