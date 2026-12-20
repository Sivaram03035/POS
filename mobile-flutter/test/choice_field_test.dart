import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:pos_add_product/widgets/choice_field.dart';

void main() {
  testWidgets('selects an existing choice', (WidgetTester tester) async {
    String selected = 'Piece';
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: Form(
          child: ChoiceField(
            label: 'Unit',
            newLabel: 'New unit',
            icon: Icons.straighten_rounded,
            choices: const ['Piece', 'Kg', 'Litre'],
            value: selected,
            onChanged: (v) => selected = v,
          ),
        ),
      ),
    ));

    await tester.tap(find.text('Piece'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Kg').last);
    await tester.pumpAndSettle();

    expect(selected, 'Kg');
    expect(find.text('Kg'), findsWidgets);
  });

  testWidgets('adds a new choice inline', (WidgetTester tester) async {
    String selected = 'Piece';
    String? added;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: Form(
          child: ChoiceField(
            label: 'Unit',
            newLabel: 'New unit',
            icon: Icons.straighten_rounded,
            choices: const ['Piece', 'Kg'],
            value: selected,
            onChanged: (v) => selected = v,
            onAdded: (v) => added = v,
          ),
        ),
      ),
    ));

    await tester.tap(find.text('Piece'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add new…'));
    await tester.pumpAndSettle();

    expect(find.text('New unit'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField).last, 'Dozen');
    await tester.tap(find.byTooltip('Use this value'));
    await tester.pumpAndSettle();

    expect(selected, 'Dozen');
    expect(added, 'Dozen');
    expect(find.text('New unit'), findsNothing);
  });
}
