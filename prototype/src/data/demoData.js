/**
 * Demo catalogue + deterministic sample transactions.
 *
 * The first 62 rows come from the store's real "Aaliya Traders Stock list"
 * (name, pack/unit, cost price, selling price, available quantity). Rows with
 * no printed price were given sample prices and are clearly demo data. A further
 * 38 household/retail lines bring the sample catalogue to 100 products so the
 * dashboard, reports and low-stock alerts have realistic spread.
 *
 * Nothing here is random at runtime: a fixed seed keeps charts and totals stable
 * across reloads and machines.
 */
import { DEFAULT_LOGO } from './logo.js'
import { computeBillTotals } from '../utils/billing.js'
import { buildInvoiceNo } from '../utils/invoice.js'
import { nowISO, todayKey, addDays, dateKey, clampToPast } from '../utils/date.js'
import { debtDueDate } from '../services/debtService.js'
import { buildBusinessSeed, PRIMARY_COMPANY_ID } from './businessData.js'

/* ------------------------------------------------------------------ rng */
function mulberry32(seed) {
  let a = seed >>> 0
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)]
const between = (rng, min, max) => min + Math.floor(rng() * (max - min + 1))

/* ------------------------------------------------------------- catalogue */
const CATEGORY_META = {
  'Cup Items': { brand: 'Aaliya', prefix: 'CUP' },
  'Foil & Sheets': { brand: 'FreshWrap', prefix: 'FSH' },
  'Plates & Bowls': { brand: 'Aaliya', prefix: 'PLT' },
  Packaging: { brand: 'PackPro', prefix: 'PKG' },
  'Sauces & Condiments': { brand: "Ching's", prefix: 'SAU' },
  Cleaning: { brand: 'Scotch-Brite', prefix: 'CLN' },
  Cutlery: { brand: 'Aaliya', prefix: 'CTL' },
  'Rolls & Wraps': { brand: 'FreshWrap', prefix: 'ROL' },
  Grocery: { brand: 'Tata', prefix: 'GRO' },
  Beverages: { brand: 'Amul', prefix: 'BEV' },
  Snacks: { brand: 'Britannia', prefix: 'SNK' },
  'Dairy & Bakery': { brand: 'Amul', prefix: 'DRY' },
  'Personal Care': { brand: 'Dettol', prefix: 'PRS' },
  Stationery: { brand: 'Classmate', prefix: 'STA' },
  Household: { brand: 'GoodHome', prefix: 'HHD' },
}

export const CATEGORY_NAMES = Object.keys(CATEGORY_META)

