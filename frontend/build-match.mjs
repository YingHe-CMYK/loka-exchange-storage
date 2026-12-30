import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const parts = [
  'web/match-v11/data.js',
  'web/match-v11/charts.js',
  'web/match-v11/copilot.js',
  'web/match-v11/main.js',
];

function stripLocalImports(src) {
  const lines = src.split(/\r?\n/);
  const out = [];
  let skippingImport = false;
  for (const line of lines) {
    if (!skippingImport && /^\s*import\s+/.test(line)) {
      if (/from\s+['"]\.\/[^'"]+['"];\s*$/.test(line)) continue;
      skippingImport = true;
      continue;
    }
    if (skippingImport) {
      if (/from\s+['"]\.\/[^'"]+['"];\s*$/.test(line)) {
        skippingImport = false;
      }
      continue;
    }
    out.push(line.replace(/^export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/, ''));
  }
  return out.join('\n').trim();
}

const banner =
  '// Loka V11 — World-Class A2A Privacy Exchange Terminal\n' +
  '// Bundled cleanly from match-v11/{data,charts,copilot,main}.js\n\n';

const bundled =
  banner +
  parts
    .map((p) => `/* === ${p} === */\n` + stripLocalImports(fs.readFileSync(resolve(ROOT, p), 'utf8')))
    .join('\n\n') +
  '\n';

fs.writeFileSync(resolve(ROOT, 'web/match.js'), bundled, 'utf8');
fs.writeFileSync(resolve(ROOT, 'frontend/match.js'), bundled, 'utf8');
console.log(`Bundled match.js successfully (${bundled.length} bytes)`);
