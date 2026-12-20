/// Value used internally by [ChoiceField] for the "Add new…" row.
const String kAddNewChoice = '__pos_add_new__';

/// Catalogue categories seeded from the POS demo catalogue.
const List<String> defaultCategories = [
  'Cup Items',
  'Foil & Sheets',
  'Plates & Bowls',
  'Packaging',
  'Sauces & Condiments',
  'Cleaning',
  'Cutlery',
  'Rolls & Wraps',
  'Grocery',
  'Beverages',
  'Snacks',
  'Dairy & Bakery',
  'Personal Care',
  'Stationery',
  'Household',
  'Uncategorised',
];

/// Units used by the POS catalogue.
const List<String> defaultUnits = [
  'Piece',
  'Packet',
  'Box',
  'Bundle',
  'Roll',
  'Bottle',
  'Kg',
  'Litre',
  'Dozen',
  'Set',
];

/// Merge seed values with values already present in the catalog / created on the
/// phone, keeping a stable, de-duplicated order.
List<String> buildChoices(Iterable<String> seeds, Iterable<String> extras) {
  final seen = <String>{};
  final result = <String>[];
  for (final value in [...seeds, ...extras]) {
    final trimmed = value.trim();
    if (trimmed.isEmpty) continue;
    final key = trimmed.toLowerCase();
    if (seen.add(key)) result.add(trimmed);
  }
  return result;
}
