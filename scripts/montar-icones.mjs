// Monta o sprite de ícones em www/index.html a partir do Lucide (um único conjunto de traço).
// Uso: node scripts/montar-icones.mjs plus check bell trash-2 chevron-left
// No HTML: <svg class="icone" aria-hidden="true"><use href="#i-plus"/></svg>
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const raiz = process.cwd();
const nomes = process.argv.slice(2);
if (!nomes.length) { console.error('Informe os nomes dos ícones do Lucide.'); process.exit(1); }
const tmp = path.join(raiz, 'node_modules/.icones-tmp');
execSync(`npm i --no-save --prefix "${tmp}" lucide-static`, { stdio: 'ignore' });
const dir = path.join(tmp, 'node_modules/lucide-static/icons');

const simbolos = nomes.map((n) => {
  const arq = path.join(dir, `${n}.svg`);
  if (!fs.existsSync(arq)) throw new Error(`Ícone "${n}" não existe no Lucide.`);
  const corpo = fs.readFileSync(arq, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim().replace(/\s+/g, ' ');
  return `    <symbol id="i-${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${corpo}</symbol>`;
});

const p = path.join(raiz, 'www/index.html');
let html = fs.readFileSync(p, 'utf8');
const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" id="sprite-icones">\n${simbolos.join('\n')}\n  </svg>`;
if (/<svg[^>]*id="sprite-icones"[\s\S]*?<\/svg>/.test(html)) html = html.replace(/<svg[^>]*id="sprite-icones"[\s\S]*?<\/svg>/, sprite);
else html = html.replace(/<svg width="0" height="0"[^>]*aria-hidden="true">[\s\S]*?<\/svg>/, sprite);
fs.writeFileSync(p, html);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`[icones] ${nomes.length} ícone(s) no sprite.`);
