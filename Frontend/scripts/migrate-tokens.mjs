/**
 * One-off migration helper: rewrites legacy Tailwind colour utilities
 * (slate/brand/gold/rose/amber/sky/line) onto the `pos-*` design tokens so
 * every screen inherits the light/dark theme automatically.
 *
 * Run with:  node scripts/migrate-tokens.mjs
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'src');

/** base legacy token -> pos token */
const MAP = {
  // text
  'text-slate-900': 'text-pos-text-main',
  'text-slate-800': 'text-pos-text-main',
  'text-slate-700': 'text-pos-text-secondary',
  'text-slate-600': 'text-pos-text-secondary',
  'text-slate-500': 'text-pos-text-secondary',
  'text-slate-400': 'text-pos-text-muted',
  'text-slate-300': 'text-pos-text-muted',
  'text-brand-900': 'text-pos-primary',
  'text-brand-800': 'text-pos-primary',
  'text-brand-700': 'text-pos-primary',
  'text-brand-600': 'text-pos-primary',
  'text-brand-500': 'text-pos-primary',
  'text-rose-800': 'text-pos-danger',
  'text-rose-700': 'text-pos-danger',
  'text-rose-600': 'text-pos-danger',
  'text-rose-500': 'text-pos-danger',
  'text-rose-400': 'text-pos-danger',
  'text-amber-800': 'text-pos-warning',
  'text-amber-700': 'text-pos-warning',
  'text-amber-600': 'text-pos-warning',
  'text-amber-500': 'text-pos-warning',
  'text-gold-900': 'text-pos-warning',
  'text-gold-800': 'text-pos-warning',
  'text-gold-700': 'text-pos-warning',
  'text-gold-600': 'text-pos-warning',
  'text-gold-500': 'text-pos-warning',
  'text-sky-700': 'text-pos-primary',
  'text-sky-500': 'text-pos-primary',
  'text-sky-400': 'text-pos-primary',

  // backgrounds
  'bg-slate-50': 'bg-pos-surface-elevated',
  'bg-slate-100': 'bg-pos-surface-elevated',
  'bg-slate-200': 'bg-pos-border',
  'bg-slate-300': 'bg-pos-border',
  'bg-white': 'bg-pos-surface',
  'bg-brand-50': 'bg-pos-primary-light',
  'bg-brand-100': 'bg-pos-primary-light',
  'bg-brand-600': 'bg-pos-primary',
  'bg-brand-700': 'bg-pos-primary',
  'bg-brand-500': 'bg-pos-primary',
  'bg-rose-50': 'bg-pos-danger-bg',
  'bg-rose-100': 'bg-pos-danger-bg',
  'bg-amber-50': 'bg-pos-warning-bg',
  'bg-gold-50': 'bg-pos-warning-bg',
  'bg-gold-500/10': 'bg-pos-warning-bg',
  'bg-gold-500/12': 'bg-pos-warning-bg',
  'bg-gold-500/15': 'bg-pos-warning-bg',
  'bg-sky-50': 'bg-pos-primary-light',
  'bg-sky-100': 'bg-pos-primary-light',

  // borders / dividers / rings
  'border-line': 'border-pos-border',
  'border-slate-200': 'border-pos-border',
  'border-slate-300': 'border-pos-border',
  'border-brand-100': 'border-pos-primary/20',
  'border-brand-200': 'border-pos-primary/20',
  'border-brand-300': 'border-pos-primary',
  'border-brand-400': 'border-pos-primary',
  'border-brand-700': 'border-pos-primary',
  'border-rose-200': 'border-pos-danger',
  'border-amber-200': 'border-pos-warning',
  'border-gold-200': 'border-pos-warning',
  'divide-line': 'divide-pos-border',
  'divide-slate-200': 'divide-pos-border',
  'ring-brand-200': 'ring-pos-primary/20',
  'ring-brand-300': 'ring-pos-primary/30',
};

/** Tokens that must never be touched (fixed-ink branding on dark plates). */
const KEEP = new Set(['bg-ink-900', 'text-gold-400', 'text-white']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (/\.(jsx|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// longest token first so `bg-brand-50` wins over `bg-brand-5` style prefixes
const entries = Object.entries(MAP).sort((a, b) => b[0].length - a[0].length);

let touchedFiles = 0;
let totalReplacements = 0;

for (const file of await walk(ROOT)) {
  const original = await readFile(file, 'utf8');
  let next = original;

  for (const [from, to] of entries) {
    // match `from` as a whole utility token, optionally with an /opacity suffix
    const re = new RegExp(`(?<![\\w-])(${escapeRe(from)})(/[0-9.]+)?(?![\\w/-])`, 'g');
    next = next.replace(re, (_m, token, opacity) => {
      totalReplacements += 1;
      return `${to}${opacity ?? ''}`;
    });
  }

  if (next !== original) {
    await writeFile(file, next, 'utf8');
    touchedFiles += 1;
    console.log('updated', path.relative(process.cwd(), file));
  }
}

console.log(`\n${totalReplacements} replacements across ${touchedFiles} files.`);
