import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'language.dart';
import 'l10n.dart';
import 'options.dart';
import 'screens/qr_scanner_page.dart';
import 'theme.dart';
import 'transliterate.dart';
import 'widgets/choice_field.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  runApp(const PosAddProductApp());
}

class PosAddProductApp extends StatefulWidget {
  const PosAddProductApp({super.key});

  @override
  State<PosAddProductApp> createState() => _PosAddProductAppState();
}

class _PosAddProductAppState extends State<PosAddProductApp> {
  @override
  void initState() {
    super.initState();
    AppLanguage.instance.init().then((_) {
      if (mounted) setState(() {});
    });
  }

  Future<void> _switchLanguage(String lang) async {
    await AppLanguage.instance.set(lang);
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'POS Add Product',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      home: HomeScreen(
        language: AppLanguage.instance.value,
        onLanguageChanged: _switchLanguage,
      ),
    );
  }
}

/// Returns the translated string for [key] in the current [lang].
String tt(String key, String lang) => AppStrings.tr(key, lang);

class HomeScreen extends StatefulWidget {
  const HomeScreen({
    super.key,
    required this.language,
    required this.onLanguageChanged,
  });

  final String language;
  final ValueChanged<String> onLanguageChanged;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  PosConnection? _connection;
  PosWebSocket? _ws;
  PosSyncStatus? _wsStatus;
  int _tabIndex = 0;
  List<Map<String, dynamic>> _products = [];
  bool _loadingProducts = false;
  String? _productsError;
  final Set<String> _customCategories = {};
  final Set<String> _customUnits = {};

  List<String> get _categoryChoices => buildChoices(
        defaultCategories,
        [
          ..._customCategories,
          ..._products.map((p) => (p['category'] ?? '').toString()),
        ],
      );

  List<String> get _unitChoices => buildChoices(
        defaultUnits,
        [
          ..._customUnits,
          ..._products.map((p) => (p['unit'] ?? '').toString()),
        ],
      );

  void _rememberChoice(String value, Set<String> store) {
    if (value.trim().isEmpty) return;
    if (!store.any((v) => v.toLowerCase() == value.trim().toLowerCase())) {
      setState(() => store.add(value.trim()));
    }
  }

  PosApi? get _api {
    final c = _connection;
    if (c == null) return null;
    return PosApi(baseUrl: c.apiBase, sessionKey: c.sessionKey);
  }

