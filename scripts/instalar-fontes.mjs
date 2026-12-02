// Baixa as fontes da direção de arte (Fontsource, via npm) para www/fonts e escreve www/css/fontes.css.
// As fontes ficam dentro do app: funcionam offline e no protótipo (embutidas em base64).
// Uso: node scripts/instalar-fontes.mjs --titulo fraunces --texto instrument-sans [--dados ibm-plex-mono]
//   Cada nome é o identificador do Fontsource (minúsculas com hífen). Prefere a versão variável.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const raiz = process.cwd();
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((p) => p.trim().split(/\s+/)));
const papeis = { titulo: args.titulo, texto: args.texto, dados: args.dados };
if (!papeis.titulo || !papeis.texto) { console.error('Use --titulo <fonte> --texto <fonte> [--dados <fonte>]'); process.exit(1); }

const tmp = path.join(raiz, 'node_modules/.fontes-tmp');
fs.mkdirSync(path.join(raiz, 'www/fonts'), { recursive: true });
let css = '/* Gerado por scripts/instalar-fontes.mjs */\n';
const nomesCss = { titulo: 'Titulo', texto: 'Texto', dados: 'Dados' };

function tentar(pkg) {
  try { execSync(`npm i --no-save --prefix "${tmp}" ${pkg}`, { stdio: 'ignore' }); return path.join(tmp, 'node_modules', pkg, 'files'); }
  catch { return null; }
}

for (const [papel, fonte] of Object.entries(papeis)) {
  if (!fonte) continue;
  let dir = tentar(`@fontsource-variable/${fonte}`);
  if (dir) {
    const arq = fs.readdirSync(dir).find((f) => /-latin-wght-normal\.woff2$/.test(f)) || fs.readdirSync(dir).find((f) => /-latin-.*-normal\.woff2$/.test(f) && !f.includes('-ext-'));
    if (!arq) throw new Error(`Não achei o arquivo latino de ${fonte}`);
    fs.copyFileSync(path.join(dir, arq), path.join(raiz, `www/fonts/${papel}.woff2`));
    css += `@font-face { font-family: '${nomesCss[papel]}'; src: url('../fonts/${papel}.woff2') format('woff2'); font-weight: 100 900; font-style: normal; font-display: swap; }\n`;
    console.log(`[fontes] ${papel}: ${fonte} (variável)`);
    continue;
  }
  dir = tentar(`@fontsource/${fonte}`);
  if (!dir) throw new Error(`Fonte "${fonte}" não encontrada no Fontsource.`);
  for (const peso of [400, 500, 600, 700]) {
    const arq = `${fonte}-latin-${peso}-normal.woff2`;
    if (!fs.existsSync(path.join(dir, arq))) continue;
    fs.copyFileSync(path.join(dir, arq), path.join(raiz, `www/fonts/${papel}-${peso}.woff2`));
    css += `@font-face { font-family: '${nomesCss[papel]}'; src: url('../fonts/${papel}-${peso}.woff2') format('woff2'); font-weight: ${peso}; font-style: normal; font-display: swap; }\n`;
  }
  console.log(`[fontes] ${papel}: ${fonte} (pesos estáticos)`);
}
fs.writeFileSync(path.join(raiz, 'www/css/fontes.css'), css);
// Registra as fontes em app.config.json para reinstalar ao retomar o projeto em outra sessão.
const cfgPath = path.join(raiz, 'app.config.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
cfg.fontes = { titulo: papeis.titulo, texto: papeis.texto, dados: papeis.dados || '' };
fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('[fontes] www/css/fontes.css escrito. Licença: verifique se é OFL/Apache (Fontsource indica no pacote).');
