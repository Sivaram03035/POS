import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:pos_add_product/main.dart';

void main() {
  testWidgets('shows the connect screen before pairing', (WidgetTester tester) async {
    await tester.pumpWidget(const PosAddProductApp());

    expect(find.text('Connect to your POS'), findsOneWidget);
    expect(find.text('Scan QR code'), findsOneWidget);
    expect(find.byIcon(Icons.qr_code_scanner_rounded), findsOneWidget);
  });
}