// [name, category, unit, cost ₹, sell ₹, stock, gst?]
const REAL_STOCK = [
  ['Tea Cup', 'Cup Items', 'Roll', 23, 27, 100],
  ['Coffee Cup', 'Cup Items', 'Roll', 34, 40, 100],
  ['Juice Cup', 'Cup Items', 'Roll', 50, 65, 20],
  ['Jigarthanda Cup', 'Cup Items', 'Roll', 145, 190, 35],
  ['Dalcha Cup', 'Cup Items', 'Roll', 80, 110, 60],
  ['Butter Sheet (10 x 10)', 'Foil & Sheets', 'Packet', 75, 85, 30],
  ['Butter Sheet (12 x 12)', 'Foil & Sheets', 'Packet', 75, 85, 30],
  ['Silver Sheet (10 x 10)', 'Foil & Sheets', 'Packet', 55, 65, 1],
  ['Silver Sheet (12 x 12)', 'Foil & Sheets', 'Packet', 55, 65, 45],
  ["White Plate 6'", 'Plates & Bowls', 'Bundle', 48, 90, 90],
  ["Silver Plate 6'", 'Plates & Bowls', 'Bundle', 72, 110, 0],
  ["Silver Plate 7'", 'Plates & Bowls', 'Bundle', 82, 125, 0],
  ["Silver Plate 8'", 'Plates & Bowls', 'Bundle', 95, 145, 5],
  ["Silver Plate 9'", 'Plates & Bowls', 'Bundle', 110, 165, 5],
  ["Silver Plate 10'", 'Plates & Bowls', 'Bundle', 128, 195, 5],
  ["Silver Plate 12'", 'Plates & Bowls', 'Bundle', 152, 230, 5],
  ['Aluminium cover (5x7)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Aluminium cover (6x8)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Aluminium cover (6x9)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Aluminium cover (7x9)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Aluminium cover (7x10)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Aluminium cover (9x12)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Aluminium cover (8x10)', 'Packaging', 'Kilo', 230, 300, 0],
  ['Biriyani Container', 'Packaging', 'Box', 310, 360, 10],
  ['HM Cover 3.5x5', 'Packaging', 'Packet', 80, 105, 10],
  ['Hm Cover 4x6', 'Packaging', 'Packet', 80, 110, 50],
  ['HM Cover 5x7', 'Packaging', 'Packet', 80, 115, 90],
  ['HM Cover 6x9', 'Packaging', 'Packet', 80, 115, 90],
  ['HM cover 8x11', 'Packaging', 'Packet', 80, 115, 90],
  ['Cover10x13', 'Packaging', 'Bundle', 75, 95, 10],
  ['Cover13x16', 'Packaging', 'Bundle', 160, 190, 10],
  ['Cover16x20', 'Packaging', 'Bundle', 280, 350, 10],
  ['Cover17x23', 'Packaging', 'Bundle', 320, 400, 10],
  ['Black cover (small)', 'Packaging', 'Kilo', 40, 55, 100],
  ['Black Cover (big)', 'Packaging', 'Kilo', 40, 55, 100],
  ['Tomato Sauce (Bottle)', 'Sauces & Condiments', 'Bottle', 28, 45, 15],
  ['Tomato Sauce (Bundle)', 'Sauces & Condiments', 'Bundle', 48, 65, 48],
  ['Green Chilli Sauce (Bottle)', 'Sauces & Condiments', 'Bottle', 28, 45, 24],
  ['Green Chilli Sauce (Bundle)', 'Sauces & Condiments', 'Bundle', 48, 65, 36],
  ['Soya Sauce', 'Sauces & Condiments', 'Bottle', 38, 45, 24],
  ['Dark Soya', 'Sauces & Condiments', 'Bottle', 40, 50, 5],
  ['Vinegar', 'Sauces & Condiments', 'Bottle', 18, 25, 24],
  ['Red Chilli Sauce', 'Sauces & Condiments', 'Bottle', 40, 50, 5],
  ['Broom 5g', 'Cleaning', 'Piece', 86, 120, 20],
  ['Broom 5D', 'Cleaning', 'Piece', 82, 100, 20],
  ['Mop', 'Cleaning', 'Piece', 105, 150, 25],
  ['Wiper', 'Cleaning', 'Piece', 85, 120, 6],
  ['Celling Brush', 'Cleaning', 'Piece', 68, 110, 10],
  ['White Brush', 'Cleaning', 'Piece', 95, 130, 1],
  ['Bathroom brush', 'Cleaning', 'Piece', 45, 85, 7],
  ['Round Bathroom Brush', 'Cleaning', 'Piece', 50, 80, 7],
  ['Paper Roll', 'Rolls & Wraps', 'Roll', 72, 110, 148],
  ['Aluminium Roll', 'Rolls & Wraps', 'Roll', 80, 130, 6],
  ['Cling Wrap roll BIG', 'Rolls & Wraps', 'Roll', 50, 80, 6],
  ['Cling Wrap roll SMALL', 'Rolls & Wraps', 'Roll', 30, 60, 7],
  ['Spoon SMALL', 'Cutlery', 'Packet', 17, 25, 10],
  ['Spoon MEDIUM', 'Cutlery', 'Packet', 15, 25, 10],
  ['Spoon LARGE', 'Cutlery', 'Packet', 20, 30, 10],
  ['Soup Spoon', 'Cutlery', 'Packet', 45, 55, 10],
  ['TATA salt', 'Grocery', 'Packet', 25, 30, 9],
  ['Pepper White', 'Grocery', 'Packet', 45, 65, 20],
  ['Pepper Black', 'Grocery', 'Packet', 45, 65, 60],
]

