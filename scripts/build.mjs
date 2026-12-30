// Genera las páginas finales en dist/ a partir de src/base.html y src/pages/*.html.
// Uso: node scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const pagesDir = path.join(srcDir, 'pages');
const distDir = path.join(root, 'dist');

// Archivos estáticos que se copian tal cual a dist/ (viven en la raíz del repo).
const STATIC_FILES = [
  '404.html',
  'robots.txt',
  'styles.css',
  'app.js',
  'favicon.svg',
  'favicon.ico',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll('"', '&quot;');
}

function parsePage(raw, file) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error(`Falta el bloque de metadatos (---) en ${file}`);
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    data[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  if (!data.title || !data.description || !data.canonical) {
    throw new Error(`Faltan title, description o canonical en ${file}`);
  }
  return { data, content: match[2].trim() };
}

function buildHeadExtra(data) {
  const lines = [];
  if (data.ogTitle || data.ogType) {
    if (data.ogTitle) lines.push(`<meta property="og:title" content="${escapeAttr(data.ogTitle)}">`);
    if (data.description) lines.push(`<meta property="og:description" content="${escapeAttr(data.description)}">`);
    if (data.ogType) lines.push(`<meta property="og:type" content="${escapeAttr(data.ogType)}">`);
    if (data.ogTitle) lines.push(`<meta property="og:url" content="${escapeAttr(data.canonical)}">`);
  }
  if (data.ogType === 'article') {
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: data.ogTitle || data.title,
      description: data.description,
      mainEntityOfPage: data.canonical,
      url: data.canonical,
      inLanguage: 'es-CO',
      author: { '@type': 'Organization', name: 'Fix202', url: 'https://fix202.lat/' },
      publisher: { '@type': 'Organization', name: 'Fix202', url: 'https://fix202.lat/' },
    };
    const json = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
    lines.push(`<script type="application/ld+json">${json}</script>`);
  }
  return lines.length ? lines.join('\n') + '\n' : '';
}

const base = fs.readFileSync(path.join(srcDir, 'base.html'), 'utf8');
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

const pageFiles = fs.readdirSync(pagesDir).filter((f) => f.endsWith('.html'));
const urls = [];
let count = 0;
for (const file of pageFiles) {
  const { data, content } = parsePage(fs.readFileSync(path.join(pagesDir, file), 'utf8'), file);
  const html = base
    .replace('{{title}}', () => escapeHtml(data.title))
    .replace('{{description}}', () => escapeAttr(data.description))
    .replace('{{canonical}}', () => escapeAttr(data.canonical))
    .replace('{{headExtra}}', () => buildHeadExtra(data))
    .replace('{{content}}', () => content);
  fs.writeFileSync(path.join(distDir, file), html, 'utf8');
  urls.push({ canonical: data.canonical, home: file === 'index.html' });
  count++;
}

// El sitemap se genera solo a partir de las páginas de src/pages.
urls.sort((a, b) => Number(b.home) - Number(a.home) || a.canonical.localeCompare(b.canonical));
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(({ canonical }) => `  <url><loc>${escapeHtml(canonical)}</loc></url>`),
  '</urlset>',
  '',
].join('\n');
fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8');

for (const file of STATIC_FILES) {
  const from = path.join(root, file);
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, path.join(distDir, file));
  } else {
    console.warn(`Aviso: no existe ${file}, se omite`);
  }
}

console.log(`Listo: ${count} páginas generadas en dist/`);
