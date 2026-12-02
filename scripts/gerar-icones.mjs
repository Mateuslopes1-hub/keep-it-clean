// Gera ícone adaptativo, ícone legado, ícone temático (Android 13+), splash claro/escuro
// e os PNGs da página de download, a partir de assets/icone.svg.
//
// assets/icone.svg: o símbolo do app, em traço ou forma, sobre fundo TRANSPARENTE,
// desenhado num quadro 108x108 com o conteúdo dentro do círculo central de 66 unidades
// (zona segura do ícone adaptativo). A cor de fundo vem de app.config.json (cores.iconeFundo).
//
// Uso: node scripts/gerar-icones.mjs            -> gera em android/ (se existir) e em www/ e assets/
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const raiz = process.cwd();
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, 'app.config.json'), 'utf8'));
const svgPath = path.join(raiz, 'assets/icone.svg');
if (!fs.existsSync(svgPath)) {
  console.error('[gerar-icones] ERRO: assets/icone.svg não encontrado.');
  process.exit(1);
}
const svg = fs.readFileSync(svgPath);
const res = path.join(raiz, 'android/app/src/main/res');
const temAndroid = fs.existsSync(res);

const densidades = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const splash = {
  mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920]
};

const garantir = (d) => fs.mkdirSync(d, { recursive: true });
const simbolo = (lado) => sharp(svg, { density: Math.max(72, Math.ceil((lado / 108) * 72 * 2)) })
  .resize(lado, lado, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png().toBuffer();

async function iconeCheio(lado, redondo = false) {
  // Ícone legado: fundo + símbolo ampliado (corta as bordas da tela de 108 para 72).
  const escala = Math.round(lado * 108 / 72);
  const s = await simbolo(escala);
  const recorte = Math.round((escala - lado) / 2);
  const sCortado = await sharp(s).extract({ left: recorte, top: recorte, width: lado, height: lado }).toBuffer();
  const mascara = redondo
    ? Buffer.from(`<svg width="${lado}" height="${lado}"><circle cx="${lado / 2}" cy="${lado / 2}" r="${lado / 2}" fill="#fff"/></svg>`)
    : Buffer.from(`<svg width="${lado}" height="${lado}"><rect width="${lado}" height="${lado}" rx="${lado * 0.22}" fill="#fff"/></svg>`);
  return sharp({ create: { width: lado, height: lado, channels: 4, background: cfg.cores.iconeFundo } })
    .composite([{ input: sCortado }, { input: mascara, blend: 'dest-in' }])
    .png().toBuffer();
}

async function telaSplash(w, h, fundo) {
  const lado = Math.round(Math.min(w, h) * 0.28);
  const marca = await iconeCheio(lado);
  return sharp({ create: { width: w, height: h, channels: 4, background: fundo } })
    .composite([{ input: marca, gravity: 'center' }])
    .png().toBuffer();
}

async function main() {
  if (temAndroid) {
    for (const [d, f] of Object.entries(densidades)) {
      const dir = path.join(res, `mipmap-${d}`);
      garantir(dir);
      fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), await simbolo(Math.round(108 * f)));
      fs.writeFileSync(path.join(dir, 'ic_launcher.png'), await iconeCheio(Math.round(48 * f)));
      fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), await iconeCheio(Math.round(48 * f), true));
    }
    // Ícone adaptativo com camada monocromática (ícones temáticos do Android 13+).
    const adaptativo = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
    // Ícone pequeno de notificação: silhueta branca do símbolo (o Android pinta conforme o tema).
    for (const [d, f] of Object.entries(densidades)) {
      const dir = path.join(res, `drawable-${d}`);
      garantir(dir);
      const lado = Math.round(24 * f);
      const base = await simbolo(Math.round(lado * 108 / 66));
      const corte = Math.round((Math.round(lado * 108 / 66) - lado) / 2);
      const recorte = await sharp(base).extract({ left: corte, top: corte, width: lado, height: lado }).toBuffer();
      const branco = await sharp({ create: { width: lado, height: lado, channels: 4, background: '#FFFFFF' } })
        .composite([{ input: recorte, blend: 'dest-in' }]).png().toBuffer();
      fs.writeFileSync(path.join(dir, 'ic_stat_app.png'), branco);
    }

    garantir(path.join(res, 'mipmap-anydpi-v26'));
    fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptativo);
    fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptativo);

    // Splash claro e escuro, retrato e paisagem.
    for (const [d, [w, h]] of Object.entries(splash)) {
      // Ordem dos qualificadores no Android: orientação vem antes de night (drawable-port-night-hdpi).
      for (const [noite, fundo] of [['', cfg.cores.fundoClaro], ['-night', cfg.cores.fundoEscuro]]) {
        const port = path.join(res, `drawable-port${noite}-${d}`);
        const land = path.join(res, `drawable-land${noite}-${d}`);
        garantir(port); garantir(land);
        fs.writeFileSync(path.join(port, 'splash.png'), await telaSplash(w, h, fundo));
        fs.writeFileSync(path.join(land, 'splash.png'), await telaSplash(h, w, fundo));
      }
    }
    garantir(path.join(res, 'drawable')); garantir(path.join(res, 'drawable-night'));
    fs.writeFileSync(path.join(res, 'drawable/splash.png'), await telaSplash(480, 800, cfg.cores.fundoClaro));
    fs.writeFileSync(path.join(res, 'drawable-night/splash.png'), await telaSplash(480, 800, cfg.cores.fundoEscuro));
    console.log('[gerar-icones] ícones e splash do Android gerados.');
  }

  // Para a página de download e para o protótipo.
  garantir(path.join(raiz, 'www/icones'));
  fs.writeFileSync(path.join(raiz, 'assets/icone-512.png'), await iconeCheio(512));
  fs.writeFileSync(path.join(raiz, 'www/icones/app-192.png'), await iconeCheio(192));
  console.log('[gerar-icones] icone-512.png e app-192.png gerados.');
}

main().catch((e) => { console.error('[gerar-icones] ERRO:', e.message); process.exit(1); });