  Future<void> _scanAndConnect() async {
    final code = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => const QrScannerPage(
          title: 'Connect to POS',
          hint: 'Scan the QR code shown in Admin → Items → Add product via Mobile.',
        ),
      ),
    );
    if (code == null || !mounted) return;
    final conn = PosConnection.fromQr(code);
    if (conn == null) {
      _showSnack('That QR code is not a valid POS connection code.', isError: true);
      return;
    }
    setState(() {
      _connection = conn;
      _tabIndex = 0;
      _products = [];
      _productsError = null;
    });
    _showSnack('Connected to ${conn.hostLabel}', isError: false);
    _startWebSocket(conn.apiBase);
    await _loadProducts();
  }

  void _disconnect() {
    _ws?.dispose();
    _ws = null;
    setState(() {
      _connection = null;
      _products = [];
      _productsError = null;
      _tabIndex = 0;
    });
  }

  void _startWebSocket(String apiBase) {
    _ws?.dispose();
    _ws = PosWebSocket(baseUrl: apiBase);
    _ws!.status.listen((s) {
      if (!mounted) return;
      setState(() => _wsStatus = s);
    });
    _ws!.events.listen((event) {
      if (!mounted) return;
      if (event.type == 'state_sync') {
        // Reload product list whenever the hub broadcasts a state change
        _loadProducts();
      }
    });
    _ws!.start();
  }

  Future<void> _loadProducts() async {
    final api = _api;
    if (api == null) return;
    setState(() {
      _loadingProducts = true;
      _productsError = null;
    });
    try {
      final items = await api.listProducts();
      if (!mounted) return;
      setState(() {
        _products = items;
        _loadingProducts = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loadingProducts = false;
        _productsError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  void _showSnack(String message, {required bool isError}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? AppColors.danger : AppColors.emerald,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final connected = _connection != null;
    return Scaffold(
      appBar: AppBar(
        title: Text(tt('POS Add Product', widget.language)),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: IconButton(
              tooltip: widget.language == 'ta'
                  ? 'Switch to English'
                  : 'Switch to Tamil',
              icon: Icon(
                widget.language == 'ta'
                    ? Icons.translate_rounded
                    : Icons.language_rounded,
                size: 20,
              ),
              onPressed: () => widget.onLanguageChanged(
                widget.language == 'ta' ? 'en' : 'ta',
              ),
            ),
          ),
          if (connected)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: TextButton.icon(
                onPressed: _disconnect,
                style: TextButton.styleFrom(foregroundColor: Colors.white),
                icon: const Icon(Icons.link_off_rounded, size: 18),
                label: Text(tt('Disconnect', widget.language)),
              ),
            ),
        ],
      ),
      body: !connected
          ? _ConnectView(
              onScan: _scanAndConnect,
              language: widget.language,
            )
          : IndexedStack(
              index: _tabIndex,
              children: [
                AddProductTab(
                  api: _api!,
                  hostLabel: _connection!.hostLabel,
                  wsStatus: _wsStatus,
                  categoryChoices: _categoryChoices,
                  unitChoices: _unitChoices,
                  onCategoryAdded: (v) => _rememberChoice(v, _customCategories),
                  onUnitAdded: (v) => _rememberChoice(v, _customUnits),
                  onSaved: _loadProducts,
                  language: widget.language,
                ),
                ProductListTab(
                  api: _api!,
                  products: _products,
                  loading: _loadingProducts,
                  error: _productsError,
                  categoryChoices: _categoryChoices,
                  unitChoices: _unitChoices,
                  onCategoryAdded: (v) => _rememberChoice(v, _customCategories),
                  onUnitAdded: (v) => _rememberChoice(v, _customUnits),
                  onRefresh: _loadProducts,
                  language: widget.language,
                ),
              ],
            ),
      bottomNavigationBar: connected
          ? NavigationBar(
              selectedIndex: _tabIndex,
              onDestinationSelected: (i) {
                setState(() => _tabIndex = i);
                if (i == 1) _loadProducts();
              },
              destinations: [
                NavigationDestination(
                  icon: const Icon(Icons.add_box_outlined),
                  selectedIcon: const Icon(Icons.add_box_rounded),
                  label: tt('Add product', widget.language),
                ),
                NavigationDestination(
                  icon: Badge(
                    isLabelVisible: _products.isNotEmpty,
                    label: Text('${_products.length}'),
                    backgroundColor: AppColors.primary,
                    child: const Icon(Icons.inventory_2_outlined),
                  ),
                  selectedIcon: Badge(
                    isLabelVisible: _products.isNotEmpty,
                    label: Text('${_products.length}'),
                    backgroundColor: AppColors.primary,
                    child: const Icon(Icons.inventory_2_rounded),
                  ),
                  label: tt('Products', widget.language),
                ),
              ],
            )
          : null,
    );
  }
}

class _ConnectView extends StatelessWidget {
  final VoidCallback onScan;
  final String language;
  const _ConnectView({required this.onScan, required this.language});

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  width: 88,
                  height: 88,
                  decoration: const BoxDecoration(
                    color: AppColors.primarySoft,
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.point_of_sale_rounded, size: 44, color: AppColors.primary),
                ),
                const SizedBox(height: 24),
                Text(
                  tt('Connect to your POS', language),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: AppColors.text, height: 1.2),
                ),
                const SizedBox(height: 10),
                Text(
                  tt('Add products from your phone straight into the POS catalog. Scan the pairing QR code to get started.', language),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 14.5, color: AppColors.textSecondary, height: 1.5),
                ),
                const SizedBox(height: 28),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(tt('How to connect', language), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.text)),
                        const SizedBox(height: 14),
                        _StepRow(number: '1', text: tt('On the POS, open Admin → Items.', language)),
                        const SizedBox(height: 10),
                        _StepRow(number: '2', text: tt('Tap "Add product via Mobile" to show the QR code.', language)),
                        const SizedBox(height: 10),
                        _StepRow(number: '3', text: tt('Scan it here. Your phone and POS must be on the same network.', language)),
                        const SizedBox(height: 18),
                        FilledButton.icon(
                          onPressed: onScan,
                          icon: const Icon(Icons.qr_code_scanner_rounded),
                          label: Text(tt('Scan QR code', language)),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.lock_outline_rounded, size: 14, color: AppColors.textMuted),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        tt('Connects over your local network only.', language),
                        style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _StepRow extends StatelessWidget {
  final String number;
  final String text;
  const _StepRow({required this.number, required this.text});

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 24,
          height: 24,
          decoration: const BoxDecoration(color: AppColors.primarySoft, shape: BoxShape.circle),
          alignment: Alignment.center,
          child: Text(number, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.primary)),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text(text, style: const TextStyle(fontSize: 13.5, color: AppColors.textSecondary, height: 1.4)),
          ),
        ),
      ],
    );
  }
}

