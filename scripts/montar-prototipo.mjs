// Monta o protótipo navegável a partir do MESMO código de www/ que vira o APK.
// Gera prototipo/index.html: um único arquivo autocontido (CSS, JS, fontes e imagens embutidos),
// com o app dentro de uma moldura de celular Android (412x915, barra de status e de navegação).
// Em telas estreitas (abrindo o artefato no próprio celular) a moldura some e o app ocupa a tela.
//
// Uso: node scripts/montar-prototipo.mjs [--saida prototipo/index.html]
import fs from 'node:fs';
import path from 'node:path';

const raiz = process.cwd();
const www = path.join(raiz, 'www');
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, 'app.config.json'), 'utf8'));
const iSaida = process.argv.indexOf('--saida');
const saida = path.join(raiz, iSaida > 0 ? process.argv[iSaida + 1] : 'prototipo/index.html');

const mime = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const dataUri = (arq) => `data:${mime[path.extname(arq).toLowerCase()] || 'application/octet-stream'};base64,${fs.readFileSync(arq).toString('base64')}`;

function embutirUrlsCss(css, baseDir) {
  return css.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, ref) => {
    if (/^(data:|https?:|#)/.test(ref)) return m;
    const arq = path.resolve(baseDir, ref);
    if (!fs.existsSync(arq)) { console.warn(`[prototipo] aviso: ${ref} não encontrado`); return m; }
    return `url("${dataUri(arq)}")`;
  });
}

