// Gera a página de download do GitHub Pages em _site/, com a mesma identidade visual do app.
// Variáveis de ambiente (preenchidas pelo workflow): VERSION_NAME, GITHUB_REPOSITORY, APK_BYTES.
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';

const raiz = process.cwd();
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, 'app.config.json'), 'utf8'));
const repo = process.env.GITHUB_REPOSITORY || 'usuario/repositorio';
const [dono, nomeRepo] = repo.split('/');
const versao = process.env.VERSION_NAME || cfg.versionName;
const bytes = Number(process.env.APK_BYTES || 0);
const urlApk = `https://github.com/${repo}/releases/latest/download/${cfg.slug}.apk`;
const urlPagina = `https://${dono.toLowerCase()}.github.io/${nomeRepo}/`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function notasEmHtml(md) {
  const linhas = md.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let out = ''; let lista = false;
  for (const l of linhas) {
    const item = l.match(/^[-*]\s+(.*)$/);
    if (item) { if (!lista) { out += '<ul>'; lista = true; } out += `<li>${esc(item[1])}</li>`; continue; }
    if (lista) { out += '</ul>'; lista = false; }
    out += `<p>${esc(l.replace(/^#+\s*/, ''))}</p>`;
  }
  return out + (lista ? '</ul>' : '');
}
const tamanho = bytes ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : 'Arquivo APK';
const data = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date());
const notas = fs.existsSync(path.join(raiz, 'notas-da-versao.md')) ? fs.readFileSync(path.join(raiz, 'notas-da-versao.md'), 'utf8') : 'Melhorias gerais.';
const qr = await QRCode.toString(urlPagina, { type: 'svg', margin: 0, color: { dark: '#111111', light: '#ffffff' } });

let html = fs.readFileSync(path.join(raiz, 'pagina/index.html'), 'utf8');
const troca = {
  NOME: esc(cfg.appName), DESCRICAO: esc(cfg.descricao || ''), VERSAO: esc(versao), DATA: esc(data),
  URL_APK: esc(urlApk), TAMANHO: esc(tamanho), NOTAS: notasEmHtml(notas), QR_SVG: qr, COR_FUNDO: esc(cfg.cores.fundoClaro)
};
html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in troca ? troca[k] : m));

const site = path.join(raiz, '_site');
fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(path.join(site, 'css'), { recursive: true });
fs.writeFileSync(path.join(site, 'index.html'), html);
for (const f of ['fontes.css', 'tokens.css']) {
  if (fs.existsSync(path.join(raiz, 'www/css', f))) fs.copyFileSync(path.join(raiz, 'www/css', f), path.join(site, 'css', f));
}
if (fs.existsSync(path.join(raiz, 'www/fonts'))) fs.cpSync(path.join(raiz, 'www/fonts'), path.join(site, 'fonts'), { recursive: true });
fs.copyFileSync(path.join(raiz, 'assets/icone-512.png'), path.join(site, 'icone.png'));
fs.writeFileSync(path.join(site, '.nojekyll'), '');
console.log(`[pagina] _site/ gerado. Página: ${urlPagina}`);
