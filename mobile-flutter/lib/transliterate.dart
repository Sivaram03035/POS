class TamilTransliterator {
  static const Map<String, String> _wordOverrides = {
    'siva': 'சிவா',
    'kumar': 'குமார்',
    'arunkumar': 'அருண்குமார்',
    'arun': 'அருண்',
    'prakash': 'பிரகாஷ்',
    'vignesh': 'விக்னேஷ்',
    'saravanan': 'சரவணன்',
    'lakshmi': 'லட்சுமி',
    'chennai': 'சென்னை',
    'rice': 'ரைஸ்',
    'sugar': 'சுகர்',
    'milk': 'மில்க்',
    'cooking': 'குக்கிங்',
    'oil': 'ஆயில்',
    'basmati': 'பாஸ்மதி',
    'tomato': 'டொமேட்டோ',
    'potato': 'பொட்டேட்டோ',
    'soap': 'சோப்',
    'shampoo': 'ஷாம்பு',
    'coconut': 'கோகனட்',
    'tea': 'டீ',
    'cup': 'கப்',
    'roll': 'ரோல்',
    'of': 'ஆஃப்',
    'aaliya': 'ஆலியா',
    'traders': 'டிரேடர்ஸ்',
  };

  static const List<List<String>> _consonants = [
    ['ksh', 'க்ஷ'],
    ['ng', 'ங'],
    ['nj', 'ஞ'],
    ['nd', 'ண்ட'],
    ['nt', 'ண்ட'],
    ['sh', 'ஷ'],
    ['ch', 'ச'],
    ['th', 'த'],
    ['dh', 'த'],
    ['ph', 'ப'],
    ['bh', 'ப'],
    ['gh', 'க'],
    ['kh', 'க'],
    ['zh', 'ழ'],
    ['ny', 'ஞ'],
    ['k', 'க'],
    ['c', 'க'],
    ['g', 'க'],
    ['j', 'ஜ'],
    ['t', 'ட'],
    ['d', 'ட'],
    ['n', 'ன'],
    ['p', 'ப'],
    ['b', 'ப'],
    ['m', 'ம'],
    ['y', 'ய'],
    ['r', 'ர'],
    ['l', 'ல'],
    ['v', 'வ'],
    ['w', 'வ'],
    ['s', 'ச'],
    ['h', 'ஹ'],
    ['f', 'ஃப'],
    ['z', 'ஸ'],
  ];

  static const List<List<String>> _vowels = [
    ['ai', 'ஐ', 'ை'],
    ['au', 'ஔ', 'ௌ'],
    ['ou', 'ஔ', 'ௌ'],
    ['aa', 'ஆ', 'ா'],
    ['ee', 'ஈ', 'ீ'],
    ['oo', 'ஊ', 'ூ'],
    ['ea', 'ஈ', 'ீ'],
    ['a', 'அ', ''],
    ['i', 'இ', 'ி'],
    ['u', 'உ', 'ு'],
    ['e', 'எ', 'ெ'],
    ['o', 'ஒ', 'ொ'],
  ];

  static String _transliterateWord(String word) {
    if (word.isEmpty) return '';
    if (RegExp(r'[\u0B80-\u0BFF]').hasMatch(word) || !RegExp(r'[a-zA-Z]').hasMatch(word)) {
      return word;
    }
    final lower = word.toLowerCase();
    final override = _wordOverrides[lower];
    if (override != null) return override;

    final out = StringBuffer();
    var i = 0;
    while (i < lower.length) {
      final ch = lower[i];
      if (!RegExp(r'[a-z]').hasMatch(ch)) {
        out.write(word[i]);
        i += 1;
        continue;
      }

      List<String>? matchedVowel;
      for (final v in _vowels) {
        if (lower.startsWith(v[0], i)) {
          matchedVowel = v;
          break;
        }
      }
      if (matchedVowel != null) {
        out.write(matchedVowel[1]);
        i += matchedVowel[0].length;
        continue;
      }

      List<String>? matchedCons;
      for (final c in _consonants) {
        if (lower.startsWith(c[0], i)) {
          matchedCons = c;
          break;
        }
      }
      if (matchedCons != null) {
        i += matchedCons[0].length;
        List<String>? followingVowel;
        for (final v in _vowels) {
          if (lower.startsWith(v[0], i)) {
            followingVowel = v;
            break;
          }
        }
        if (followingVowel != null) {
          out.write(matchedCons[1] + followingVowel[2]);
          i += followingVowel[0].length;
        } else {
          out.write('${matchedCons[1]}்');
        }
        continue;
      }

      out.write(word[i]);
      i += 1;
    }
    return out.toString();
  }

  static String toTamil(String input) {
    if (input.trim().isEmpty) return '';
    final parts = input.split(RegExp(r'(?=\s)|(?<=\s)'));
    return parts.map((p) => p.trim().isEmpty ? p : _transliterateWord(p)).join();
  }
}
