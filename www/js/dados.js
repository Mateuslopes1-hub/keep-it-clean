/*
 * Dados do Keep it Clean!: modelo, rodízio, pontos, conquistas e armazenamento.
 * No protótipo tudo fica no aparelho (Plataforma.armazenamento). Na publicação, a camada de
 * sincronia (Supabase) lê e grava as mesmas estruturas; as regras abaixo não mudam.
 */
(function () {
  'use strict';
  const CHAVE = 'kic.cache.v2';
  const CHAVE_V1 = 'kic.cache.v1';
  const DIA_MS = 86400000;
  let cfg = { virada: 1, quinzenal: false }; // virada: 1 = segunda, 7 = domingo

  /* ---------- Datas ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deIso = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const somarDias = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  const diaSemana = (d) => ((d.getDay() + 6) % 7) + 1; // 1 = segunda ... 7 = domingo
  // Início da semana do rodízio (segunda ou domingo, conforme os ajustes da casa).
  function segundaDe(d) {
    const dow = diaSemana(d);
    const recuo = cfg.virada === 7 ? (dow % 7) : dow - 1;
    return somarDias(d, -recuo);
  }
  const EPOCA = new Date(2023, 11, 31); // domingo; serve para as duas viradas
  const indiceSemana = (d) => Math.floor(Math.round((segundaDe(d) - EPOCA) / DIA_MS) / 7);
  const indiceRodizio = (d) => cfg.quinzenal ? Math.floor(indiceSemana(d) / 2) : indiceSemana(d);
  const diasDaSemana = (inicio) => Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  const minutosAgora = () => { const a = new Date(); return a.getHours() * 60 + a.getMinutes(); };
  const horaAgora = () => { const a = new Date(); return `${pad(a.getHours())}:${pad(a.getMinutes())}`; };

  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const fmt = {
    diaLongo: (d) => cap(new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d)),
    diaSemana: (d) => cap(new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(d)),
    diaCurto: (d) => cap(new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(d).replace('.', '')),
    diaMes: (d) => new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(d).replace('.', ''),
    mes: (d) => cap(new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(d)),
    intervalo: (ini) => {
      const fim = somarDias(ini, 6);
      const m = (d) => new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(d);
      return ini.getMonth() === fim.getMonth() ? `${ini.getDate()} a ${fim.getDate()} de ${m(fim)}` : `${ini.getDate()} de ${m(ini)} a ${fim.getDate()} de ${m(fim)}`;
    },
    duracao: (s) => { const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? `${m} min${r ? ` ${r} s` : ''}` : `${r} s`; },
    numero: (n) => new Intl.NumberFormat('pt-BR').format(n)
  };
  const LETRAS_DIAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  const NOMES_DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

  /* ---------- Ocorrência das tarefas ---------- */
  function ocorre(t, d) {
    if (t.freq === 'diaria') return true;
    if (t.freq === 'dias') return (t.dias || []).includes(diaSemana(d));
    if (t.freq === 'mensal') return d.getDate() === Math.min(t.diaMes || 1, 28);
    if (t.freq === 'avulsa') return t.data === iso(d);
    return false;
  }
  const pesoDe = (t) => t.peso || 2;
  function vezesNaSemana(t, inicio) { return diasDaSemana(inicio).filter((d) => ocorre(t, d)).length; }

  /* ---------- Ausências ---------- */
  function ausente(estado, membroId, d) {
    const dia = iso(d);
    return (estado.ausencias || []).some((a) => a.membro === membroId && a.de <= dia && dia <= a.ate);
  }

  /*
   * Rodízio equilibrado por esforço. Para cada período (semana ou quinzena):
   * 1) carga de cada tarefa = peso (1 leve, 2 médio, 3 pesado) x vezes que ocorre na semana;
   * 2) tarefas fixas ficam com a pessoa escolhida e contam na carga dela;
   * 3) as demais vão da mais pesada para a mais leve, para quem tem menos carga acumulada,
   *    com a ordem das pessoas girando uma posição a cada período (é o que faz o rodízio).
   * É determinístico: todos os celulares chegam à mesma divisão sem depender de servidor.
   */
  const cacheDivisao = new Map();
  function divisaoSemana(estado, d) {
    const inicio = segundaDe(d);
    const w = indiceRodizio(d);
    const assinatura = `${iso(inicio)}|${w}|${estado.membros.map((m) => m.id).join(',')}|${estado.tarefas.map((t) => `${t.id}:${pesoDe(t)}:${t.freq}:${(t.dias || []).join('')}:${t.diaMes || ''}:${t.data || ''}:${t.fixa || ''}`).join(',')}`;
    if (cacheDivisao.has(assinatura)) return cacheDivisao.get(assinatura);
    const n = estado.membros.length;
    const div = { porTarefa: {}, carga: {}, ordem: [] };
    if (n) {
      const ordem = estado.membros.map((_, i) => estado.membros[(i + w) % n].id);
      div.ordem = ordem;
      ordem.forEach((id) => { div.carga[id] = 0; });
      const lista = estado.tarefas.map((t, i) => ({ t, i, carga: pesoDe(t) * vezesNaSemana(t, inicio) }));
      for (const x of lista) if (x.t.fixa && div.carga[x.t.fixa] != null) { div.porTarefa[x.t.id] = x.t.fixa; div.carga[x.t.fixa] += x.carga; }
      const livres = lista.filter((x) => !(x.t.fixa && div.carga[x.t.fixa] != null)).sort((a, b) => b.carga - a.carga || a.i - b.i);
      let giro = 0;
      for (const { t, carga } of livres) {
        let melhor = null;
        for (let k = 0; k < n; k++) { const id = ordem[(giro + k) % n]; if (melhor === null || div.carga[id] < div.carga[melhor]) melhor = id; }
        div.porTarefa[t.id] = melhor; div.carga[melhor] += carga; giro = (giro + 1) % n;
      }
    }
    if (cacheDivisao.size > 80) cacheDivisao.clear();
    cacheDivisao.set(assinatura, div);
    return div;
  }
  const responsavelRodizio = (estado, t, d) => divisaoSemana(estado, d).porTarefa[t.id] || null;
  const cargaSemana = (estado, d) => divisaoSemana(estado, d).carga;

  function trocaAceita(estado, t, d) {
    const dia = iso(d);
    return estado.trocas.find((x) => x.tarefa === t.id && x.data === dia && x.status === 'aceita');
  }
  // Quem faz a tarefa naquele dia: troca aceita > rodízio; se a pessoa estiver ausente, passa para a próxima da ordem.
  function responsavel(estado, t, d) {
    const tr = trocaAceita(estado, t, d);
    if (tr) return tr.para;
    const base = responsavelRodizio(estado, t, d);
    if (!base || !ausente(estado, base, d)) return base;
    const ordem = divisaoSemana(estado, d).ordem;
    const i = ordem.indexOf(base);
    for (let k = 1; k < ordem.length; k++) { const id = ordem[(i + k) % ordem.length]; if (!ausente(estado, id, d)) return id; }
    return base;
  }
  const chave = (tarefaId, d) => `${tarefaId}|${typeof d === 'string' ? d : iso(d)}`;
  const concluida = (estado, t, d) => estado.conclusoes[chave(t.id, d)] || null;

  function tarefasDe(estado, membroId, d) {
    return estado.tarefas
      .filter((t) => ocorre(t, d) && responsavel(estado, t, d) === membroId)
      .map((t) => ({ tarefa: t, feita: concluida(estado, t, d), troca: trocaAceita(estado, t, d) }));
  }
  function tarefasDaCasa(estado, d) {
    return estado.tarefas.filter((t) => ocorre(t, d)).map((t) => ({ tarefa: t, quem: responsavel(estado, t, d), feita: concluida(estado, t, d) }));
  }

  function placarSemana(estado, inicio) {
    return estado.membros.map((m) => {
      let previstas = 0, feitas = 0, pontos = 0;
      for (const d of diasDaSemana(inicio)) {
        const lista = tarefasDe(estado, m.id, d);
        previstas += lista.length;
        for (const x of lista) if (x.feita) { feitas++; pontos += pesoDe(x.tarefa) * 10; }
      }
      return { membro: m, previstas, feitas, pontos };
    });
  }

  /* ---------- Pontos, níveis, sequência, conquistas ---------- */
  const NIVEIS = [
    { nome: 'Aprendiz', min: 0 }, { nome: 'Ajudante', min: 200 }, { nome: 'Caprichoso', min: 500 },
    { nome: 'Impecável', min: 1000 }, { nome: 'Mestre da Faxina', min: 2000 }
  ];
  function pontosDe(estado, membroId) {
    let p = 0;
    for (const [k, v] of Object.entries(estado.conclusoes)) {
      if (v.membro !== membroId) continue;
      const t = estado.tarefas.find((x) => x.id === k.split('|')[0]);
      p += (t ? pesoDe(t) : 2) * 10;
    }
    return p;
  }
  function nivelDe(pontos) {
    let i = 0; while (i < NIVEIS.length - 1 && pontos >= NIVEIS[i + 1].min) i++;
    const atual = NIVEIS[i], prox = NIVEIS[i + 1] || null;
    return { indice: i + 1, nome: atual.nome, prox, falta: prox ? prox.min - pontos : 0, progresso: prox ? (pontos - atual.min) / (prox.min - atual.min) : 1 };
  }
  function sequencia(estado, membroId) {
    let n = 0; const h = hoje();
    const hl = tarefasDe(estado, membroId, h);
    if (hl.length && hl.every((x) => x.feita)) n++;
    for (let i = 1; i <= 90; i++) {
      const d = somarDias(h, -i);
      if (ausente(estado, membroId, d)) continue;
      const l = tarefasDe(estado, membroId, d);
      if (!l.length) continue;
      if (l.every((x) => x.feita)) n++; else break;
    }
    return n;
  }
  function desafio(estado, inicio) {
    const casa = diasDaSemana(inicio).flatMap((d) => tarefasDaCasa(estado, d));
    const prev = casa.length, feitas = casa.filter((x) => x.feita).length;
    const pct = prev ? Math.round((feitas / prev) * 100) : 0;
    const placar = placarSemana(estado, inicio).sort((a, b) => b.pontos - a.pontos);
    const lider = placar[0] && placar[0].pontos > 0 && (!placar[1] || placar[0].pontos > placar[1].pontos) ? placar[0].membro : null;
    return { pct, prev, feitas, meta: estado.desafio.meta, batido: pct >= estado.desafio.meta, lider, placar };
  }
  // Cada conquista: { id, nome, descricao, icone, feita, progresso (texto) }
  function conquistas(estado, membroId) {
    const minhas = Object.entries(estado.conclusoes).filter(([, v]) => v.membro === membroId);
    const tarefaDe = (k) => estado.tarefas.find((t) => t.id === k.split('|')[0]);
    const total = minhas.length;
    const pesadas = minhas.filter(([k]) => { const t = tarefaDe(k); return t && pesoDe(t) === 3; }).length;
    const cedo = minhas.filter(([, v]) => v.hora && v.hora < '08:00').length;
    const seq = sequencia(estado, membroId);
    const trocas = estado.trocas.filter((x) => x.para === membroId && x.status === 'aceita').length;
    const fotos = Object.entries(estado.fotos || {}).filter(([k]) => (estado.conclusoes[k] || {}).membro === membroId).length;
    const semAnt = somarDias(segundaDe(hoje()), -7);
    const pAnt = placarSemana(estado, semAnt).find((p) => p.membro.id === membroId);
    const impecavel = pAnt && pAnt.previstas > 0 && pAnt.feitas === pAnt.previstas;
    const desafioAnt = desafio(estado, semAnt).batido;
    const aplausos = Object.values(estado.conclusoes).filter((v) => v.membro === membroId).reduce((s, v) => s + Object.keys(v.reacoes || {}).length, 0);
    const c = (id, nome, descricao, icone, atual, alvo) => ({ id, nome, descricao, icone, feita: atual >= alvo, progresso: atual >= alvo ? 'Conquistada' : `${Math.min(atual, alvo)} de ${alvo}` });
    return [
      c('primeira', 'Primeiro passo', 'Concluir a primeira tarefa', 'check', total, 1),
      c('cinquenta', 'Meia centena', 'Concluir 50 tarefas', 'list-checks', total, 50),
      c('seq7', 'Uma semana inteira', '7 dias seguidos com tudo feito', 'calendar-check', seq, 7),
      c('seq30', 'Hábito formado', '30 dias seguidos com tudo feito', 'calendar-days', seq, 30),
      c('impecavel', 'Semana impecável', 'Fechar uma semana com 100% das suas tarefas', 'award', impecavel ? 1 : 0, 1),
      c('pesado', 'Peso pesado', 'Concluir 10 tarefas pesadas', 'dumbbell', pesadas, 10),
      c('cedo', 'Antes das oito', 'Concluir 5 tarefas antes das 8h', 'sunrise', cedo, 5),
      c('amiga', 'Mão amiga', 'Aceitar uma troca de outra pessoa', 'hand-helping', trocas, 1),
      c('desafio', 'Time da casa', 'Bater o desafio da semana com a família', 'target', desafioAnt ? 1 : 0, 1),
      c('aplausos', 'Reconhecido', 'Receber 10 aplausos', 'hand-heart', aplausos, 10),
      c('foto', 'Antes e depois', 'Registrar a primeira foto de uma tarefa', 'camera', fotos, 1)
    ];
  }

  /* ---------- Cômodos ---------- */
  function comodos(estado) {
    const h = hoje(), hIso = iso(h);
    const nomes = [...new Set(estado.tarefas.map((t) => t.local || 'Casa'))];
    return nomes.map((nome) => {
      const ids = estado.tarefas.filter((t) => (t.local || 'Casa') === nome).map((t) => t.id);
      let ultima = null;
      for (const k of Object.keys(estado.conclusoes)) { const [id, data] = k.split('|'); if (ids.includes(id) && (!ultima || data > ultima)) ultima = data; }
      const hojeLista = tarefasDaCasa(estado, h).filter((x) => ids.includes(x.tarefa.id));
      const pend = hojeLista.filter((x) => !x.feita).length;
      const dias = ultima ? Math.round((h - deIso(ultima)) / DIA_MS) : null;
      return { nome, ids, ultima, dias, hojeTotal: hojeLista.length, pendentes: pend, hojeIso: hIso };
    }).sort((a, b) => b.pendentes - a.pendentes || (b.dias ?? 999) - (a.dias ?? 999));
  }

  function atividade(estado, limite = 8) {
    return Object.entries(estado.conclusoes)
      .map(([k, v]) => { const [tarefaId, data] = k.split('|'); return { k, tarefaId, data, ...v }; })
      .filter((x) => estado.tarefas.some((t) => t.id === x.tarefaId))
      .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora))
      .slice(0, limite);
  }

  /* ---------- Dados de exemplo ---------- */
  function exemplo() {
    const membros = [
      { id: 'm1', nome: 'Mateus', cor: 'azul', icone: 'brush', admin: true },
      { id: 'm2', nome: 'Ana', cor: 'areia', icone: 'flower-2', admin: false },
      { id: 'm3', nome: 'Beto', cor: 'salvia', icone: 'droplets', admin: false },
      { id: 'm4', nome: 'Clara', cor: 'rosa', icone: 'sparkles', admin: false }
    ];
    const h = hoje();
    const tarefas = [
      { id: 't1', nome: 'Lavar a louça do jantar', local: 'Cozinha', freq: 'diaria', peso: 1, subtarefas: [] },
      { id: 't12', nome: 'Lavar a louça do almoço', local: 'Cozinha', freq: 'diaria', peso: 1, subtarefas: [] },
      { id: 't2', nome: 'Tirar o lixo', local: 'Cozinha', freq: 'dias', dias: [1, 3, 5], peso: 1, subtarefas: [] },
      { id: 't3', nome: 'Varrer a sala', local: 'Sala', freq: 'diaria', peso: 1, subtarefas: [] },
      { id: 't4', nome: 'Aspirar os quartos', local: 'Quartos', freq: 'dias', dias: [1, 4], peso: 2, subtarefas: [{ id: 's1', nome: 'Quarto do casal' }, { id: 's2', nome: 'Quarto de hóspedes' }, { id: 's3', nome: 'Corredor' }] },
      { id: 't5', nome: 'Limpar o banheiro', local: 'Banheiro', freq: 'dias', dias: [6], peso: 3, subtarefas: [{ id: 's1', nome: 'Pia e espelho' }, { id: 's2', nome: 'Vaso sanitário' }, { id: 's3', nome: 'Box' }, { id: 's4', nome: 'Chão' }] },
      { id: 't6', nome: 'Lavar roupa', local: 'Lavanderia', freq: 'dias', dias: [2, 5], peso: 2, subtarefas: [{ id: 's1', nome: 'Separar as cores' }, { id: 's2', nome: 'Colocar para lavar' }, { id: 's3', nome: 'Estender' }] },
      { id: 't7', nome: 'Passar pano na cozinha', local: 'Cozinha', freq: 'dias', dias: [3, 6], peso: 2, subtarefas: [] },
      { id: 't8', nome: 'Regar as plantas', local: 'Varanda', freq: 'dias', dias: [2, 4, 7], peso: 1, subtarefas: [], fixa: 'm2' },
      { id: 't9', nome: 'Trocar a roupa de cama', local: 'Quartos', freq: 'dias', dias: [7], peso: 2, subtarefas: [] },
      { id: 't10', nome: 'Limpar a geladeira', local: 'Cozinha', freq: 'mensal', diaMes: 15, peso: 3, subtarefas: [{ id: 's1', nome: 'Descartar vencidos' }, { id: 's2', nome: 'Limpar prateleiras' }, { id: 's3', nome: 'Limpar borrachas' }] },
      { id: 't11', nome: 'Lavar o tapete da sala', local: 'Sala', freq: 'avulsa', data: iso(somarDias(h, 3)), peso: 3, subtarefas: [] }
    ];
    const estado = {
      versao: 2,
      casa: { nome: 'Casa dos Lopes', codigo: 'KX7P2M' },
      eu: 'm1', membros, tarefas, conclusoes: {}, trocas: [], fila: [], subs: {}, fotos: {}, cronometros: {},
      ausencias: [{ id: 'a1', membro: 'm4', de: iso(somarDias(h, 4)), ate: iso(somarDias(h, 6)), motivo: 'Viagem' }],
      produtos: [
        { id: 'p1', nome: 'Detergente', acabou: true, por: 'm2', quando: iso(h) },
        { id: 'p2', nome: 'Saco de lixo 50 L', acabou: true, por: 'm3', quando: iso(somarDias(h, -1)) },
        { id: 'p3', nome: 'Desinfetante', acabou: false },
        { id: 'p4', nome: 'Esponja', acabou: false },
        { id: 'p5', nome: 'Sabão em pó', acabou: false },
        { id: 'p6', nome: 'Pano de chão', acabou: false }
      ],
      desafio: { meta: 90, recompensa: 'Quem fizer mais pontos escolhe o filme de sábado' },
      config: { virada: 1, quinzenal: false, tema: 'sistema', destaque: 'azul', sons: true, vibracao: true },
      lembrete: { ativo: true, hora: '08:00' },
      lembreteNoite: { ativo: true, hora: '20:00' },
      lembreteDesafio: { ativo: true },
      fechamentoVisto: null, reacoesVistas: null,
      demo: { offline: false }
    };
    configurar(estado.config);
    let semente = 7;
    const acaso = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    const inicio = somarDias(segundaDe(h), -28);
    for (let d = new Date(inicio); d < h; d = somarDias(d, 1)) {
      for (const t of tarefas) {
        if (!ocorre(t, d)) continue;
        const quem = responsavel(estado, t, d);
        if (acaso() < 0.87) {
          const c = { membro: quem, hora: `${pad(7 + Math.floor(acaso() * 14))}:${pad(Math.floor(acaso() * 60))}` };
          if (acaso() < 0.35) c.tempo = Math.round((pesoDe(t) * 8 + acaso() * 12) * 60);
          if (acaso() < 0.3) { c.reacoes = {}; estado.membros.filter((m) => m.id !== quem).slice(0, 1 + Math.floor(acaso() * 2)).forEach((m) => { c.reacoes[m.id] = true; }); }
          estado.conclusoes[chave(t.id, d)] = c;
        }
      }
    }
    for (const t of tarefas) {
      if (!ocorre(t, h)) continue;
      const quem = responsavel(estado, t, h);
      if (quem === 'm3' || (quem === 'm2' && t.id !== 't8')) estado.conclusoes[chave(t.id, h)] = { membro: quem, hora: '09:12' };
    }
    // Aplauso recente recebido por Mateus, para mostrar a novidade no Início.
    const minhaOntem = Object.entries(estado.conclusoes).filter(([, v]) => v.membro === 'm1').sort((a, b) => b[0].split('|')[1].localeCompare(a[0].split('|')[1]))[0];
    if (minhaOntem) minhaOntem[1].reacoes = Object.assign({}, minhaOntem[1].reacoes, { m2: true, m4: true });
    for (let i = 1; i <= 6; i++) {
      const d = somarDias(h, i);
      const t = tarefas.find((x) => ocorre(x, d) && responsavel(estado, x, d) === 'm3');
      if (t) { estado.trocas.push({ id: 'tr1', tarefa: t.id, data: iso(d), de: 'm3', para: 'm1', status: 'pendente', motivo: 'Vou chegar tarde do trabalho.' }); break; }
    }
    return estado;
  }

  function vazio() {
    return {
      versao: 2, casa: null, eu: null, membros: [], tarefas: [], conclusoes: {}, trocas: [], fila: [], subs: {}, fotos: {}, cronometros: {},
      ausencias: [], produtos: [], desafio: { meta: 90, recompensa: 'Quem fizer mais pontos escolhe o programa do fim de semana' },
      config: { virada: 1, quinzenal: false, tema: 'sistema', destaque: 'azul', sons: true, vibracao: true },
      lembrete: { ativo: false, hora: '08:00' }, lembreteNoite: { ativo: false, hora: '20:00' }, lembreteDesafio: { ativo: false },
      fechamentoVisto: null, reacoesVistas: null, demo: { offline: false }
    };
  }

  /* ---------- Armazenamento local e migração ---------- */
  function migrar(e) {
    if (!e || typeof e !== 'object') return null;
    const mapa = { cobalto: 'azul', gema: 'areia', verde: 'salvia', coral: 'rosa' };
    const icones = ['brush', 'flower-2', 'droplets', 'sparkles'];
    (e.membros || []).forEach((m, i) => { if (mapa[m.cor]) m.cor = mapa[m.cor]; if (!m.icone) m.icone = icones[i % 4]; if (m.admin == null) m.admin = i === 0; });
    (e.tarefas || []).forEach((t) => { if (!t.peso) t.peso = 2; if (!t.subtarefas) t.subtarefas = []; });
    const base = vazio();
    const r = Object.assign(base, e);
    r.config = Object.assign(vazio().config, e.config || {});
    r.desafio = Object.assign(vazio().desafio, e.desafio || {});
    r.versao = 2;
    return r;
  }
  function configurar(c) { cfg = { virada: c && c.virada === 7 ? 7 : 1, quinzenal: !!(c && c.quinzenal) }; cacheDivisao.clear(); }
  async function carregar() {
    let salvo = await Plataforma.armazenamento.ler(CHAVE);
    if (!salvo) salvo = await Plataforma.armazenamento.ler(CHAVE_V1);
    const e = migrar(salvo) || (Plataforma.nativo ? vazio() : exemplo());
    configurar(e.config);
    return e;
  }
  async function salvar(estado) { await Plataforma.armazenamento.gravar(CHAVE, estado); }

  function novoCodigo() { const l = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 6 }, () => l[Math.floor(Math.random() * l.length)]).join(''); }
  const novoId = (p) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

  window.Dados = {
    iso, deIso, hoje, somarDias, diaSemana, segundaDe, indiceSemana, diasDaSemana, minutosAgora, horaAgora, fmt, LETRAS_DIAS, NOMES_DIAS, NIVEIS,
    ocorre, pesoDe, ausente, responsavel, responsavelRodizio, cargaSemana, trocaAceita, chave, concluida, tarefasDe, tarefasDaCasa, placarSemana,
    pontosDe, nivelDe, sequencia, desafio, conquistas, comodos, atividade,
    exemplo, vazio, carregar, salvar, configurar, novoCodigo, novoId
  };
})();
