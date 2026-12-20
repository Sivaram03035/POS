/**
 * Offline phonetic English-to-Tamil transliterator.
 * Produces Tamil-script phonetic equivalents (NOT semantic translations).
 */

const WORD_OVERRIDES = {
  siva: 'சிவா',
  kumar: 'குமார்',
  arunkumar: 'அருண்குமார்',
  arun: 'அருண்',
  prakash: 'பிரகாஷ்',
  vignesh: 'விக்னேஷ்',
  saravanan: 'சரவணன்',
  lakshmi: 'லட்சுமி',
  chennai: 'சென்னை',
  rice: 'ரைஸ்',
  sugar: 'சுகர்',
  milk: 'மில்க்',
  cooking: 'குக்கிங்',
  oil: 'ஆயில்',
  basmati: 'பாஸ்மதி',
  tomato: 'டொமேட்டோ',
  potato: 'பொட்டேட்டோ',
  soap: 'சோப்',
  shampoo: 'ஷாம்பு',
  coconut: 'கோகனட்',
  tea: 'டீ',
  cup: 'கப்',
  roll: 'ரோல்',
  of: 'ஆஃப்',
  aaliya: 'ஆலியா',
  traders: 'டிரேடர்ஸ்',
}

const CONSONANTS = [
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
]

const VOWELS = [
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
]

function transliterateWord(word) {
  if (!word) return ''
  // Preserve already-Tamil or non-ASCII words
  if (/[\u0B80-\u0BFF]/.test(word) || !/[a-zA-Z]/.test(word)) {
    return word
  }
  const lower = word.toLowerCase()
  if (WORD_OVERRIDES[lower]) return WORD_OVERRIDES[lower]

  let out = ''
  let i = 0
  while (i < lower.length) {
    const ch = lower[i]
    if (!/[a-z]/.test(ch)) {
      out += word[i]
      i += 1
      continue
    }

    // Try vowel at current position (standalone vowel)
    let matchedVowel = null
    for (const [pat, indep] of VOWELS) {
      if (lower.startsWith(pat, i)) {
        matchedVowel = [pat, indep]
        break
      }
    }
    if (matchedVowel) {
      out += matchedVowel[1]
      i += matchedVowel[0].length
      continue
    }

    // Try consonant
    let matchedCons = null
    for (const [pat, base] of CONSONANTS) {
      if (lower.startsWith(pat, i)) {
        matchedCons = [pat, base]
        break
      }
    }
    if (matchedCons) {
      i += matchedCons[0].length
      let followingVowel = null
      for (const [vPat, , sign] of VOWELS) {
        if (lower.startsWith(vPat, i)) {
          followingVowel = [vPat, sign]
          break
        }
      }
      if (followingVowel) {
        out += matchedCons[1] + followingVowel[1]
        i += followingVowel[0].length
      } else {
        out += matchedCons[1] + '்'
      }
      continue
    }

    out += word[i]
    i += 1
  }
  return out
}

export function transliterateToTamil(input) {
  const text = String(input || '')
  if (!text.trim()) return ''
  return text
    .split(/(\s+)/)
    .map((part) => (/^\s+$/.test(part) ? part : transliterateWord(part)))
    .join('')
}
