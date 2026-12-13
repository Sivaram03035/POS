import { t, setLanguage } from './src/utils/language.js';
setLanguage('ta');
const tests = [
  'Share via WhatsApp',
  'Share format',
  'Text message',
  'PDF document',
  'Message content',
  'Edit message',
  'Done editing',
  'Share invoice via WhatsApp',
  'Share document via WhatsApp',
  'Share purchase bill via WhatsApp',
  'Share return via WhatsApp',
  'Share payment voucher via WhatsApp',
  'Share expense voucher via WhatsApp',
  'Click "Edit message" to customize before sharing.',
];
for (const s of tests) console.log(JSON.stringify(s), '->', JSON.stringify(t(s)));