class AddProductTab extends StatefulWidget {
  final PosApi api;
  final String hostLabel;
  final PosSyncStatus? wsStatus;
  final List<String> categoryChoices;
  final List<String> unitChoices;
  final ValueChanged<String> onCategoryAdded;
  final ValueChanged<String> onUnitAdded;
  final Future<void> Function() onSaved;
  final String language;
  const AddProductTab({
    super.key,
    required this.api,
    required this.hostLabel,
    this.wsStatus,
    required this.categoryChoices,
    required this.unitChoices,
    required this.onCategoryAdded,
    required this.onUnitAdded,
    required this.onSaved,
    required this.language,
  });

  @override
  State<AddProductTab> createState() => _AddProductTabState();
}

class _AddProductTabState extends State<AddProductTab> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _nameTa = TextEditingController();
  final _sku = TextEditingController();
  final _barcode = TextEditingController();
  final _brand = TextEditingController();
  String _category = 'Uncategorised';
  String _unit = 'Piece';
  final _purchase = TextEditingController();
  final _selling = TextEditingController();
  final _mrp = TextEditingController();
  final _discountValue = TextEditingController(text: '0');
  final _stock = TextEditingController(text: '0');
  final _minStock = TextEditingController(text: '5');
  final _expiry = TextEditingController();
  String _discountType = 'percent';
  bool _saving = false;
  bool _nameTaManual = false;

  void _regenerateTamil() {
    final generated = TamilTransliterator.toTamil(_name.text);
    if (generated.isNotEmpty) {
      setState(() {
        _nameTaManual = false;
        _nameTa.text = generated;
      });
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _nameTa, _sku, _barcode, _brand, _purchase, _selling, _mrp, _discountValue, _stock, _minStock, _expiry]) {
      c.dispose();
    }
    super.dispose();
  }

  String get _effectiveSku {
    if (_sku.text.trim().isNotEmpty) return _sku.text.trim();
    final generated = _name.text
        .trim()
        .toUpperCase()
        .replaceAll(RegExp(r'[^A-Z0-9]+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');
    return generated;
  }

  double get _buy => double.tryParse(_purchase.text.trim()) ?? 0;
  double get _sell => double.tryParse(_selling.text.trim()) ?? 0;
  double get _profit => _sell - _buy;
  int get _margin => _sell > 0 ? ((_profit / _sell) * 100).round() : 0;

  Future<void> _scanBarcode() async {
    final code = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => const QrScannerPage(
          title: 'Scan barcode',
          hint: 'Point the camera at the product barcode. It will be filled in automatically.',
        ),
      ),
    );
    if (code != null && mounted) {
      setState(() => _barcode.text = code.trim());
    }
  }

  Future<void> _pickExpiry() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: now,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 10),
      helpText: 'Select expiry date',
      builder: (context, child) {
        return Theme(
          data: Theme.of(context).copyWith(
            colorScheme: Theme.of(context).colorScheme.copyWith(primary: AppColors.primary),
          ),
          child: child!,
        );
      },
    );
    if (picked != null) {
      final dd = picked.day.toString().padLeft(2, '0');
      final mm = picked.month.toString().padLeft(2, '0');
      final yyyy = picked.year.toString();
      setState(() => _expiry.text = '$dd-$mm-$yyyy');
    }
  }

  void _clearForm() {
    _formKey.currentState?.reset();
    _name.clear();
    _nameTa.clear();
    _sku.clear();
    _barcode.clear();
    _category = 'Uncategorised';
    _brand.clear();
    _unit = 'Piece';
    _purchase.clear();
    _selling.clear();
    _mrp.clear();
    _discountValue.text = '0';
    _stock.text = '0';
    _minStock.text = '5';
    _expiry.clear();
    _discountType = 'percent';
    _nameTaManual = false;
    setState(() {});
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final buy = _buy;
    final sell = _sell;
    final mrpVal = double.tryParse(_mrp.text.trim()) ?? sell;

    setState(() => _saving = true);
    try {
      await widget.api.addProduct({
        'name': _name.text.trim(),
        'name_ta': _nameTa.text.trim(),
        'product_id': _effectiveSku,
        'barcode': _barcode.text.trim(),
        'category': _category.trim().isEmpty ? 'Uncategorised' : _category.trim(),
        'brand': _brand.text.trim(),
        'unit': _unit.trim().isEmpty ? 'Piece' : _unit.trim(),
        'purchase_price': (buy * 100).round(),
        'selling_price': (sell * 100).round(),
        'mrp': (mrpVal * 100).round(),
        'discount_type': _discountType,
        'discount_value': int.tryParse(_discountValue.text.trim()) ?? 0,
        'stock': double.tryParse(_stock.text.trim()) ?? 0,
        'min_stock': int.tryParse(_minStock.text.trim()) ?? 5,
        'expiry_date': _expiry.text.trim(),
      });
      if (!mounted) return;
      final savedName = _name.text.trim();
      _clearForm();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('"$savedName" added to catalog'),
          backgroundColor: AppColors.emerald,
          behavior: SnackBarBehavior.floating,
        ),
      );
      await widget.onSaved();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
          backgroundColor: AppColors.danger,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
          children: [
            _ConnectionBanner(hostLabel: widget.hostLabel, wsStatus: widget.wsStatus, language: widget.language),
            const SizedBox(height: 16),
            _SectionCard(
              title: tt('Product details', widget.language),
              icon: Icons.inventory_2_outlined,
              children: [
                TextFormField(
                  controller: _name,
                  textCapitalization: TextCapitalization.words,
                  decoration: InputDecoration(
                    labelText: tt('Product name *', widget.language),
                    hintText: tt('e.g. Tea Cup (Roll of 80)', widget.language),
                    prefixIcon: const Icon(Icons.label_outline_rounded),
                  ),
                  validator: (v) => (v == null || v.trim().isEmpty) ? tt('Product name is required', widget.language) : null,
                  onChanged: (v) {
                    setState(() {});
                    if (!_nameTaManual && v.trim().isNotEmpty) {
                      final generated = TamilTransliterator.toTamil(v);
                      if (generated.isNotEmpty) {
                        _nameTa.text = generated;
                      }
                    } else if (!_nameTaManual && v.trim().isEmpty) {
                      _nameTa.clear();
                    }
                  },
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _nameTa,
                  decoration: InputDecoration(
                    labelText: tt('Product name (Tamil)', widget.language),
                    hintText: tt('தமிழில் பொருளின் பெயர்', widget.language),
                    prefixIcon: const Icon(Icons.translate_rounded),
                    suffixIcon: IconButton(
                      icon: const Icon(Icons.refresh_rounded, size: 20),
                      tooltip: tt('Regenerate Tamil', widget.language),
                      onPressed: _regenerateTamil,
                    ),
                  ),
                  onChanged: (_) => setState(() => _nameTaManual = true),
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _sku,
                  textCapitalization: TextCapitalization.characters,
                  decoration: InputDecoration(
                    labelText: tt('Product ID / SKU', widget.language),
                    hintText: _effectiveSku.isEmpty ? tt('Auto from name', widget.language) : _effectiveSku,
                    helperText: _effectiveSku.isEmpty
                        ? tt('Leave blank to generate from the name.', widget.language)
                        : 'Auto: $_effectiveSku',
                    prefixIcon: const Icon(Icons.tag_rounded),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _barcode,
                        decoration: InputDecoration(
                          labelText: tt('Barcode', widget.language),
                          hintText: tt('Optional', widget.language),
                          prefixIcon: const Icon(Icons.qr_code_2_rounded),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    SizedBox(
                      height: 52,
                      child: OutlinedButton.icon(
                        onPressed: _scanBarcode,
                        icon: const Icon(Icons.qr_code_scanner_rounded, size: 20),
                        label: Text(tt('Scan', widget.language)),
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 52), padding: const EdgeInsets.symmetric(horizontal: 14)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 14),
            _SectionCard(
              title: tt('Organization', widget.language),
              icon: Icons.category_outlined,
              children: [
                ChoiceField(
                  label: tt('Category', widget.language),
                  newLabel: tt('New category', widget.language),
                  icon: Icons.folder_outlined,
                  choices: widget.categoryChoices,
                  value: _category,
                  onChanged: (v) => setState(() => _category = v),
                  onAdded: widget.onCategoryAdded,
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _brand,
                  textCapitalization: TextCapitalization.words,
                  decoration: InputDecoration(
                    labelText: tt('Brand (optional)', widget.language),
                    hintText: tt('Leave empty if not applicable', widget.language),
                    prefixIcon: const Icon(Icons.storefront_outlined),
                  ),
                ),
                const SizedBox(height: 14),
                ChoiceField(
                  label: tt('Unit', widget.language),
                  newLabel: tt('New unit', widget.language),
                  icon: Icons.straighten_rounded,
                  choices: widget.unitChoices,
                  value: _unit,
                  onChanged: (v) => setState(() => _unit = v),
                  onAdded: widget.onUnitAdded,
                ),
              ],
            ),
            const SizedBox(height: 14),
            _SectionCard(
              title: tt('Pricing', widget.language),
              icon: Icons.payments_outlined,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _purchase,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: InputDecoration(
                          labelText: tt('Purchase price', widget.language),
                          prefixText: '₹ ',
                          hintText: '0.00',
                        ),
                        onChanged: (_) => setState(() {}),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _selling,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: InputDecoration(
                          labelText: tt('Selling price *', widget.language),
                          prefixText: '₹ ',
                          hintText: '0.00',
                        ),
                        validator: (v) {
                          final n = double.tryParse((v ?? '').trim());
                          if (n == null || n <= 0) return tt('Enter a selling price', widget.language);
                          return null;
                        },
                        onChanged: (_) => setState(() {}),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _mrp,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(
                    labelText: tt('MRP (optional)', widget.language),
                    prefixText: '₹ ',
                    hintText: tt('Defaults to selling price', widget.language),
                  ),
                ),
                const SizedBox(height: 12),
                _MarginBanner(margin: _margin, profit: _profit, hasPrice: _sell > 0),
                const SizedBox(height: 14),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: _discountType,
                        decoration: InputDecoration(labelText: tt('Discount type', widget.language)),
                        items: const [
                          DropdownMenuItem(value: 'percent', child: Text('Percent (%)')),
                          DropdownMenuItem(value: 'flat', child: Text('Flat (₹)')),
                        ],
                        onChanged: (v) => setState(() => _discountType = v ?? 'percent'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _discountValue,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(labelText: tt('Discount value', widget.language), hintText: '0'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 14),
            _SectionCard(
              title: tt('Stock', widget.language),
              icon: Icons.inventory_outlined,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _stock,
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: InputDecoration(labelText: tt('Opening stock', widget.language), hintText: '0'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _minStock,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(labelText: tt('Low stock alert at', widget.language), hintText: '5'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _expiry,
                  readOnly: true,
                  onTap: _pickExpiry,
                  decoration: InputDecoration(
                    labelText: tt('Expiry date (optional)', widget.language),
                    hintText: 'dd-mm-yyyy',
                    prefixIcon: const Icon(Icons.event_outlined),
                    suffixIcon: _expiry.text.isNotEmpty
                        ? IconButton(
                            tooltip: tt('Clear date', widget.language),
                            icon: const Icon(Icons.close_rounded),
                            onPressed: () => setState(() => _expiry.clear()),
                          )
                        : const Icon(Icons.calendar_today_rounded, size: 18),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: _saving ? null : _save,
              icon: _saving
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.check_circle_outline_rounded),
              label: Text(_saving ? tt('Saving…', widget.language) : tt('Add product', widget.language)),
            ),
            const SizedBox(height: 10),
            TextButton(
              onPressed: _saving ? null : _clearForm,
              child: Text(tt('Clear form', widget.language)),
            ),
          ],
        ),
      ),
    );
  }
}

class _ConnectionBanner extends StatelessWidget {
  final String hostLabel;
  final PosSyncStatus? wsStatus;
  final String language;
  const _ConnectionBanner({required this.hostLabel, this.wsStatus, required this.language});

  @override
  Widget build(BuildContext context) {
    final connected = wsStatus?.connected ?? false;
    final connecting = wsStatus?.connecting ?? false;
    final error = wsStatus?.error;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: connected
            ? AppColors.emeraldSoft
            : connecting
                ? AppColors.amberSoft
                : AppColors.dangerSoft,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: connected
              ? const Color(0xFFA7F3D0)
              : connecting
                  ? const Color(0xFFFFE5B4)
                  : const Color(0xFFFFB3BA),
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(
              color: connected
                  ? AppColors.emerald
                  : connecting
                      ? AppColors.amber
                      : AppColors.danger,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  '${tt('Connected to', language)} $hostLabel',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald),
                ),
                if (error != null && error.isNotEmpty)
                  Text(
                    error,
                    style: const TextStyle(fontSize: 10.5, color: AppColors.danger),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
              ],
            ),
          ),
          Text(
            connected ? tt('Live', language) : connecting ? tt('Connecting…', language) : tt('Disconnected', language),
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: connected ? AppColors.emerald : connecting ? AppColors.amber : AppColors.danger),
          ),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  final String title;
  final IconData icon;
  final List<Widget> children;
  const _SectionCard({required this.title, required this.icon, required this.children});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(8)),
                  child: Icon(icon, size: 18, color: AppColors.primary),
                ),
                const SizedBox(width: 10),
                Text(title, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, color: AppColors.text)),
              ],
            ),
            const SizedBox(height: 16),
            ...children,
          ],
        ),
      ),
    );
  }
}