let html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/g, (m, href) => {
  const arq = path.join(www, href);
  const css = embutirUrlsCss(fs.readFileSync(arq, 'utf8'), path.dirname(arq));
  return `<style>/* ${href} */\n${css}\n</style>`;
});
html = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (m, src) => {
  if (/^https?:/.test(src)) throw new Error(`script externo não é permitido (${src}): o app precisa funcionar offline.`);
  const js = fs.readFileSync(path.join(www, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script>/* ${src} */\n${js}\n</script>`;
});
html = html.replace(/(<img[^>]+src=")(?!data:|https?:)([^"]+)"/g, (m, a, src) => `${a}${dataUri(path.join(www, src))}"`);
if (/https?:\/\/fonts\.googleapis/.test(html)) throw new Error('fontes remotas não são permitidas: baixe os arquivos para www/fonts.');

// Fonte do projeto embutida (só arquivos de texto): permite retomar o app em outra sessão
// a partir do artefato publicado, com skills/android-app-studio/scripts/restaurar-projeto.mjs.
const textos = ['app.config.json', 'especificacao.md', 'direcao.md', 'notas-da-versao.md', 'assets/icone.svg'];
function coletar(dir) {
  for (const nome of fs.readdirSync(path.join(raiz, dir))) {
    const rel = path.join(dir, nome);
    const st = fs.statSync(path.join(raiz, rel));
    if (st.isDirectory()) coletar(rel);
    else if (/\.(html|css|js|json|svg|md|txt)$/i.test(nome)) textos.push(rel);
  }
}
coletar('www');
const pacote = {};
for (const rel of textos) if (fs.existsSync(path.join(raiz, rel))) pacote[rel.split(path.sep).join('/')] = fs.readFileSync(path.join(raiz, rel), 'utf8');
const fonteProjeto = Buffer.from(JSON.stringify({ formato: 'android-app-studio/1', gerado: new Date().toISOString(), arquivos: pacote })).toString('base64');

const srcdoc = html.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const nome = cfg.appName.replace(/</g, '&lt;');

const moldura = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${nome} · protótipo</title>
<style>
  :root { --mesa: #E6E3DD; --tinta: #2B2925; --sutil: #6F6A62; }
  @media (prefers-color-scheme: dark) { :root { --mesa: #121212; --tinta: #E8E4DC; --sutil: #8F897F; } }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: var(--mesa); color: var(--tinta); font: 14px/1.4 ui-sans-serif, system-ui, sans-serif; }
  .palco { min-height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; padding: 24px; }
  .controles { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; }
  .controles span { color: var(--sutil); margin-right: 4px; }
  .controles button { border: 1px solid color-mix(in srgb, var(--tinta) 25%, transparent); background: transparent; color: var(--tinta); padding: 6px 12px; border-radius: 999px; font: inherit; cursor: pointer; }
  .controles button[aria-pressed="true"] { background: var(--tinta); color: var(--mesa); }
  .escala { transform-origin: top center; }
  .aparelho { width: 436px; height: 939px; padding: 12px; border-radius: 48px; background: #1A1A1A; box-shadow: 0 30px 60px rgb(0 0 0 / 0.25), inset 0 0 0 2px #333; }
  .tela { position: relative; width: 412px; height: 915px; border-radius: 36px; overflow: hidden; display: flex; flex-direction: column; background: var(--fundo-app, #F4EFE6); }
  .status, .nav { flex: none; display: flex; align-items: center; color: var(--ic-barra, #1D1A16); background: var(--fundo-app, #F4EFE6); transition: background .2s, color .2s; }
  .status { height: 24px; padding: 0 20px; justify-content: space-between; font: 600 12px/1 system-ui, sans-serif; }
  .status .furo { position: absolute; left: 50%; top: 6px; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: #0D0D0D; }
  .status svg { width: 14px; height: 14px; }
  .nav { height: 48px; justify-content: center; gap: 72px; }
  .nav button { width: 48px; height: 48px; border: 0; background: none; color: inherit; cursor: pointer; display: grid; place-items: center; border-radius: 50%; }
  .nav button:active { background: color-mix(in srgb, currentColor 12%, transparent); }
  .nav svg { width: 20px; height: 20px; }
  iframe { flex: 1; width: 100%; border: 0; display: block; background: var(--fundo-app, #F4EFE6); }
  .aviso { position: absolute; left: 16px; right: 16px; top: 36px; padding: 12px 14px; border-radius: 16px; background: #2B2925; color: #F4EFE6; font: 13px/1.35 system-ui, sans-serif; box-shadow: 0 8px 24px rgb(0 0 0 / .3); transform: translateY(calc(-100% - 48px)); visibility: hidden; transition: transform .3s cubic-bezier(.2,.8,.2,1), visibility 0s linear .3s; z-index: 5; }
  .aviso.visivel { transform: none; visibility: visible; transition: transform .3s cubic-bezier(.2,.8,.2,1); }
  @media (prefers-reduced-motion: reduce) { .aviso { transition: none; } }
  .aviso strong { display: block; margin-bottom: 2px; }
  .legenda { color: var(--sutil); font-size: 12px; text-align: center; max-width: 436px; }
  @media (max-width: 520px) {
    .palco { padding: 0; gap: 0; justify-content: flex-start; }
    .controles, .legenda { display: none; }
    .escala { transform: none !important; width: 100%; }
    .aparelho { width: 100%; height: 100dvh; padding: 0; border-radius: 0; box-shadow: none; background: none; }
    .tela { width: 100%; height: 100%; border-radius: 0; }
    .status .furo { display: none; }
  }
</style>
</head>
<body>
<main class="palco">
  <div class="controles" role="group" aria-label="Tema do protótipo">
    <span>Tema</span>
    <button type="button" data-tema="" aria-pressed="true">Sistema</button>
    <button type="button" data-tema="claro" aria-pressed="false">Claro</button>
    <button type="button" data-tema="escuro" aria-pressed="false">Escuro</button>
  </div>
  <div class="escala" id="escala">
    <div class="aparelho">
      <div class="tela">
        <div class="status" aria-hidden="true">
          <span id="hora">9:41</span><i class="furo"></i>
          <span style="display:flex;gap:6px;align-items:center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/></svg>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2"/><rect x="4" y="9" width="11" height="6" rx="1" fill="currentColor" stroke="none"/></svg>
          </span>
        </div>
        <div class="aviso" id="aviso" role="status" aria-live="polite"></div>
        <iframe id="app" title="${nome}" srcdoc="${srcdoc}"></iframe>
        <nav class="nav" aria-label="Navegação do Android">
          <button type="button" id="voltar" aria-label="Voltar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>
          <button type="button" id="inicio" aria-label="Recarregar o app"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/></svg></button>
          <button type="button" aria-label="Apps recentes" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></button>
        </nav>
      </div>
    </div>
  </div>
  <p class="legenda">Protótipo de ${nome}. O botão voltar da barra de baixo funciona como o do Android. Este é o mesmo código que vira o APK.</p>
</main>
<script type="application/octet-stream" id="fonte-do-projeto">${fonteProjeto}</script>
<script>
(function () {
  const app = document.getElementById('app');
  const aviso = document.getElementById('aviso');
  let tempo;
  function mostrar(titulo, corpo) {
    aviso.innerHTML = '';
    const t = document.createElement('strong'); t.textContent = titulo;
    const c = document.createElement('span'); c.textContent = corpo || '';
    aviso.append(t, c); aviso.classList.add('visivel');
    clearTimeout(tempo); tempo = setTimeout(() => aviso.classList.remove('visivel'), 3200);
  }
  document.getElementById('voltar').onclick = () => app.contentWindow.postMessage({ tipo: 'voltar' }, '*');
  document.getElementById('inicio').onclick = () => { app.srcdoc = app.srcdoc; };
  document.querySelectorAll('[data-tema]').forEach((b) => b.onclick = () => {
    document.querySelectorAll('[data-tema]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    app.contentWindow.postMessage({ tipo: 'tema', valor: b.dataset.tema || null }, '*');
  });
  window.addEventListener('message', (ev) => {
    if (ev.source !== app.contentWindow) return;
    const d = ev.data || {};
    if (d.tipo === 'barras') {
      document.documentElement.style.setProperty('--fundo-app', d.fundo);
      document.documentElement.style.setProperty('--ic-barra', d.tema === 'escuro' ? '#F2F2F2' : '#1A1A1A');
    }
    if (d.tipo === 'notificacao') mostrar(d.titulo, d.corpo);
    if (d.tipo === 'sair') mostrar('O app seria fechado', 'No Android, voltar na tela inicial fecha o app.');
  });
  function relogio() { const h = new Date(); document.getElementById('hora').textContent = h.getHours() + ':' + String(h.getMinutes()).padStart(2, '0'); }
  relogio(); setInterval(relogio, 30000);
  function ajustar() {
    const e = document.getElementById('escala');
    if (window.innerWidth <= 520) { e.style.transform = ''; e.style.height = ''; return; }
    const s = Math.min(1, (window.innerHeight - 140) / 939, (window.innerWidth - 32) / 436);
    e.style.transform = 'scale(' + s + ')'; e.style.height = (939 * s) + 'px';
  }
  ajustar(); window.addEventListener('resize', ajustar);
})();
</script>
</body>
</html>
`;

fs.mkdirSync(path.dirname(saida), { recursive: true });
fs.writeFileSync(saida, moldura);
const kb = Math.round(fs.statSync(saida).size / 1024);
console.log(`[prototipo] ${path.relative(raiz, saida)} gerado (${kb} KB).`);
