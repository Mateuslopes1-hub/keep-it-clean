// Prepara o projeto Android do Capacitor a partir de app.config.json.
// Uso:
//   node scripts/preparar-android.mjs config   -> escreve capacitor.config.json (antes de "cap add android")
//   node scripts/preparar-android.mjs nativo   -> ajusta build.gradle, manifesto, cores e tema (depois de "cap add android")
// O script é idempotente: pode rodar várias vezes sem duplicar alterações.
import fs from 'node:fs';
import path from 'node:path';

const raiz = process.cwd();
const modo = process.argv[2] || 'nativo';
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, 'app.config.json'), 'utf8'));

function falhar(msg) {
  console.error(`\n[preparar-android] ERRO: ${msg}\n`);
  process.exit(1);
}

function validarConfig() {
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(cfg.appId || '')) {
    falhar(`appId inválido: "${cfg.appId}". Use o formato com.usuario.app, só minúsculas, números e _.`);
  }
  if (!cfg.appName) falhar('appName vazio em app.config.json.');
  if (!/^\d+\.\d+\.\d+$/.test(cfg.versionName || '')) falhar(`versionName deve ser X.Y.Z, recebido "${cfg.versionName}".`);
  for (const k of ['fundoClaro', 'fundoEscuro', 'iconeFundo']) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(cfg.cores?.[k] || '')) falhar(`cores.${k} deve ser uma cor #RRGGBB.`);
  }
}

function escreverCapacitorConfig() {
  const conf = {
    appId: cfg.appId,
    appName: cfg.appName,
    webDir: 'www',
    android: {
      // Android 15 força edge-to-edge; "force" aplica margens nas barras em todas as versões,
      // então o conteúdo nunca fica embaixo da barra de status ou de navegação.
      adjustMarginsForEdgeToEdge: 'force',
      allowMixedContent: false,
      captureInput: true
    },
    plugins: {
      SplashScreen: {
        launchShowDuration: 600,
        launchAutoHide: true,
        backgroundColor: cfg.cores.fundoClaro,
        androidScaleType: 'CENTER_CROP',
        showSpinner: false
      }
    }
  };
  if ((cfg.pluginsCapacitor || []).includes('@capacitor/local-notifications')) {
    // Ícone de notificação gerado por gerar-icones.mjs (silhueta branca) e cor de destaque.
    conf.plugins.LocalNotifications = { smallIcon: 'ic_stat_app', iconColor: cfg.cores.iconeFundo };
  }
  fs.writeFileSync(path.join(raiz, 'capacitor.config.json'), JSON.stringify(conf, null, 2) + '\n');
  console.log('[preparar-android] capacitor.config.json escrito.');
}

function ler(p) {
  if (!fs.existsSync(p)) falhar(`arquivo não encontrado: ${path.relative(raiz, p)}. Rode "npx cap add android" antes.`);
  return fs.readFileSync(p, 'utf8');
}