class _MarginBanner extends StatelessWidget {
  final int margin;
  final double profit;
  final bool hasPrice;
  const _MarginBanner({required this.margin, required this.profit, required this.hasPrice});

  @override
  Widget build(BuildContext context) {
    final positive = profit >= 0;
    final color = positive ? AppColors.emerald : AppColors.danger;
    final bg = positive ? AppColors.emeraldSoft : AppColors.dangerSoft;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)),
      child: Row(
        children: [
          Icon(Icons.trending_up_rounded, size: 18, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              hasPrice ? '$margin% margin · ₹${profit.toStringAsFixed(2)} profit / unit' : 'Enter prices to see margin',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: hasPrice ? color : AppColors.textMuted),
            ),
          ),
        ],
      ),
    );
  }
}

class ProductListTab extends StatefulWidget {
  final PosApi api;
  final List<Map<String, dynamic>> products;
  final bool loading;
  final String? error;
  final List<String> categoryChoices;
  final List<String> unitChoices;
  final ValueChanged<String> onCategoryAdded;
  final ValueChanged<String> onUnitAdded;
  final Future<void> Function() onRefresh;
  final String language;
  const ProductListTab({
    super.key,
    required this.api,
    required this.products,
    required this.loading,
    required this.error,
    required this.categoryChoices,
    required this.unitChoices,
    required this.onCategoryAdded,
    required this.onUnitAdded,
    required this.onRefresh,
    required this.language,
  });