const RETAIL_ROWS = [
  ['Tata Tea Premium 250g', 'Beverages', 'Packet', 120, 150, 40, 5, 'Tata Tea'],
  ['Nescafe Classic 50g', 'Beverages', 'Piece', 190, 230, 25, 18, 'Nescafe'],
  ['Amul Taaza Milk 1L', 'Beverages', 'Packet', 62, 68, 60, 0, 'Amul'],
  ['Real Orange Juice 1L', 'Beverages', 'Bottle', 95, 120, 35, 12, 'Real'],
  ['Coca-Cola 750ml', 'Beverages', 'Bottle', 34, 40, 48, 28, 'Coca-Cola'],
  ['Bisleri Water 1L', 'Beverages', 'Bottle', 12, 20, 120, 18, 'Bisleri'],
  ['Lays Classic 52g', 'Snacks', 'Packet', 15, 20, 200, 12, 'Lays'],
  ['Kurkure Masala 90g', 'Snacks', 'Packet', 20, 25, 150, 12, 'Kurkure'],
  ['Parle-G 250g', 'Snacks', 'Packet', 23, 30, 80, 18, 'Parle'],
  ['Good Day Cashew 200g', 'Snacks', 'Packet', 35, 45, 70, 18, 'Britannia'],
  ['Haldiram Bhujia 200g', 'Snacks', 'Packet', 42, 55, 40, 12, 'Haldiram'],
  ['Dairy Milk 55g', 'Snacks', 'Piece', 35, 45, 100, 18, 'Cadbury'],
  ['Amul Butter 500g', 'Dairy & Bakery', 'Packet', 265, 295, 30, 12, 'Amul'],
  ['Amul Cheese Slices 200g', 'Dairy & Bakery', 'Packet', 125, 150, 25, 12, 'Amul'],
  ['Britannia Brown Bread 400g', 'Dairy & Bakery', 'Packet', 25, 40, 20, 5, 'Britannia'],
  ['Aashirvaad Atta 5kg', 'Grocery', 'Packet', 250, 310, 35, 0, 'Aashirvaad'],
  ['India Gate Basmati 5kg', 'Grocery', 'Packet', 480, 560, 25, 5, 'India Gate'],
  ['Fortune Sunflower Oil 1L', 'Grocery', 'Bottle', 130, 155, 45, 5, 'Fortune'],
  ['Toor Dal 1kg', 'Grocery', 'Packet', 135, 160, 50, 0, 'Aaliya'],
  ['Sugar 1kg', 'Grocery', 'Packet', 42, 52, 60, 5, 'Madhur'],
  ['Iodised Salt 1kg', 'Grocery', 'Packet', 18, 25, 80, 0, 'Tata'],
  ['Turmeric Powder 200g', 'Grocery', 'Packet', 32, 42, 55, 5, 'Everest'],
  ['Colgate Strong Teeth 200g', 'Personal Care', 'Piece', 88, 105, 40, 18, 'Colgate'],
  ['Dove Shampoo 340ml', 'Personal Care', 'Bottle', 280, 340, 22, 18, 'Dove'],
  ['Lux Soap 100g', 'Personal Care', 'Piece', 32, 45, 75, 18, 'Lux'],
  ['Dettol Handwash 200ml', 'Personal Care', 'Bottle', 55, 70, 36, 18, 'Dettol'],
  ['Surf Excel 1kg', 'Personal Care', 'Packet', 105, 130, 42, 18, 'Surf Excel'],
  ['Vim Dishwash Liquid 500ml', 'Household', 'Bottle', 110, 140, 30, 18, 'Vim'],
  ['Garbage Bags 30L', 'Household', 'Packet', 55, 75, 44, 18, 'GoodHome'],
  ['Mosquito Repellent Refill', 'Household', 'Piece', 65, 85, 28, 18, 'GoodKnight'],
  ['Match Box (10 pack)', 'Household', 'Packet', 20, 30, 60, 18, 'Homelite'],
  ['Classmate Notebook 200pg', 'Stationery', 'Piece', 45, 60, 65, 12, 'Classmate'],
  ['Reynolds Pen (10 pack)', 'Stationery', 'Packet', 50, 70, 40, 12, 'Reynolds'],
  ['A4 Paper 500 sheets', 'Stationery', 'Bundle', 280, 350, 25, 12, 'JK Copier'],
  ['Fevicol 200g', 'Stationery', 'Piece', 65, 85, 18, 18, 'Fevicol'],
  ['Stapler 24/6', 'Stationery', 'Piece', 95, 140, 15, 18, 'Kangaro'],
  ['File Folder', 'Stationery', 'Piece', 12, 20, 50, 12, 'Solo'],
  ['Cello Tape 1 inch', 'Stationery', 'Piece', 25, 40, 35, 18, 'Cello'],
  ['Aluminium Foil 72m', 'Household', 'Piece', 210, 265, 20, 18, 'FreshWrap'],
]

/**
 * Tamil names for the bundled catalogue. Products can carry both an English
 * and a Tamil name; the bill prints whichever language the customer prefers.
 */
