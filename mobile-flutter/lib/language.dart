import 'package:shared_preferences/shared_preferences.dart';

/// Persists the selected UI language ('en' or 'ta') across app restarts and
/// sessions using [shared_preferences].
class AppLanguage {
  AppLanguage._internal();
  static final AppLanguage instance = AppLanguage._internal();

  SharedPreferences? _prefs;
  String _value = 'en';

  String get value => _value;
  bool get isTamil => _value == 'ta';

  /// Load the persisted language. Safe to call multiple times.
  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    final stored = _prefs!.getString(_kLangKey);
    if (stored != null && (stored == 'en' || stored == 'ta')) {
      _value = stored;
    }
  }

  /// Persist and switch the language. Returns the normalized value.
  Future<void> set(String lang) async {
    final normalized = (lang == 'ta') ? 'ta' : 'en';
    if (_value == normalized) return;
    _value = normalized;
    await _prefs?.setString(_kLangKey, normalized);
  }
}

const String _kLangKey = 'pos_app_language';