  @override
  State<ProductListTab> createState() => _ProductListTabState();
}

class _ProductListTabState extends State<ProductListTab> {
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _visible {
    final q = _query.trim().toLowerCase();
    if (q.isEmpty) return widget.products;
    return widget.products.where((p) {
      return '${p['name'] ?? ''} ${p['name_ta'] ?? ''} ${p['product_id'] ?? ''} ${p['barcode'] ?? ''} ${p['category'] ?? ''}'
          .toLowerCase()
          .contains(q);
    }).toList();
  }

  Future<void> _openEdit(Map<String, dynamic> product) async {
    final updated = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => EditProductPage(
          api: widget.api,
          product: product,
          categoryChoices: widget.categoryChoices,
          unitChoices: widget.unitChoices,
          onCategoryAdded: widget.onCategoryAdded,
          onUnitAdded: widget.onUnitAdded,
          language: widget.language,
        ),
      ),
    );
    if (updated == true) await widget.onRefresh();
  }

  @override
  Widget build(BuildContext context) {
    final visible = _visible;
    return RefreshIndicator(
      color: AppColors.primary,
      onRefresh: widget.onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  '${widget.products.length} ${widget.products.length == 1 ? tt('product', widget.language) : tt('products', widget.language)} ${tt('in catalog', widget.language)}',
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.text),
                ),
              ),
              IconButton(
                tooltip: tt('Refresh list', widget.language),
                onPressed: widget.onRefresh,
                icon: const Icon(Icons.refresh_rounded),
                color: AppColors.primary,
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            decoration: InputDecoration(
              hintText: tt('Search by name, SKU or barcode', widget.language),
              prefixIcon: const Icon(Icons.search_rounded),
              suffixIcon: const Icon(Icons.tune_rounded),
            ),
            onChanged: (v) => setState(() => _query = v),
          ),
          const SizedBox(height: 14),
          if (widget.loading && widget.products.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 60),
              child: Center(child: CircularProgressIndicator(color: AppColors.primary)),
            )
          else if (widget.error != null && widget.products.isEmpty)
            _ListMessage(
              icon: Icons.cloud_off_rounded,
              title: tt('Could not load products', widget.language),
              message: widget.error!,
              actionLabel: tt('Try again', widget.language),
              onAction: widget.onRefresh,
              isError: true,
            )
          else if (visible.isEmpty)
            _ListMessage(
              icon: _query.isNotEmpty ? Icons.search_off_rounded : Icons.inventory_2_outlined,
              title: _query.isNotEmpty ? tt('No matching products', widget.language) : tt('No products yet', widget.language),
              message: _query.isNotEmpty
                  ? tt('Try a different name, SKU or barcode.', widget.language)
                  : tt('Add your first product from the Add product tab.', widget.language),
            )
          else
            ...visible.map((p) => _ProductCard(product: p, onTap: () => _openEdit(p), language: widget.language)),
        ],
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  final Map<String, dynamic> product;
  final VoidCallback onTap;
  final String language;
  const _ProductCard({required this.product, required this.onTap, required this.language});

  @override
  Widget build(BuildContext context) {
    final price = ((product['selling_price'] ?? 0) as num) / 100.0;
    final stock = product['stock'] ?? 0;
    final unit = (product['unit'] ?? 'Piece').toString();
    final lowStock = (product['min_stock'] ?? 5) as num;
    final isLow = (stock as num) <= lowStock;
    final nameTa = (product['name_ta'] ?? '').toString().trim();
    final barcode = (product['barcode'] ?? '').toString().trim();
    final displayName = language == 'ta' && nameTa.isNotEmpty ? nameTa : (product['name'] ?? tt('Unnamed product', language)).toString();

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(10)),
                  child: const Icon(Icons.local_grocery_store_outlined, color: AppColors.primary, size: 22),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        displayName,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.text),
                      ),
                      if (nameTa.isNotEmpty && language != 'ta') ...[
                        const SizedBox(height: 2),
                        Text(nameTa, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                      ],
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          _Chip(label: '${tt('SKU', language)} ${product['product_id'] ?? '—'}'),
                          if (barcode.isNotEmpty) _Chip(label: barcode, icon: Icons.qr_code_2_rounded),
                          _Chip(label: (product['category'] ?? tt('Uncategorised', language)).toString()),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      '₹${price.toStringAsFixed(2)}',
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.primary),
                    ),
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: isLow ? AppColors.amberSoft : AppColors.emeraldSoft,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        '$stock $unit',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: isLow ? AppColors.amber : AppColors.emerald,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Icon(Icons.chevron_right_rounded, size: 18, color: AppColors.textMuted),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  final String label;
  final IconData? icon;
  const _Chip({required this.label, this.icon});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(color: AppColors.surfaceAlt, borderRadius: BorderRadius.circular(5), border: Border.all(color: AppColors.border)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 11, color: AppColors.textMuted),
            const SizedBox(width: 4),
          ],
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 130),
            child: Text(
              label,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 10.5, color: AppColors.textSecondary),
            ),
          ),
        ],
      ),
    );
  }
}

