/*
 * Plataforma: camada única entre o app e o Android.
 * O mesmo arquivo roda no protótipo (artefato, navegador) e no APK (Capacitor).
 * No APK usa os plugins nativos via window.Capacitor.Plugins; no protótipo usa equivalentes web.
 * O código do app só fala com window.Plataforma, nunca direto com Capacitor ou localStorage.
 */
(function () {
  'use strict';
  const cap = window.Capacitor;
  const nativo = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const P = (nativo && cap.Plugins) || {};
  const memoria = new Map();
  const ouvintesVoltar = [];
  let temaForcado = null; // 'claro' | 'escuro' | null (segue o sistema)

  function avisarMoldura(msg) {
    // Só no protótipo: a moldura do celular redesenha a barra de status.
    try { if (!nativo && window.parent !== window) window.parent.postMessage(msg, '*'); } catch (e) { /* sem moldura */ }
  }

  /* ---------- Armazenamento (sobrevive a atualizações do app) ---------- */
  const armazenamento = {
    async ler(chave, padrao = null) {
      try {
        if (nativo && P.Preferences) {
          const { value } = await P.Preferences.get({ key: chave });
          return value == null ? padrao : JSON.parse(value);
        }
        const v = window.localStorage.getItem(chave);
        return v == null ? padrao : JSON.parse(v);
      } catch (e) {
        return memoria.has(chave) ? memoria.get(chave) : padrao;
      }
    },
    async gravar(chave, valor) {
      memoria.set(chave, valor);
      try {
        const texto = JSON.stringify(valor);
        if (nativo && P.Preferences) return await P.Preferences.set({ key: chave, value: texto });
        window.localStorage.setItem(chave, texto);
      } catch (e) { /* protótipo sem armazenamento: fica em memória */ }
    },
    async remover(chave) {
      memoria.delete(chave);
      try {
        if (nativo && P.Preferences) return await P.Preferences.remove({ key: chave });
        window.localStorage.removeItem(chave);
      } catch (e) { /* ignora */ }
    }
  };

  /* ---------- Botão voltar do Android ---------- */
  // Registre handlers que devolvem true quando trataram o voltar (fechar folha, voltar de tela).
  // Se nenhum tratar, o app fecha (no protótipo, aparece um aviso).
  function aoVoltar(fn) {
    ouvintesVoltar.unshift(fn);
    return () => { const i = ouvintesVoltar.indexOf(fn); if (i >= 0) ouvintesVoltar.splice(i, 1); };
  }
  async function dispararVoltar() {
    for (const fn of ouvintesVoltar) {
      try { if (await fn()) return; } catch (e) { console.error(e); }
    }
    if (nativo && P.App) P.App.exitApp();
    else avisarMoldura({ tipo: 'sair' });
  }
  if (nativo && P.App) P.App.addListener('backButton', dispararVoltar);

  /* ---------- Tema claro/escuro e barras do sistema ---------- */
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function temaAtual() { return temaForcado || (mq && mq.matches ? 'escuro' : 'claro'); }
  function aplicarTema() {
    const tema = temaAtual();
    document.documentElement.dataset.tema = tema;
    const fundo = getComputedStyle(document.documentElement).getPropertyValue('--cor-fundo').trim() || (tema === 'escuro' ? '#151311' : '#F4EFE6');
    if (nativo && P.StatusBar) {
      // Style "DARK" = ícones claros, para fundo escuro.
      P.StatusBar.setStyle({ style: tema === 'escuro' ? 'DARK' : 'LIGHT' }).catch(() => {});
      P.StatusBar.setBackgroundColor({ color: fundo }).catch(() => {});
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', fundo);
    avisarMoldura({ tipo: 'barras', tema, fundo });
    document.dispatchEvent(new CustomEvent('plataforma:tema', { detail: { tema } }));
  }
  function definirTema(t) { temaForcado = t === 'claro' || t === 'escuro' ? t : null; aplicarTema(); }
  if (mq && mq.addEventListener) mq.addEventListener('change', aplicarTema);

  /* ---------- Notificações locais (lembretes) ---------- */
  const notificacoes = {
    async permitir() {
      if (nativo && P.LocalNotifications) {
        const r = await P.LocalNotifications.requestPermissions();
        return r.display === 'granted';
      }
      return true; // protótipo: simula permissão concedida
    },
    // itens: [{ id: inteiro, titulo, corpo, quando: Date }]
    async agendar(itens) {
      if (nativo && P.LocalNotifications) {
        return P.LocalNotifications.schedule({
          notifications: itens.map((n) => ({
            id: n.id, title: n.titulo, body: n.corpo,
            schedule: { at: n.quando, allowWhileIdle: true }
          }))
        });
      }
      itens.forEach((n) => {
        const ms = new Date(n.quando).getTime() - Date.now();
        if (ms >= 0 && ms < 2147483647) setTimeout(() => avisarMoldura({ tipo: 'notificacao', titulo: n.titulo, corpo: n.corpo }), ms);
      });
    },
    async cancelar(ids) {
      if (nativo && P.LocalNotifications) return P.LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
    }
  };

  /* ---------- Compartilhar ---------- */
  async function compartilhar({ titulo, texto, url }) {
    if (nativo && P.Share) return P.Share.share({ title: titulo, text: texto, url });
    if (navigator.share) { try { return await navigator.share({ title: titulo, text: texto, url }); } catch (e) { return; } }
    avisarMoldura({ tipo: 'notificacao', titulo: 'Compartilhar', corpo: texto || titulo });
  }

  /* ---------- Toque com vibração curta ---------- */
  function tocar(intensidade = 'leve') {
    if (nativo && P.Haptics) P.Haptics.impact({ style: intensidade === 'forte' ? 'HEAVY' : 'LIGHT' }).catch(() => {});
  }

  /* ---------- Mensagens da moldura do protótipo ---------- */
  window.addEventListener('message', (ev) => {
    const d = ev.data || {};
    if (d.tipo === 'voltar') dispararVoltar();
    if (d.tipo === 'tema') definirTema(d.valor);
  });

  window.Plataforma = {
    nativo, armazenamento, aoVoltar, dispararVoltar, definirTema, temaAtual,
    notificacoes, compartilhar, tocar,
    reduzirMovimento: () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  };

  function iniciar() {
    aplicarTema();
    if (nativo && P.SplashScreen) P.SplashScreen.hide().catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