function ajustarGradle() {
  const p = path.join(raiz, 'android/app/build.gradle');
  let g = ler(p);

  // applicationId e namespace fixos: são eles que permitem instalar atualizações por cima.
  g = g.replace(/applicationId\s+"[^"]*"/, `applicationId "${cfg.appId}"`);
  g = g.replace(/namespace\s+"[^"]*"/, `namespace "${cfg.appId}"`);

  // versionCode e versionName vêm do workflow (variáveis de ambiente).
  const vc = 'versionCode((System.getenv("VERSION_CODE") ?: "1").toInteger()) // android-app-studio';
  const vn = 'versionName(System.getenv("VERSION_NAME") ?: "0.0.0") // android-app-studio';
  if (!g.includes(vc)) {
    if (!/versionCode\s+\d+/.test(g) || !/versionName\s+"[^"]*"/.test(g)) {
      falhar('não encontrei versionCode/versionName no build.gradle. O template do Capacitor mudou; ajuste o script.');
    }
    g = g.replace(/versionCode\s+\d+/, vc).replace(/versionName\s+"[^"]*"/, vn);
  }

  // Assinatura de release com o keystore fixo guardado nos GitHub Secrets.
  if (!g.includes('signingConfigs { // android-app-studio')) {
    const bloco = `    signingConfigs { // android-app-studio
        release {
            def ks = System.getenv("KEYSTORE_FILE")
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
    buildTypes {`;
    if (!/\n\s*buildTypes\s*\{/.test(g)) falhar('não encontrei o bloco buildTypes no build.gradle.');
    g = g.replace(/\n\s*buildTypes\s*\{/, '\n' + bloco);
    g = g.replace(/release\s*\{\s*\n(\s*)minifyEnabled/, (m, esp) => `release {\n${esp}signingConfig signingConfigs.release\n${esp}minifyEnabled`);
    if (!g.includes('signingConfig signingConfigs.release')) falhar('não consegui ligar a assinatura ao buildType release.');
  }
  fs.writeFileSync(p, g);
  console.log('[preparar-android] build.gradle ajustado (versão por ambiente e assinatura fixa).');
}

function ajustarManifesto() {
  const p = path.join(raiz, 'android/app/src/main/AndroidManifest.xml');
  let m = ler(p);
  if (!m.includes('xmlns:tools=')) {
    m = m.replace('<manifest xmlns:android="http://schemas.android.com/apk/res/android"',
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android"\n    xmlns:tools="http://schemas.android.com/tools"');
  }
  // Remove blocos gerados antes e escreve de novo (idempotente).
  m = m.replace(/\n\s*<!-- android-app-studio:inicio -->[\s\S]*?<!-- android-app-studio:fim -->/, '');
  const linhas = [];
  for (const perm of [...new Set(cfg.permissoes || [])]) {
    if (perm === 'android.permission.INTERNET') continue;
    linhas.push(`    <uses-permission android:name="${perm}" />`);
  }
  for (const perm of [...new Set(cfg.removerPermissoes || [])]) {
    linhas.push(`    <uses-permission android:name="${perm}" tools:node="remove" />`);
  }
  const bloco = `\n    <!-- android-app-studio:inicio -->\n${linhas.join('\n')}\n    <!-- android-app-studio:fim -->`;
  m = m.replace(/\n<\/manifest>\s*$/, `${bloco}\n</manifest>\n`);

  // Orientação da tela.
  const orient = cfg.orientacao === 'livre' ? null : (cfg.orientacao || 'portrait');
  m = m.replace(/\s+android:screenOrientation="[^"]*"/, '');
  if (orient) m = m.replace('android:name=".MainActivity"', `android:name=".MainActivity"\n            android:screenOrientation="${orient}"`);
  fs.writeFileSync(p, m);
  console.log(`[preparar-android] manifesto ajustado (${linhas.length} linha(s) de permissão, orientação ${orient || 'livre'}).`);
}

function ajustarCoresETema() {
  const res = path.join(raiz, 'android/app/src/main/res');
  const cores = (fundo) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- android-app-studio -->
    <color name="app_fundo">${fundo}</color>
</resources>
`;
  fs.mkdirSync(path.join(res, 'values-night'), { recursive: true });
  fs.writeFileSync(path.join(res, 'values/app_cores.xml'), cores(cfg.cores.fundoClaro));
  fs.writeFileSync(path.join(res, 'values-night/app_cores.xml'), cores(cfg.cores.fundoEscuro));
  fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${cfg.cores.iconeFundo}</color>
</resources>
`);

  const p = path.join(res, 'values/styles.xml');
  let s = ler(p);
  if (!s.includes('android-app-studio')) {
    // Fundo da janela = fundo do app: as faixas atrás das barras seguem o tema claro/escuro.
    s = s.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/,
      `$1\n        <!-- android-app-studio -->\n        <item name="android:windowBackground">@color/app_fundo</item>`);
    s = s.replace(/(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)/,
      `$1\n        <!-- android-app-studio -->\n        <item name="windowSplashScreenBackground">@color/app_fundo</item>`);
    if (!s.includes('@color/app_fundo')) falhar('não encontrei os estilos AppTheme.NoActionBar no styles.xml.');
    fs.writeFileSync(p, s);
  }
  console.log('[preparar-android] cores e tema ajustados.');
}

validarConfig();
if (modo === 'config') {
  escreverCapacitorConfig();
} else if (modo === 'nativo') {
  ajustarGradle();
  ajustarManifesto();
  ajustarCoresETema();
} else {
  falhar(`modo desconhecido "${modo}". Use "config" ou "nativo".`);
}