class _ListMessage extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final bool isError;
  const _ListMessage({
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
    this.isError = false,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 56, horizontal: 24),
      child: Column(
        children: [
          Container(
            width: 72,
            height: 72,
            decoration: BoxDecoration(
              color: isError ? AppColors.dangerSoft : AppColors.primarySoft,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 34, color: isError ? AppColors.danger : AppColors.primary),
          ),
          const SizedBox(height: 18),
          Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.text)),
          const SizedBox(height: 8),
          Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: AppColors.textSecondary, height: 1.5)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 18),
            OutlinedButton(onPressed: onAction, child: Text(actionLabel!)),
          ],
        ],
      ),
    );
  }
}

class EditProductPage extends StatefulWidget {
  final PosApi api;
  final Map<String, dynamic> product;
  final List<String> categoryChoices;
  final List<String> unitChoices;
  final ValueChanged<String> onCategoryAdded;
  final ValueChanged<String> onUnitAdded;
  final String language;
  const EditProductPage({
    super.key,
    required this.api,
    required this.product,
    required this.categoryChoices,
    required this.unitChoices,
    required this.onCategoryAdded,
    required this.onUnitAdded,
    required this.language,
  });

  @override
  State<EditProductPage> createState() => _EditProductPageState();
}

class _EditProductPageState extends State<EditProductPage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _nameTa;
  late final TextEditingController _barcode;
  late final TextEditingController _brand;
  late String _category;
  late String _unit;
  late final TextEditingController _purchase;
  late final TextEditingController _selling;
  late final TextEditingController _stock;
  bool _saving = false;
  bool _nameTaManual = false;

  @override
  void initState() {
    super.initState();
    final p = widget.product;
    _name = TextEditingController(text: '${p['name'] ?? ''}');
    _nameTa = TextEditingController(text: '${p['name_ta'] ?? ''}');
    // Preserve an existing Tamil name so we never overwrite it on edit.
    _nameTaManual = _nameTa.text.trim().isNotEmpty;
    _barcode = TextEditingController(text: '${p['barcode'] ?? ''}');
    _category = '${p['category'] ?? 'Uncategorised'}';
    _unit = '${p['unit'] ?? 'Piece'}';
    _brand = TextEditingController(text: '${p['brand'] ?? ''}');
    _purchase = TextEditingController(text: (((p['purchase_price'] ?? 0) as num) / 100.0).toStringAsFixed(2));
    _selling = TextEditingController(text: (((p['selling_price'] ?? 0) as num) / 100.0).toStringAsFixed(2));
    _stock = TextEditingController(text: '${p['stock'] ?? 0}');
  }

  void _regenerateTamil() {
    final generated = TamilTransliterator.toTamil(_name.text);
    if (generated.isNotEmpty) {
      setState(() {
        _nameTaManual = false;
        _nameTa.text = generated;
      });
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _nameTa, _barcode, _brand, _purchase, _selling, _stock]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final buy = double.tryParse(_purchase.text.trim()) ?? 0;
    final sell = double.tryParse(_selling.text.trim()) ?? 0;
    setState(() => _saving = true);
    try {
      await widget.api.updateProduct(widget.product['id'], {
        'name': _name.text.trim(),
        'name_ta': _nameTa.text.trim(),
        'barcode': _barcode.text.trim(),
        'category': _category.trim().isEmpty ? 'Uncategorised' : _category.trim(),
        'unit': _unit.trim().isEmpty ? 'Piece' : _unit.trim(),
        'brand': _brand.text.trim(),
        'purchase_price': (buy * 100).round(),
        'selling_price': (sell * 100).round(),
        'mrp': (sell * 100).round(),
        'stock': double.tryParse(_stock.text.trim()) ?? 0,
      });
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Product updated'),
          backgroundColor: AppColors.emerald,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
          backgroundColor: AppColors.danger,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tt('Edit product', widget.language))),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            children: [
              _SectionCard(
                title: tt('Product details', widget.language),
                icon: Icons.inventory_2_outlined,
                children: [
                  TextFormField(
                    controller: _name,
                    decoration: InputDecoration(
                      labelText: tt('Product name *', widget.language),
                      prefixIcon: const Icon(Icons.label_outline_rounded),
                    ),
                    validator: (v) => (v == null || v.trim().isEmpty) ? tt('Product name is required', widget.language) : null,
                    onChanged: (v) {
                      setState(() {});
                      if (!_nameTaManual && v.trim().isNotEmpty) {
                        final generated = TamilTransliterator.toTamil(v);
                        if (generated.isNotEmpty) {
                          _nameTa.text = generated;
                        }
                      } else if (!_nameTaManual && v.trim().isEmpty) {
                        _nameTa.clear();
                      }
                    },
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _nameTa,
                    decoration: InputDecoration(
                      labelText: tt('Product name (Tamil)', widget.language),
                      prefixIcon: const Icon(Icons.translate_rounded),
                      suffixIcon: IconButton(
                        icon: const Icon(Icons.refresh_rounded, size: 20),
                        tooltip: tt('Regenerate Tamil', widget.language),
                        onPressed: _regenerateTamil,
                      ),
                    ),
                    onChanged: (_) => setState(() => _nameTaManual = true),
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _barcode,
                    decoration: InputDecoration(labelText: tt('Barcode', widget.language), prefixIcon: const Icon(Icons.qr_code_2_rounded)),
                  ),
                  const SizedBox(height: 14),
                  ChoiceField(
                    label: tt('Category', widget.language),
                    newLabel: tt('New category', widget.language),
                    icon: Icons.folder_outlined,
                    choices: widget.categoryChoices,
                    value: _category,
                    onChanged: (v) => setState(() => _category = v),
                    onAdded: widget.onCategoryAdded,
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _brand,
                    textCapitalization: TextCapitalization.words,
                    decoration: InputDecoration(
                      labelText: tt('Brand (optional)', widget.language),
                      hintText: tt('Leave empty if not applicable', widget.language),
                      prefixIcon: const Icon(Icons.storefront_outlined),
                    ),
                  ),
                  const SizedBox(height: 14),
                  ChoiceField(
                    label: tt('Unit', widget.language),
                    newLabel: tt('New unit', widget.language),
                    icon: Icons.straighten_rounded,
                    choices: widget.unitChoices,
                    value: _unit,
                    onChanged: (v) => setState(() => _unit = v),
                    onAdded: widget.onUnitAdded,
                  ),
                ],
              ),
              const SizedBox(height: 14),
              _SectionCard(
                title: tt('Pricing & stock', widget.language),
                icon: Icons.payments_outlined,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextFormField(
                          controller: _purchase,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: InputDecoration(labelText: tt('Purchase price', widget.language), prefixText: '₹ '),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: TextFormField(
                          controller: _selling,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: InputDecoration(labelText: tt('Selling price *', widget.language), prefixText: '₹ '),
                          validator: (v) {
                            final n = double.tryParse((v ?? '').trim());
                            if (n == null || n <= 0) return tt('Enter a selling price', widget.language);
                            return null;
                          },
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _stock,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(labelText: tt('Stock quantity', widget.language), prefixIcon: const Icon(Icons.inventory_outlined)),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              FilledButton.icon(
                onPressed: _saving ? null : _save,
                icon: _saving
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.save_outlined),
                label: Text(_saving ? tt('Saving…', widget.language) : tt('Save changes', widget.language)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
