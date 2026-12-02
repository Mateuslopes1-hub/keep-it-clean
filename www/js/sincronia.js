/*
 * Sincronia do Keep it Clean! com o Supabase.
 * Cada parte do estado vira um "item" (tipo + chave). Ao salvar, só os itens que mudaram são enviados.
 * Os outros celulares recebem um aviso pelo canal da casa (Realtime broadcast) e buscam o que mudou.
 * Sem internet, os itens ficam pendentes e são enviados quando a conexão volta.
 * Acesso só por funções do banco que exigem o id e o segredo da casa (obtidos com o código).
 * No protótipo (navegador do artefato) a sincronia fica desligada.
 */
(function () {
  'use strict';
  const CFG = {
    url: 'https://gqaqefidmocmnykycpvk.supabase.co',
    chave: 'sb_publishable_ZvFbea0-GHXXdCaVx57kMw_jM0ablsE' // chave pública (publishable), feita para ficar no app
  };
  const CHAVE_META = 'kic.sync.v1';
  let cliente = null, canal = null, estadoRef = null, aoMudar = null, aoStatus = null;
  let meta = { ultimo: null, enviados: {} };
  let timerEnvio = null, timerRetentar = null, timerPuxar = null, enviando = false, puxando = false;
  let status = 'ok';

  const disponivel = () => !!(Plataforma.nativo && window.supabase && window.supabase.createClient);
  function obterCliente() {
    if (!cliente) cliente = window.supabase.createClient(CFG.url, CFG.chave, { auth: { persistSession: false, autoRefreshToken: false } });
    return cliente;
  }
  function definirStatus(s) { if (status !== s) { status = s; if (aoStatus) aoStatus(s); } }

  // JSON com chaves ordenadas: o banco (jsonb) reordena as chaves, então a comparação precisa ser estável.
  function estavel(v) {
    if (Array.isArray(v)) return `[${v.map(estavel).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${estavel(v[k])}`).join(',')}}`;
    return JSON.stringify(v === undefined ? null : v);
  }

  /* ---------- Estado <-> itens ---------- */
  function itensDe(e) {
    const m = {};
    const por = (tipo, chave, dados) => { m[`${tipo}|${chave}`] = { tipo, chave, dados }; };
    por('casa', 'info', { nome: e.casa.nome, desafio: e.desafio, virada: e.config.virada, quinzenal: !!e.config.quinzenal });
    e.membros.forEach((x) => por('membro', x.id, x));
    e.tarefas.forEach((x) => por('tarefa', x.id, x));
    Object.entries(e.conclusoes).forEach(([k, v]) => { const c = Object.assign({}, v); delete c.pendente; por('conclusao', k, c); });
    e.trocas.forEach((x) => por('troca', x.id, x));
    e.ausencias.forEach((x) => por('ausencia', x.id, x));
    e.produtos.forEach((x) => por('produto', x.id, x));
    Object.entries(e.subs).forEach(([k, v]) => { if (v && v.length) por('sub', k, v); });
    Object.entries(e.fotos).forEach(([k, v]) => { if (v && (v.antes || v.depois)) por('foto', k, v); });
    return m;
  }
  function aplicar(e, it) {
    const del = it.apagado || it.dados == null;
    const d = it.dados;
    const lista = (campo) => { const i = e[campo].findIndex((x) => x.id === it.chave); if (del) { if (i >= 0) e[campo].splice(i, 1); } else if (i >= 0) e[campo][i] = d; else e[campo].push(d); };
    switch (it.tipo) {
      case 'casa': if (!del) { e.casa.nome = d.nome; if (d.desafio) e.desafio = d.desafio; e.config.virada = d.virada === 7 ? 7 : 1; e.config.quinzenal = !!d.quinzenal; } break;
      case 'membro': lista('membros'); break;
      case 'tarefa': lista('tarefas'); break;
      case 'troca': lista('trocas'); break;
      case 'ausencia': lista('ausencias'); break;
      case 'produto': lista('produtos'); break;
      case 'conclusao': if (del) delete e.conclusoes[it.chave]; else e.conclusoes[it.chave] = d; break;
      case 'sub': if (del) delete e.subs[it.chave]; else e.subs[it.chave] = d; break;
      case 'foto': if (del) delete e.fotos[it.chave]; else e.fotos[it.chave] = d; break;
    }
  }
  // Ordem das pessoas e tarefas importa para o rodízio: mantém a ordem de criação (id) estável em todos os celulares.
  function ordenar(e) {
    const peloId = (a, b) => (a.criado || 0) - (b.criado || 0) || String(a.id).localeCompare(String(b.id), 'en', { numeric: true });
    e.membros.sort(peloId); e.tarefas.sort(peloId);
  }

  async function salvarMeta() { await Plataforma.armazenamento.gravar(CHAVE_META, meta); }
  const pendentes = () => {
    if (!estadoRef || !estadoRef.casa || !estadoRef.casa.id) return [];
    const atual = itensDe(estadoRef); const lista = [];
    for (const [k, it] of Object.entries(atual)) if (meta.enviados[k] !== estavel(it.dados)) lista.push(it);
    for (const k of Object.keys(meta.enviados)) if (!atual[k]) { const [tipo, ...r] = k.split('|'); lista.push({ tipo, chave: r.join('|'), apagado: true }); }
    return lista;
  };

  /* ---------- Envio e busca ---------- */
  async function enviar() {
    if (enviando || !ativo()) return;
    const lista = pendentes();
    if (!lista.length) { definirStatus('ok'); return; }
    enviando = true;
    try {
      for (let i = 0; i < lista.length; i += 100) {
        const lote = lista.slice(i, i + 100);
        const { error } = await obterCliente().rpc('kic_gravar', { p_casa: estadoRef.casa.id, p_segredo: estadoRef.casa.segredo, p_itens: lote });
        if (error) throw error;
        lote.forEach((it) => { const k = `${it.tipo}|${it.chave}`; if (it.apagado) delete meta.enviados[k]; else meta.enviados[k] = estavel(it.dados); });
      }
      await salvarMeta();
      definirStatus('ok');
      if (canal) canal.send({ type: 'broadcast', event: 'mudou', payload: {} }).catch(() => {});
      if (pendentes().length) agendar(300);
    } catch (e) {
      definirStatus('offline');
      clearTimeout(timerRetentar); timerRetentar = setTimeout(enviar, 15000);
    } finally { enviando = false; }
  }
  function agendar(ms = 600) { if (!ativo()) return; clearTimeout(timerEnvio); timerEnvio = setTimeout(enviar, ms); }

  async function puxar() {
    if (puxando || !ativo()) return;
    puxando = true;
    try {
      const { data, error } = await obterCliente().rpc('kic_puxar', { p_casa: estadoRef.casa.id, p_segredo: estadoRef.casa.segredo, p_desde: meta.ultimo });
      if (error) throw error;
      if (data && data.length) {
        const locais = itensDe(estadoRef);
        let mudou = false;
        for (const row of data) {
          const k = `${row.tipo}|${row.chave}`;
          const local = locais[k];
          const pendenteLocal = local ? meta.enviados[k] !== estavel(local.dados) : (meta.enviados[k] !== undefined);
          const remoto = row.apagado ? undefined : estavel(row.dados);
          if (pendenteLocal && (!local || estavel(local.dados) !== remoto)) {
            // Mudança local ainda não enviada: ela vence e será enviada (a última gravação prevalece).
            if (row.apagado) delete meta.enviados[k]; else meta.enviados[k] = remoto;
            continue;
          }
          aplicar(estadoRef, row); mudou = true;
          if (row.apagado) delete meta.enviados[k]; else meta.enviados[k] = remoto;
        }
        meta.ultimo = data[data.length - 1].atualizado_em;
        ordenar(estadoRef);
        await salvarMeta();
        if (mudou && aoMudar) aoMudar();
        if (pendentes().length) agendar(300);
      }
      definirStatus('ok');
    } catch (e) {
      definirStatus('offline');
    } finally { puxando = false; }
  }

  function ativo() { return disponivel() && estadoRef && estadoRef.casa && estadoRef.casa.id && estadoRef.casa.segredo; }

  function ligarCanal() {
    if (canal) { try { obterCliente().removeChannel(canal); } catch (e) { /* ignora */ } canal = null; }
    canal = obterCliente().channel(`kic-${estadoRef.casa.segredo}`, { config: { broadcast: { self: false } } });
    canal.on('broadcast', { event: 'mudou' }, () => puxar()).subscribe();
  }

  /* ---------- API ---------- */
  async function iniciar(estado, cbMudou, cbStatus) {
    estadoRef = estado; aoMudar = cbMudou; aoStatus = cbStatus;
    if (!ativo()) return;
    meta = Object.assign({ ultimo: null, enviados: {} }, await Plataforma.armazenamento.ler(CHAVE_META, null) || {});
    ligarCanal();
    await puxar();
    agendar(200);
    clearInterval(timerPuxar);
    timerPuxar = setInterval(() => { if (document.visibilityState === 'visible') puxar(); }, 30000);
    if (!iniciar.ouvindo) {
      iniciar.ouvindo = true;
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { puxar(); agendar(200); } });
      window.addEventListener('online', () => { puxar(); agendar(200); });
    }
  }
  function trocarEstado(estado) { estadoRef = estado; }

  async function criarCasa(nome, codigoInicial) {
    let codigo = codigoInicial;
    for (let i = 0; i < 4; i++) {
      const { data, error } = await obterCliente().rpc('kic_criar_casa', { p_codigo: codigo, p_nome: nome });
      if (!error && data && data[0]) return data[0];
      if (error && !/duplicate|unique/i.test(error.message || '')) throw error;
      codigo = Dados.novoCodigo();
    }
    throw new Error('codigo_indisponivel');
  }
  // Devolve um estado montado com tudo o que a casa já tem, ou null se o código não existir.
  async function entrarCasa(codigo) {
    const { data, error } = await obterCliente().rpc('kic_entrar_casa', { p_codigo: codigo });
    if (error) throw error;
    if (!data || !data[0]) return null;
    const casa = data[0];
    const { data: itens, error: e2 } = await obterCliente().rpc('kic_puxar', { p_casa: casa.id, p_segredo: casa.segredo, p_desde: null });
    if (e2) throw e2;
    const e = Dados.vazio();
    e.casa = { id: casa.id, segredo: casa.segredo, codigo: casa.codigo, nome: casa.nome };
    const enviados = {};
    (itens || []).forEach((row) => { aplicar(e, row); if (!row.apagado) enviados[`${row.tipo}|${row.chave}`] = estavel(row.dados); });
    ordenar(e);
    return { estado: e, meta: { ultimo: itens && itens.length ? itens[itens.length - 1].atualizado_em : null, enviados } };
  }
  async function adotarMeta(m) { meta = m || { ultimo: null, enviados: {} }; await salvarMeta(); }
  async function trocarCodigo(codigo) {
    const { data, error } = await obterCliente().rpc('kic_trocar_codigo', { p_casa: estadoRef.casa.id, p_segredo: estadoRef.casa.segredo, p_codigo: codigo });
    if (error) throw error;
    return data;
  }
  async function sair() {
    clearInterval(timerPuxar); clearTimeout(timerEnvio); clearTimeout(timerRetentar);
    if (canal) { try { obterCliente().removeChannel(canal); } catch (e) { /* ignora */ } canal = null; }
    meta = { ultimo: null, enviados: {} }; await Plataforma.armazenamento.remover(CHAVE_META);
  }

  window.Sincronia = {
    disponivel, ativo, iniciar, trocarEstado, agendar, enviar, puxar, criarCasa, entrarCasa, adotarMeta, trocarCodigo, sair,
    status: () => status, pendentes: () => (ativo() ? pendentes().length : 0)
  };
})();
