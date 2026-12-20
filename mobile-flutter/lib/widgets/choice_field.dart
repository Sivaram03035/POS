import 'package:flutter/material.dart';

import '../options.dart';
import '../theme.dart';

/// A dropdown of existing choices with an inline "Add new…" entry.
///
/// Selecting "Add new…" swaps the dropdown for a text field so the user can
/// type a value. Confirming it selects the value and reports it through
/// [onAdded] so it can be reused for later products.
class ChoiceField extends StatefulWidget {
  final String label;
  final String newLabel;
  final IconData icon;
  final List<String> choices;
  final String value;
  final ValueChanged<String> onChanged;
  final ValueChanged<String>? onAdded;
  final String? Function(String?)? validator;

  const ChoiceField({
    super.key,
    required this.label,
    required this.newLabel,
    required this.icon,
    required this.choices,
    required this.value,
    required this.onChanged,
    this.onAdded,
    this.validator,
  });

  @override
  State<ChoiceField> createState() => _ChoiceFieldState();
}

class _ChoiceFieldState extends State<ChoiceField> {
  bool _adding = false;
  final _newValue = TextEditingController();
  final _focus = FocusNode();

  @override
  void dispose() {
    _newValue.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant ChoiceField oldWidget) {
    super.didUpdateWidget(oldWidget);
    // The parent reset or replaced the value (e.g. Clear form) — close the
    // inline editor so the dropdown reflects the new value.
    if (widget.value != oldWidget.value && _adding) {
      setState(() => _adding = false);
    }
  }

  List<String> get _items {
    final values = [...widget.choices];
    if (widget.value.isNotEmpty &&
        !values.any((v) => v.toLowerCase() == widget.value.toLowerCase())) {
      values.add(widget.value);
    }
    return values;
  }

  void _startAdding() {
    _newValue.clear();
    setState(() => _adding = true);
    WidgetsBinding.instance.addPostFrameCallback((_) => _focus.requestFocus());
  }

  void _submitNew() {
    FocusScope.of(context).unfocus();
    final value = _newValue.text.trim();
    if (value.isEmpty) return;
    widget.onChanged(value);
    widget.onAdded?.call(value);
    setState(() {
      _adding = false;
      _newValue.clear();
    });
  }

  void _cancelAdding() {
    _newValue.clear();
    setState(() => _adding = false);
  }

  @override
  Widget build(BuildContext context) {
    if (_adding) {
      return TextFormField(
        controller: _newValue,
        focusNode: _focus,
        textCapitalization: TextCapitalization.words,
        autofocus: true,
        decoration: InputDecoration(
          labelText: widget.newLabel,
          hintText: 'Type a name and tap the check mark',
          prefixIcon: Icon(widget.icon),
          suffixIcon: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              IconButton(
                tooltip: 'Use this value',
                color: AppColors.emerald,
                onPressed: _submitNew,
                icon: const Icon(Icons.check_circle_rounded),
              ),
              IconButton(
                tooltip: 'Cancel',
                color: AppColors.textMuted,
                onPressed: _cancelAdding,
                icon: const Icon(Icons.close_rounded),
              ),
              const SizedBox(width: 2),
            ],
          ),
        ),
        validator: (v) => (v == null || v.trim().isEmpty) ? 'Enter a ${widget.label.toLowerCase()}' : null,
        onFieldSubmitted: (_) => _submitNew(),
      );
    }

    return DropdownButtonFormField<String>(
      // Rebuild the field state when the parent changes the value (e.g. Clear
      // form); FormField keeps its own value and ignores a changed initialValue.
      key: ValueKey(widget.value),
      initialValue: widget.value,
      isExpanded: true,
      decoration: InputDecoration(
        labelText: widget.label,
        prefixIcon: Icon(widget.icon),
      ),
      items: [
        ..._items.map(
          (v) => DropdownMenuItem<String>(
            value: v,
            child: Text(v, overflow: TextOverflow.ellipsis),
          ),
        ),
        const DropdownMenuItem<String>(
          value: kAddNewChoice,
          child: Row(
            children: [
              Icon(Icons.add_rounded, size: 18, color: AppColors.primary),
              SizedBox(width: 8),
              Text('Add new…', style: TextStyle(color: AppColors.primary, fontWeight: FontWeight.w700)),
            ],
          ),
        ),
      ],
      validator: widget.validator,
      onChanged: (value) {
        if (value == null) return;
        if (value == kAddNewChoice) {
          _startAdding();
          return;
        }
        widget.onChanged(value);
      },
    );
  }
}
