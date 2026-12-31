#!/usr/bin/env node
// Static link check for the GitHub Pages site: every local href/src in the
// root and blog HTML files must point to a file in the repo, every sitemap
// <loc> must exist, and every indexable page must be in the sitemap.
// Pages with a robots "noindex" tag are skipped. No dependencies.
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const htmlFiles = [
  ...fs.readdirSync(root).filter((f) => f.endsWith('.html')),
  ...fs.readdirSync(path.join(root, 'blog')).filter((f) => f.endsWith('.html')).map((f) => 'blog/' + f),
];

function resolveLocal(fromFile, ref) {
  let clean = ref.split('#')[0].split('?')[0];
  if (!clean) return null; // pure anchor or query
  clean = decodeURIComponent(clean);
  let target = clean.startsWith('/')
    ? path.join(root, clean)
    : path.join(root, path.dirname(fromFile), clean);
  if (clean.endsWith('/')) target = path.join(target, 'index.html');
  return target;
}

// Indexable by tag but deliberately left out of the sitemap.
const NOT_IN_SITEMAP = {
  'indir.html': 'QR/share redirect to the stores, not a landing page',
};

const errors = [];
for (const file of htmlFiles) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (ref.includes('${')) continue; // template string inside a script
    if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(ref) || ref.startsWith('#')) continue;
    const target = resolveLocal(file, ref.replace(/&amp;/g, '&'));
    if (target && !fs.existsSync(target)) errors.push(`${file}: broken local link "${ref}"`);
  }
}

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const listed = new Set();
for (const m of sitemap.matchAll(/<loc>https:\/\/trivair\.app(\/[^<]*)<\/loc>/g)) {
  const target = resolveLocal('index.html', m[1]);
  if (target) listed.add(path.relative(root, target));
  if (target && !fs.existsSync(target)) errors.push(`sitemap.xml: missing page "${m[1]}"`);
}
for (const file of htmlFiles) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const noindex = /<meta[^>]+name=["']robots["'][^>]*noindex/i.test(html);
  if (!noindex && !(file in NOT_IN_SITEMAP) && !listed.has(file)) {
    errors.push(`sitemap.xml: page "${file}" is not listed (add it, or mark the page noindex)`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem(s) in ${htmlFiles.length} HTML files.`);
  process.exit(1);
}
console.log(`OK: ${htmlFiles.length} HTML files, all local links and sitemap pages exist.`);
