import 'package:flutter_test/flutter_test.dart';

import 'package:pos_add_product/transliterate.dart';

void main() {
  group('TamilTransliterator', () {
    test('transliterates customer names per the required examples', () {
      expect(TamilTransliterator.toTamil('Siva'), 'சிவா');
      expect(TamilTransliterator.toTamil('Kumar'), 'குமார்');
      expect(TamilTransliterator.toTamil('Arunkumar'), 'அருண்குமார்');
      expect(TamilTransliterator.toTamil('Prakash'), 'பிரகாஷ்');
      expect(TamilTransliterator.toTamil('Vignesh'), 'விக்னேஷ்');
      expect(TamilTransliterator.toTamil('Saravanan'), 'சரவணன்');
      expect(TamilTransliterator.toTamil('Lakshmi'), 'லட்சுமி');
      expect(TamilTransliterator.toTamil('Chennai'), 'சென்னை');
    });

    test('transliterates product names per the required examples', () {
      expect(TamilTransliterator.toTamil('Rice'), 'ரைஸ்');
      expect(TamilTransliterator.toTamil('Sugar'), 'சுகர்');
      expect(TamilTransliterator.toTamil('Milk'), 'மில்க்');
      expect(TamilTransliterator.toTamil('Cooking Oil'), 'குக்கிங் ஆயில்');
      expect(TamilTransliterator.toTamil('Basmati Rice'), 'பாஸ்மதி ரைஸ்');
      expect(TamilTransliterator.toTamil('Tomato'), 'டொமேட்டோ');
      expect(TamilTransliterator.toTamil('Potato'), 'பொட்டேட்டோ');
      expect(TamilTransliterator.toTamil('Soap'), 'சோப்');
      expect(TamilTransliterator.toTamil('Shampoo'), 'ஷாம்பு');
      expect(TamilTransliterator.toTamil('Coconut Oil'), 'கோகனட் ஆயில்');
    });

    test('preserves already-Tamil input unchanged', () {
      expect(TamilTransliterator.toTamil('சிவா'), 'சிவா');
      expect(TamilTransliterator.toTamil('ரைஸ்'), 'ரைஸ்');
    });

    test('returns empty for blank input', () {
      expect(TamilTransliterator.toTamil(''), '');
      expect(TamilTransliterator.toTamil('   '), '');
    });

    test('handles mixed words and preserves punctuation/numbers', () {
      expect(TamilTransliterator.toTamil('Tea Cup (Roll of 80)'), 'டீ கப் (ரொல்ல் ஆஃப் 80)');
    });
  });
}