const TAMIL_NAMES = {
  'Tea Cup': 'தேநீர் கோப்பை',
  'Coffee Cup': 'காபி கோப்பை',
  'Juice Cup': 'ஜூஸ் கோப்பை',
  'Jigarthanda Cup': 'ஜிகர்தண்டா கோப்பை',
  'Dalcha Cup': 'தால்சா கோப்பை',
  'Butter Sheet (10 x 10)': 'வெண்ணெய் தாள் (10 x 10)',
  'Butter Sheet (12 x 12)': 'வெண்ணெய் தாள் (12 x 12)',
  'Silver Sheet (10 x 10)': 'வெள்ளித் தாள் (10 x 10)',
  'Silver Sheet (12 x 12)': 'வெள்ளித் தாள் (12 x 12)',
  "White Plate 6'": "வெள்ளைத் தட்டு 6'",
  "Silver Plate 6'": "வெள்ளித் தட்டு 6'",
  "Silver Plate 7'": "வெள்ளித் தட்டு 7'",
  "Silver Plate 8'": "வெள்ளித் தட்டு 8'",
  "Silver Plate 9'": "வெள்ளித் தட்டு 9'",
  "Silver Plate 10'": "வெள்ளித் தட்டு 10'",
  "Silver Plate 12'": "வெள்ளித் தட்டு 12'",
  'Aluminium cover (5x7)': 'அலுமினிய உறை (5x7)',
  'Aluminium cover (6x8)': 'அலுமினிய உறை (6x8)',
  'Aluminium cover (6x9)': 'அலுமினிய உறை (6x9)',
  'Aluminium cover (7x9)': 'அலுமினிய உறை (7x9)',
  'Aluminium cover (7x10)': 'அலுமினிய உறை (7x10)',
  'Aluminium cover (9x12)': 'அலுமினிய உறை (9x12)',
  'Aluminium cover (8x10)': 'அலுமினிய உறை (8x10)',
  'Biriyani Container': 'பிரியாணி கொள்கலன்',
  'HM Cover 3.5x5': 'HM உறை 3.5x5',
  'Hm Cover 4x6': 'HM உறை 4x6',
  'HM Cover 5x7': 'HM உறை 5x7',
  'HM Cover 6x9': 'HM உறை 6x9',
  'HM cover 8x11': 'HM உறை 8x11',
  Cover10x13: 'உறை 10x13',
  Cover13x16: 'உறை 13x16',
  Cover16x20: 'உறை 16x20',
  Cover17x23: 'உறை 17x23',
  'Black cover (small)': 'கருப்பு உறை (சிறிய)',
  'Black Cover (big)': 'கருப்பு உறை (பெரிய)',
  'Tomato Sauce (Bottle)': 'தக்காளி சாஸ் (பாட்டில்)',
  'Tomato Sauce (Bundle)': 'தக்காளி சாஸ் (கட்டு)',
  'Green Chilli Sauce (Bottle)': 'பச்சை மிளகாய் சாஸ் (பாட்டில்)',
  'Green Chilli Sauce (Bundle)': 'பச்சை மிளகாய் சாஸ் (கட்டு)',
  'Soya Sauce': 'சோயா சாஸ்',
  'Dark Soya': 'கரும் சோயா சாஸ்',
  Vinegar: 'வினிகர்',
  'Red Chilli Sauce': 'சிவப்பு மிளகாய் சாஸ்',
  'Broom 5g': 'துடைப்பம் 5g',
  'Broom 5D': 'துடைப்பம் 5D',
  Mop: 'துடைப்பான்',
  Wiper: 'வைப்பர்',
  'Celling Brush': 'சீலிங் பிரஷ்',
  'White Brush': 'வெள்ளை பிரஷ்',
  'Bathroom brush': 'குளியலறை பிரஷ்',
  'Round Bathroom Brush': 'வட்ட குளியலறை பிரஷ்',
  'Paper Roll': 'காகித ரோல்',
  'Aluminium Roll': 'அலுமினிய ரோல்',
  'Cling Wrap roll BIG': 'கிளிங் ரேப் ரோல் (பெரிய)',
  'Cling Wrap roll SMALL': 'கிளிங் ரேப் ரோல் (சிறிய)',
  'Spoon SMALL': 'கரண்டி (சிறிய)',
  'Spoon MEDIUM': 'கரண்டி (நடுத்தரம்)',
  'Spoon LARGE': 'கரண்டி (பெரிய)',
  'Soup Spoon': 'சூப் கரண்டி',
  'TATA salt': 'டாடா உப்பு',
  'Pepper White': 'வெள்ளை மிளகு',
  'Pepper Black': 'கருப்பு மிளகு',
  'Tata Tea Premium 250g': 'டாடா டீ பிரீமியம் 250g',
  'Nescafe Classic 50g': 'நெஸ்காபே கிளாசிக் 50g',
  'Amul Taaza Milk 1L': 'அமுல் தாஸா பால் 1L',
  'Real Orange Juice 1L': 'ரியல் ஆரஞ்சு ஜூஸ் 1L',
  'Coca-Cola 750ml': 'கோகோ-கோலா 750ml',
  'Bisleri Water 1L': 'பிஸ்லேரி தண்ணீர் 1L',
  'Lays Classic 52g': 'லேஸ் கிளாசிக் 52g',
  'Kurkure Masala 90g': 'குர்குரே மசாலா 90g',
  'Parle-G 250g': 'பார்லே-ஜி 250g',
  'Good Day Cashew 200g': 'குட் டே முந்திரி 200g',
  'Haldiram Bhujia 200g': 'ஹல்திராம் புஜியா 200g',
  'Dairy Milk 55g': 'டெய்ரி மில்க் 55g',
  'Amul Butter 500g': 'அமுல் வெண்ணெய் 500g',
  'Amul Cheese Slices 200g': 'அமுல் சீஸ் துண்டுகள் 200g',
  'Britannia Brown Bread 400g': 'பிரிட்டானியா பிரவுன் பிரட் 400g',
  'Aashirvaad Atta 5kg': 'ஆஷிர்வாத் ஆட்டா 5kg',
  'India Gate Basmati 5kg': 'இந்தியா கேட் பாஸ்மதி 5kg',
  'Fortune Sunflower Oil 1L': 'ஃபார்ச்சூன் சூரியகாந்தி எண்ணெய் 1L',
  'Toor Dal 1kg': 'துவரம் பருப்பு 1kg',
  'Sugar 1kg': 'சர்க்கரை 1kg',
  'Iodised Salt 1kg': 'அயோடின் உப்பு 1kg',
  'Turmeric Powder 200g': 'மஞ்சள் தூள் 200g',
  'Colgate Strong Teeth 200g': 'கோல்கேட் ஸ்ட்ராங் டீத் 200g',
  'Dove Shampoo 340ml': 'டோவ் ஷாம்பூ 340ml',
  'Lux Soap 100g': 'லக்ஸ் சோப்பு 100g',
  'Dettol Handwash 200ml': 'டெட்டால் ஹேண்ட்வாஷ் 200ml',
  'Surf Excel 1kg': 'சர்ஃப் எக்செல் 1kg',
  'Vim Dishwash Liquid 500ml': 'விம் பாத்திரம் கழுவும் திரவம் 500ml',
  'Garbage Bags 30L': 'குப்பை பைகள் 30L',
  'Mosquito Repellent Refill': 'கொசு விரட்டி ரீஃபில்',
  'Match Box (10 pack)': 'தீப்பெட்டி (10 பாக்ஸ்)',
  'Classmate Notebook 200pg': 'கிளாஸ்மேட் நோட்புக் 200 பக்கம்',
  'Reynolds Pen (10 pack)': 'ரெனால்ட்ஸ் பேனா (10 பேக்)',
  'A4 Paper 500 sheets': 'A4 காகிதம் 500 தாள்',
  'Fevicol 200g': 'ஃபெவிகால் 200g',
  'Stapler 24/6': 'ஸ்டேப்லர் 24/6',
  'File Folder': 'கோப்பு அட்டை',
  'Cello Tape 1 inch': 'செல்லோ டேப் 1 அங்குலம்',
  'Aluminium Foil 72m': 'அலுமினிய ஃபாயில் 72மீ',
}

