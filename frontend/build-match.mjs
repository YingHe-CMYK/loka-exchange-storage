import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const parts = [
  'web/match-v12/data.js',
  'web/match-v12/copilot.js',
  'web/match-v12/swarm.js',
  'web/match-v12/compute.js',
  'web/match-v12/charts.js',
  'web/match-v12/arena.js',
  'web/match-v12/frontstage.js',
  'web/match-v12/v15-ui.js',
  'web/match-v12/modals.js',
  'web/match-v12/main.js',
];

function stripLocalImports(src) {
  const lines = src.split(/\r?\n/);
  const out = [];
  let skippingImport = false;
  for (const line of lines) {
    if (!skippingImport && /^import\s+/.test(line)) {
      if (/from\s+['"]\.\/[^'"]+['"];\s*$/.test(line)) continue;
      if (/from\s+['"][^.'"]/.test(line)) {
        out.push(line);
        continue;
      }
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
  '// Loka V13 — AI-Native Agent-to-Agent (A2A) Privacy Exchange\n' +
  '// Bundled cleanly from match-v12/{data,copilot,swarm,charts,arena,modals,main}.js\n\n';

const bundled =
  banner +
  parts
    .map((p) => `/* === ${p} === */\n` + stripLocalImports(fs.readFileSync(resolve(ROOT, p), 'utf8')))
    .join('\n\n') +
  '\n';

fs.writeFileSync(resolve(ROOT, 'web/match.js'), bundled, 'utf8');
fs.writeFileSync(resolve(ROOT, 'frontend/match.js'), bundled, 'utf8');
fs.mkdirSync(resolve(ROOT, 'frontend/match-v12'), { recursive: true });
for (const p of parts) {
  const name = p.split('/').pop();
  fs.copyFileSync(resolve(ROOT, p), resolve(ROOT, 'frontend/match-v12', name));
}
fs.copyFileSync(resolve(ROOT, 'web/match.html'), resolve(ROOT, 'frontend/match.html'));
fs.copyFileSync(resolve(ROOT, 'web/match.css'), resolve(ROOT, 'frontend/match.css'));
console.log(`Bundled V12 match.js successfully (${bundled.length} bytes)`);