/** Normalise the PDF-ish stock towards a 100-product catalogue. */
export function buildCatalogue() {
  const rows = [...REAL_STOCK, ...RETAIL_ROWS].slice(0, 100)
  const seqByPrefix = {}
  return rows.map((row, i) => {
    const [name, category, unit, cost, sell, stock] = row
    const meta = CATEGORY_META[category] || CATEGORY_META.Household
    seqByPrefix[meta.prefix] = (seqByPrefix[meta.prefix] || 0) + 1
    const seq = String(i + 1).padStart(4, '0')
    return {
      id: `p-${String(i + 1).padStart(4, '0')}`,
      product_id: `${meta.prefix}-${String(seqByPrefix[meta.prefix]).padStart(3, '0')}`,
      barcode: `89012${String(1000000 + i * 37).slice(-7)}${String(i + 1).padStart(2, '0')}`.slice(0, 13),
      name,
      name_ta: TAMIL_NAMES[name] || '',
      category,
      brand: meta.brand,
      unit,
      purchase_price: Math.round(cost * 100),
      selling_price: Math.round(sell * 100),
      mrp: Math.round(sell * 1.05 * 100),
      stock: stock,
      min_stock: stock >= 50 ? 10 : stock >= 10 ? 5 : 2,
      expiry_date: ['Dairy & Bakery', 'Beverages', 'Snacks', 'Grocery'].includes(category)
        ? dateKey(addDays(new Date(), between(mulberry32(i + 7), -4, 210)))
        : '',
      is_sample: true,
      created_at: addDays(new Date(), -between(mulberry32(i + 3), 120, 300)).toISOString(),
      updated_at: nowISO(),
      seq,
    }
  })
}

/* ------------------------------------------------------------- customers */
// [name, phone, address, opening balance ₹, preferred bill language?]
const CUSTOMERS = [
  ['Ramesh Kumar', '9840012345', '12, Anna Salai, Chennai 600002', 2500, 'ta'],
  ['Fathima Begum', '9841122334', '4/77, Big Street, Triplicane, Chennai 600005', 0, 'ta'],
  ['Suresh Menon', '9445566778', '22, NSC Bose Road, Chennai 600001', 4800],
  ['Anitha Store', '9789012345', '88, Bazaar Road, Mylapore, Chennai 600004', 12000, 'ta'],
  ['Mohammed Irfan', '9600123456', '5, Peters Road, Royapettah, Chennai 600014', 0, 'ta'],
  ['Lakshmi Narayanan', '9444332211', '17, Gandhi Nagar, Adyar, Chennai 600020', 0, 'ta'],
  ['Priya Darshini', '9884455667', '3A, Lake View Road, Nungambakkam, Chennai 600034', 800],
  ['Hotel Saravana', '9840099887', '45, Usman Road, T. Nagar, Chennai 600017', 22000, 'ta'],
  ['Karthik Raja', '9500778899', '9, Kamaraj Salai, Saidapet, Chennai 600015', 0],
  ['Deepa Traders', '9789900112', '120, Mint Street, Sowcarpet, Chennai 600079', 6000, 'ta'],
]

// [name, contact, phone, email, address, opening balance ₹]
const SUPPLIERS = [
  ['Sri Balaji Packaging', 'N. Ganesh', '9840203040', 'sales@sribalajipack.in', '14, Godown Street, Chennai 600001', 15000],
  ['Chennai Paper Mart', 'S. Priya', '9445121212', 'orders@chennaipaper.in', '7, Paper Mills Road, Perambur, Chennai 600011', 0],
  ['Southern Foods Dist.', 'K. Ravi', '9789030303', 'ravi@southernfoods.in', '55, Whites Road, Chennai 600014', 8500],
  ['Aaliya Wholesale', 'A. Hameed', '9600543210', 'wholesale@aaliya.in', '2, Elephant Gate, Chennai 600079', 0],
  ['Clean Home Supplies', 'M. Divya', '9884070707', 'hello@cleanhome.in', '31, Jawaharlal Nehru Road, Chennai 600032', 4200],
]

/* ---------------------------------------------------------------- seed */
export const DEFAULT_SETTINGS = {
  storeName: 'Aaliya Traders',
  tagline: 'Department Store · Wholesale & Retail',
  address: '2, Elephant Gate Street, Sowcarpet, Chennai 600079',
  phone: '044-2528 4410',
  invoicePrefix: 'INV',
  nextInvoiceNumber: 1001,
  receiptWidth: '80',
  currency: 'INR',
  language: 'en',
  lowStockThreshold: 5,
  cashier: 'Counter 1',
  thankYouMessage: 'Thank you for shopping with Aaliya Traders. Please visit again!',
  terms: 'Goods once sold are only exchangeable within 7 days with this invoice.',
  enableRoundOff: false,
  storeLogo: DEFAULT_LOGO,
  partiesBannerDismissed: false,
  created_at: addDays(new Date(), -320).toISOString(),
  updated_at: nowISO(),
}

export function buildDemoDataset() {
  const rng = mulberry32(20260311)
  const products = buildCatalogue()
  const categories = CATEGORY_NAMES.map((name, i) => ({
    id: `cat-${String(i + 1).padStart(2, '0')}`,
    name,
    description: `${name} department`,
    created_at: addDays(new Date(), -300).toISOString(),
  }))

  const customers = CUSTOMERS.map(([name, phone, address, opening, preferred], i) => ({
    id: `c-${String(i + 1).padStart(3, '0')}`,
    code: `CUST-${String(i + 1).padStart(3, '0')}`,
    name,
    phone,
    email: '',
    address,
    company_id: PRIMARY_COMPANY_ID,
    preferred_language: preferred === 'ta' ? 'ta' : 'en',
    opening_balance: Math.round((opening || 0) * 100),
    created_at: addDays(new Date(), -between(rng, 20, 200)).toISOString(),
  }))

  const suppliers = SUPPLIERS.map(([name, contact, phone, email, address, opening], i) => ({
    id: `s-${String(i + 1).padStart(3, '0')}`,
    code: `SUP-${String(i + 1).padStart(3, '0')}`,
    name,
    contact_person: contact,
    phone,
    email,
    address,
    company_id: PRIMARY_COMPANY_ID,
    opening_balance: Math.round((opening || 0) * 100),
    created_at: addDays(new Date(), -between(rng, 60, 300)).toISOString(),
  }))

  const settings = { ...DEFAULT_SETTINGS }


  /* -------- purchases (last 5 months) */
  const purchases = []
  let purchaseSeq = 1
  suppliers.forEach((supplier, si) => {
    for (let week = 0; week < 2; week += 1) {
      const date = addDays(new Date(), -(si * 18 + week * 9 + 6))
      const chosen = []
      const used = new Set()
      const count = between(rng, 2, 5)
      while (chosen.length < count) {
        const p = pick(rng, products)
        if (used.has(p.id)) continue
        used.add(p.id)
        chosen.push(p)
      }
      const items = chosen.map((p) => ({
        productId: p.id,
        name: p.name,
        barcode: p.barcode,
        unit: p.unit,
        qty: between(rng, 5, 30),
        purchase_price: p.purchase_price,
      }))
      const totals = computeBillTotals(items)
      const lineItems = items.map((it, i) => ({
        productId: it.productId,
        name: it.name,
        barcode: it.barcode,
        unit: it.unit,
        qty: it.qty,
        purchase_price: it.purchase_price,
        gst_rate: 0,
        tax: totals.lines[i].tax ?? 0,
        line_total: totals.lines[i].lineTotal,
      }))
      const purchaseStatus = (purchaseSeq === 2 || purchaseSeq === 7) ? 'pending' : purchaseSeq === 4 ? 'partial' : 'paid'
      const paidAmount = purchaseStatus === 'paid' ? totals.total : purchaseStatus === 'partial' ? Math.round(totals.total * 0.45) : 0
      purchases.push({
        id: `pur-${String(purchaseSeq).padStart(3, '0')}`,
        purchase_no: `PUR-${date.getFullYear()}-${String(purchaseSeq).padStart(4, '0')}`,
        company_id: PRIMARY_COMPANY_ID,
        supplier_id: supplier.id,
        supplier_name: supplier.name,
        date: date.toISOString(),
        items: lineItems,
        subtotal: totals.subtotal,
        tax: totals.tax || 0,
        taxable: totals.taxable ?? totals.subtotal,
        total: totals.total,
        amount_paid: paidAmount,
        balance_due: Math.max(0, totals.total - paidAmount),
        payment_status: purchaseStatus,
        created_at: date.toISOString(),
      })
      purchaseSeq += 1
    }
  })

  /* -------- adjustments */
  const adjustments = [
    {
      id: 'adj-001',
      date: addDays(new Date(), -19).toISOString(),
      type: 'adjustment',
      note: 'Damaged in transit — written off',
      items: [
        { productId: products[5].id, qtyDelta: -2 },
        { productId: products[45].id, qtyDelta: -1 },
      ],
    },
    {
      id: 'adj-002',
      date: addDays(new Date(), -8).toISOString(),
      type: 'adjustment',
      note: 'Monthly cycle count correction',
      items: [
        { productId: products[20].id, qtyDelta: 4 },
        { productId: products[60].id, qtyDelta: -3 },
      ],
    },
  ]

  /* -------- sales across 150 days (realistic mix incl. recent/open-balance bills) */
  const sales = []
  let invNo = settings.nextInvoiceNumber
  const paymentMix = ['cash', 'cash', 'cash', 'upi', 'upi', 'card', 'split']
  const weightedProducts = products.filter((p) => p.stock > 0)

  for (let dayOffset = 149; dayOffset >= 0; dayOffset -= 1) {
    const day = addDays(new Date(), -dayOffset)
    const dow = day.getDay()
    const bills = between(rng, dow === 0 || dow === 6 ? 4 : 2, dow === 0 ? 8 : 6)
    for (let b = 0; b < bills; b += 1) {
      let date = new Date(day)
      date.setHours(between(rng, 9, 20), between(rng, 0, 59), between(rng, 0, 59), 0)
      // Never leave a sample bill in the future: today's history is squeezed
      // into the time that has already passed so a real bill recorded now wins.
      date = clampToPast(date, 2 + b * 2)
      const lineCount = between(rng, 1, 4)
      const used = new Set()
      const rawItems = []
      while (rawItems.length < lineCount) {
        const p = pick(rng, weightedProducts)
        if (used.has(p.id)) continue
        used.add(p.id)
        const maxQty = ['Kilo', 'Kg'].includes(p.unit) ? 2 : 4
        rawItems.push({
          price: p.selling_price,
          qty: between(rng, 1, maxQty),
          discountPct: rng() < 0.12 ? pick(rng, [5, 10]) : 0,
          product: p,
        })
      }
      const totals = computeBillTotals(rawItems)
      const items = rawItems.map((it, i) => {
        const l = totals.lines[i]
        return {
          productId: it.product.id,
          name: it.product.name,
          barcode: it.product.barcode,
          sku: it.product.product_id,
          unit: it.product.unit,
          qty: it.qty,
          price: it.price,
          cost_price: it.product.purchase_price,
          discount_mode: 'pct',
          discount_value: it.discountPct,
          discount_pct: it.discountPct,
          discount_amount: l.discount,
          line_total: l.lineTotal,
        }
      })
      // A few recent credit/partial bills so Debts, statements and dashboards look realistic.
      const recent = dayOffset <= 20
      const forceCredit = recent && ((dayOffset === 2 && b === 0) || (dayOffset === 9 && b === 1) || (dayOffset === 15 && b === 0))
      const forcePartial = recent && ((dayOffset === 5 && b === 0) || (dayOffset === 12 && b === 1))
      const isCredit = forceCredit || (recent && rng() < 0.08)
      const isPartial = !isCredit && (forcePartial || (recent && rng() < 0.06))
      const customerId = (isCredit || isPartial)
        ? (forceCredit ? customers[0].id : forcePartial ? customers[2].id : pick(rng, customers).id)
        : (rng() < 0.35 ? pick(rng, customers).id : null)

      let method = isCredit ? 'debt' : pick(rng, paymentMix)
      let splits
      let received
      let amountPaid
      let balanceDue
      let paymentStatus
      let dueDate = ''
      if (isCredit) {
        amountPaid = 0
        balanceDue = totals.total
        received = 0
        splits = [{ method: 'debt', amount: totals.total }]
        paymentStatus = 'unpaid'
        dueDate = debtDueDate(date)
      } else if (isPartial) {
        amountPaid = Math.round(totals.total * 0.5)
        balanceDue = totals.total - amountPaid
        received = amountPaid
        method = 'cash'
        splits = [{ method: 'cash', amount: amountPaid }]
        paymentStatus = 'partial'
        dueDate = debtDueDate(date)
      } else {
        if (method === 'split') {
          const cashPart = Math.round(totals.total * 0.4)
          splits = [
            { method: 'cash', amount: cashPart },
            { method: 'upi', amount: totals.total - cashPart },
          ]
          received = totals.total
        } else {
          splits = [{ method, amount: totals.total }]
          received = method === 'cash' ? Math.ceil(totals.total / 1000) * 1000 : totals.total
        }
        amountPaid = totals.total
        balanceDue = 0
        paymentStatus = 'paid'
      }

      sales.push({
        id: `sale-${String(sales.length + 1).padStart(4, '0')}`,
        client_id: `seed-${sales.length + 1}`,
        invoice_no: buildInvoiceNo({ prefix: settings.invoicePrefix, number: invNo, date }),
        date: date.toISOString(),
        company_id: PRIMARY_COMPANY_ID,
        customer_id: customerId,
        cashier: pick(rng, ['Counter 1', 'Counter 2']),
        items,
        gross_total: totals.gross,
        subtotal: totals.subtotal,
        item_discount: totals.itemDiscount,
        bill_discount: totals.billDiscount || 0,
        bill_discount_pct: totals.billDiscountPct || 0,
        discount_total: (totals.itemDiscount || 0) + (totals.billDiscount || 0),
        taxable: totals.taxable,
        tax: totals.tax || 0,
        total: totals.total,
        payment: {
          method,
          splits,
          received,
          change: Math.max(0, received - totals.total),
        },
        payment_status: paymentStatus,
        amount_paid: amountPaid,
        balance_due: balanceDue,
        due_date: dueDate,
        status: 'completed',
        created_at: date.toISOString(),
      })
      invNo += 1
    }
  }

  /* -------- opening stock + movement replay */
  const agg = new Map()
  const touch = (id) => {
    if (!agg.has(id)) agg.set(id, { sold: 0, purchased: 0, adjusted: 0 })
    return agg.get(id)
  }
  sales.forEach((s) => s.items.forEach((it) => (touch(it.productId).sold += it.qty)))
  purchases.forEach((p) => p.items.forEach((it) => (touch(it.productId).purchased += it.qty)))
  adjustments.forEach((a) => a.items.forEach((it) => (touch(it.productId).adjusted += it.qtyDelta)))

  const movements = []
  let mvSeq = 1
  const pushMovement = (productId, date, type, qty, balance, ref, note) => {
    movements.push({
      id: `mv-${String(mvSeq).padStart(5, '0')}`,
      productId,
      date: new Date(date).toISOString(),
      type,
      qty,
      balance,
      ref,
      note,
    })
    mvSeq += 1
  }

  const openingByProduct = new Map()
  products.forEach((p) => {
    const a = touch(p.id)
    const opening = Math.max(0, p.stock - a.purchased + a.sold - a.adjusted)
    openingByProduct.set(p.id, opening)
    p.stock = Math.max(0, opening + a.purchased - a.sold + a.adjusted)
    p.opening_stock = opening
    pushMovement(
      p.id,
      addDays(new Date(), -151),
      'opening',
      opening,
      opening,
      'OPENING',
      'Opening stock carried forward',
    )
  })

  const events = []
  purchases.forEach((p) => events.push({ date: p.date, kind: 'purchase', doc: p }))
  sales.forEach((s) => events.push({ date: s.date, kind: 'sale', doc: s }))
  adjustments.forEach((a) => events.push({ date: a.date, kind: 'adjustment', doc: a }))
  events.sort((a, b) => new Date(a.date) - new Date(b.date))

  const balance = new Map(products.map((p) => [p.id, openingByProduct.get(p.id)]))
  events.forEach((ev) => {
    if (ev.kind === 'sale') {
      ev.doc.items.forEach((it) => {
        const next = (balance.get(it.productId) || 0) - it.qty
        balance.set(it.productId, next)
        pushMovement(it.productId, ev.date, 'sale', -it.qty, next, ev.doc.invoice_no, `Sold on ${ev.doc.invoice_no}`)
      })
    } else if (ev.kind === 'purchase') {
      ev.doc.items.forEach((it) => {
        const next = (balance.get(it.productId) || 0) + it.qty
        balance.set(it.productId, next)
        pushMovement(it.productId, ev.date, 'purchase', it.qty, next, ev.doc.purchase_no, `Received from ${ev.doc.supplier_name}`)
      })
    } else {
      ev.doc.items.forEach((it) => {
        const next = (balance.get(it.productId) || 0) + it.qtyDelta
        balance.set(it.productId, next)
        pushMovement(it.productId, ev.date, 'adjustment', it.qtyDelta, next, ev.doc.id.toUpperCase(), ev.doc.note)
      })
    }
  })
  movements.sort((a, b) => new Date(b.date) - new Date(a.date))

  const totalStockValue = products.reduce((s, p) => s + p.stock * p.purchase_price, 0)
  const business = buildBusinessSeed({ settings, customers, suppliers, products, sales, purchases })

  return {
    schemaVersion: 4,
    seeded: true,
    demo: true,
    products,
    categories,
    customers,
    suppliers,
    purchases,
    sales,
    returns: [],
    stockMovements: movements,
    parkedBills: [],
    ...business,
    settings: { ...settings, nextInvoiceNumber: invNo },
    counters: { return: 0, purchase: purchaseSeq - 1, ...business.counters },
    meta: {
      createdAt: nowISO(),
      updatedAt: nowISO(),
      totalStockValue,
    },
  }
}

/** Small helper used by Settings → reset confirmation. */
export function demoCounts() {
  return { products: 100, customers: 10, suppliers: 5 }
}

export function todayKeySafe() {
  return todayKey()
}
