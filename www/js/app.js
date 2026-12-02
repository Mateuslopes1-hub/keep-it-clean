/*
 * Keep it Clean!: telas e interação.
 * Estado único (Dados), pilha de telas, uma folha por vez, render por tela.
 * Abas: Início, Família, Tarefas, Mais. Telas empilhadas: detalhe da tarefa, configurações etc.
 */
(function () {
  'use strict';
  const D = window.Dados;
  const raiz = document.getElementById('app');

  let estado = null;
  const ui = {
    aba: 'inicio', pilha: [], entrada: null, folha: null,
    semanaTarefas: 0, histAberta: null, mesStats: 0,
    toast: null, carimbo: null, numeroAnterior: null, celebrar: null
  };

  /* ---------- Utilidades ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls = '') => `<svg class="icone ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const membro = (id) => estado.membros.find((m) => m.id === id);
  const tarefa = (id) => estado.tarefas.find((t) => t.id === id);
  const eu = () => membro(estado.eu);
  const podeTransicao = () => !!document.startViewTransition && !Plataforma.reduzirMovimento();
  const avatar = (m, cls = '', vt = '') => { if (!m) return ''; const est = [vt && podeTransicao() ? `view-transition-name:${vt}` : '', m.foto ? `background-image:url('${m.foto}')` : ''].filter(Boolean).join(';'); return `<span class="avatar ${cls} ${m.foto ? 'avatar--foto' : ''}" data-cor="${m.cor}" aria-hidden="true"${est ? ` style="${est}"` : ''}>${m.foto ? '' : esc(m.nome.charAt(0))}</span>`; };
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const NOMES_PESO = { 1: 'Leve', 2: 'Médio', 3: 'Pesado' };
  const CORES = ['azul', 'areia', 'salvia', 'rosa'];
  const NOMES_CORES = { azul: 'Azul', areia: 'Areia', salvia: 'Sálvia', rosa: 'Rosa' };
  const ICONES_PESSOA = ['brush', 'flower-2', 'droplets', 'sparkles', 'shirt', 'leaf', 'spray-can', 'paintbrush'];
  const DESTAQUES = { azul: 'Esmalte', salvia: 'Sálvia', ameixa: 'Ameixa', ambar: 'Âmbar' };
  const marcaSvg = (cls) => `<svg class="${cls}" viewBox="0 0 108 108" aria-hidden="true"><rect width="108" height="108" rx="26" class="marca__fundo"/><g fill="none" class="marca__traco" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M78 47a25 25 0 1 0 1.5 14"/><path d="M80 34v13h-13"/><path d="M42 57l8 8 14-15"/></g><circle cx="80" cy="34" r="4.5" class="marca__ponto"/></svg>`;
  function iconeComodo(nome) {
    const n = nome.toLowerCase();
    const mapa = [['cozinha', 'cooking-pot'], ['banheiro', 'bath'], ['lavabo', 'bath'], ['sala', 'sofa'], ['quarto', 'bed-double'], ['lavanderia', 'washing-machine'], ['área', 'washing-machine'], ['varanda', 'sprout'], ['jardim', 'sprout'], ['quintal', 'trees'], ['escritório', 'lamp-desk'], ['garagem', 'car']];
    const achado = mapa.find(([k]) => n.includes(k));
    return achado ? achado[1] : 'house';
  }
  const matizDe = (texto) => { let h = 0; for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 6) + 1; };
  const souAdmin = () => !!(eu() && eu().admin);

  function freqTexto(t) {
    if (t.freq === 'diaria') return 'Todos os dias';
    if (t.freq === 'dias') return (t.dias || []).map((d) => D.NOMES_DIAS[d - 1].toLowerCase()).join(', ');
    if (t.freq === 'mensal') return `Todo dia ${Math.min(t.diaMes || 1, 28)} do mês`;
    if (t.freq === 'avulsa') return t.data ? `Só em ${D.fmt.diaMes(D.deIso(t.data))}` : 'Avulsa';
    return '';
  }
  const pesoHtml = (t) => `<span class="peso" aria-label="Esforço ${NOMES_PESO[D.pesoDe(t)].toLowerCase()}">${[1, 2, 3].map((i) => `<i class="${i <= D.pesoDe(t) ? 'on' : ''}"></i>`).join('')}</span>`;
  const seqTexto = (id) => { const n = D.sequencia(estado, id); return n >= 2 ? `${n} dias seguidos` : ''; };

  async function persistir() { await D.salvar(estado); if (window.Sincronia) Sincronia.agendar(); }
  const nativo = () => Plataforma.nativo;
  const semInternet = () => estado.demo.offline || (window.Sincronia && Sincronia.status() === 'offline');
  function avisar(texto, desfazer) {
    ui.toast = { texto, desfazer };
    clearTimeout(avisar.t);
    avisar.t = setTimeout(() => { ui.toast = null; renderSeLivre(); }, 4500);
  }
  function vibrar(f) { if (estado.config.vibracao) Plataforma.tocar(f || 'leve'); }

  // Som curto e suave (duas notas), gerado na hora: nenhum arquivo de áudio no app.
  let audio = null;
  function tocarSom(tipo = 'concluir') {
    if (!estado.config.sons) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const notas = tipo === 'celebrar' ? [659.25, 783.99, 1046.5] : [783.99, 1046.5];
      notas.forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + i * 0.09;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.08, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + 0.55);
      });
    } catch (e) { /* sem áudio */ }
  }

  function aplicarAparencia() {
    document.documentElement.dataset.destaque = estado.config.destaque || 'azul';
    Plataforma.definirTema(estado.config.tema === 'sistema' ? null : estado.config.tema);
  }

  /* ---------- Ações sobre os dados ---------- */
  function minhasFeitasHoje() { const l = D.tarefasDe(estado, estado.eu, D.hoje()); return { total: l.length, feitas: l.filter((x) => x.feita).length }; }

  function alternarConclusao(tarefaId, dia) {
    const k = D.chave(tarefaId, dia);
    const t = tarefa(tarefaId);
    const antes = minhasFeitasHoje();
    if (estado.conclusoes[k]) {
      const anterior = estado.conclusoes[k];
      delete estado.conclusoes[k];
      estado.fila = estado.fila.filter((x) => x !== k);
      avisar('Conclusão desfeita.', () => { estado.conclusoes[k] = anterior; });
    } else {
      const c = { membro: estado.eu, hora: D.horaAgora() };
      const cr = estado.cronometros[k];
      if (cr) { const s = cr.acumulado + (cr.inicio ? (Date.now() - cr.inicio) / 1000 : 0); if (s >= 5) c.tempo = Math.round(s); delete estado.cronometros[k]; }
      if (estado.demo.offline) { c.pendente = true; estado.fila.push(k); }
      estado.conclusoes[k] = c;
      if (t.subtarefas && t.subtarefas.length) estado.subs[k] = t.subtarefas.map((s) => s.id);
      ui.carimbo = k;
      vibrar();
      const depois = minhasFeitasHoje();
      const fechouDia = dia === D.iso(D.hoje()) && depois.total > 0 && depois.feitas === depois.total && antes.feitas < antes.total;
      if (fechouDia) {
        tocarSom('celebrar');
        const pts = D.tarefasDe(estado, estado.eu, D.hoje()).reduce((s, x) => s + D.pesoDe(x.tarefa) * 10, 0);
        ui.celebrar = { pontos: pts, seq: D.sequencia(estado, estado.eu), total: depois.total };
      } else {
        tocarSom('concluir');
        avisar(estado.demo.offline ? `${t.nome}: concluída. Será enviada quando a internet voltar.` : `${t.nome}: concluída. Mais ${D.pesoDe(t) * 10} pontos.`, () => { delete estado.conclusoes[k]; estado.fila = estado.fila.filter((x) => x !== k); });
      }
    }
    persistir();
    agendarLembretes();
  }

  async function agendarLembretes() {
    const ids = [...Array.from({ length: 7 }, (_, i) => 100 + i), ...Array.from({ length: 7 }, (_, i) => 200 + i), 300];
    await Plataforma.notificacoes.cancelar(ids);
    if (!estado.eu) return;
    const itens = [];
    const agora = new Date();
    const pedidos = estado.trocas.filter((x) => x.para === estado.eu && x.status === 'pendente').length;
    for (let i = 0; i < 7; i++) {
      const d = D.somarDias(D.hoje(), i);
      const lista = D.tarefasDe(estado, estado.eu, d);
      if (estado.lembrete.ativo && lista.length) {
        const [h, m] = estado.lembrete.hora.split(':').map(Number);
        const quando = new Date(d); quando.setHours(h, m, 0, 0);
        if (quando > agora) itens.push({ id: 100 + i, titulo: `${plural(lista.length, 'tarefa', 'tarefas')} para hoje`, corpo: lista.map((x) => x.tarefa.nome).join(', '), quando });
      }
      const pend = lista.filter((x) => !x.feita);
      if (estado.lembreteNoite.ativo && pend.length) {
        const [h, m] = estado.lembreteNoite.hora.split(':').map(Number);
        const quando = new Date(d); quando.setHours(h, m, 0, 0);
        if (quando > agora) itens.push({ id: 200 + i, titulo: plural(pend.length, 'tarefa pendente', 'tarefas pendentes'), corpo: pend.map((x) => x.tarefa.nome).join(', ') + (pedidos ? `. ${plural(pedidos, 'pedido de troca aguarda', 'pedidos de troca aguardam')} resposta.` : '.'), quando });
      }
    }
    if (estado.lembreteDesafio.ativo) {
      const ini = D.segundaDe(D.hoje()); const fim = D.somarDias(ini, 6);
      const quando = new Date(fim); quando.setHours(18, 0, 0, 0);
      const ds = D.desafio(estado, ini);
      if (quando > agora && !ds.batido) itens.push({ id: 300, titulo: 'Desafio da semana', corpo: `A casa está em ${ds.pct}% da meta de ${ds.meta}%. Ainda dá tempo.`, quando });
    }
    await Plataforma.notificacoes.agendar(itens);
  }

  /* Foto: reduz para no máximo 1280 px e JPEG 0,8 antes de guardar. */
  function lerFoto(arquivo) {
    return new Promise((ok, falha) => {
      const leitor = new FileReader();
      leitor.onerror = falha;
      leitor.onload = () => {
        const img = new Image();
        img.onerror = falha;
        img.onload = () => {
          const lado = 1024, esc2 = Math.min(1, lado / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * esc2); c.height = Math.round(img.height * esc2);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL('image/jpeg', 0.75));
        };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    });
  }

  function lerFotoPerfil(arquivo) {
    return new Promise((ok, falha) => {
      const leitor = new FileReader(); leitor.onerror = falha;
      leitor.onload = () => { const img = new Image(); img.onerror = falha; img.onload = () => {
        const lado = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 256;
        c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
        ok(c.toDataURL('image/jpeg', 0.82)); }; img.src = leitor.result; };
      leitor.readAsDataURL(arquivo);
    });
  }

  /* ---------- Componentes ---------- */
  function cabecalho(titulo, { voltar = false, acoes = '', sub = '' } = {}) {
    return `<header class="cabecalho ${voltar ? 'cabecalho--empilhada' : ''}">
      ${voltar ? `<button class="botao-icone" data-acao="voltar" aria-label="Voltar">${ic('arrow-left')}</button>` : ''}
      <div class="cabecalho__textos"><h1 class="titulo-tela">${titulo}</h1>${sub ? `<p class="legenda" style="margin:2px 0 0">${sub}</p>` : ''}</div>${acoes}
    </header>`;
  }
  function avisoOffline() {
    if (!semInternet()) return '';
    const n = estado.fila.length || (window.Sincronia ? Sincronia.pendentes() : 0);
    return `<div class="aviso" role="status">${ic('wifi-off')}<div><strong>Sem internet</strong>Mostrando a última versão salva.${n ? ` ${plural(n, 'alteração aguarda', 'alterações aguardam')} envio.` : ''}</div></div>`;
  }
  function itemTarefa(x, dia, { podeTrocar = false } = {}) {
    const t = x.tarefa;
    const k = D.chave(t.id, dia);
    const feita = !!x.feita;
    const meta = [`<span>${esc(t.local)}</span>`];
    const subs = t.subtarefas || [];
    if (subs.length && !feita) meta.push(`<span class="numeros">${(estado.subs[k] || []).length}/${subs.length} etapas</span>`);
    if (feita && x.feita.pendente) meta.push('<span class="etiqueta etiqueta--alerta">Na fila de envio</span>');
    else if (feita) meta.push(`<span>Concluída às ${esc(x.feita.hora)}</span>`);
    if (estado.cronometros[k] && estado.cronometros[k].inicio) meta.push('<span class="etiqueta etiqueta--acento">Cronômetro ligado</span>');
    if (x.troca) meta.push(`<span class="etiqueta etiqueta--acento">Troca com ${esc(membro(x.troca.de)?.nome)}</span>`);
    return `<li class="item ${feita ? 'item--feito' : ''} ${ui.carimbo === k ? 'carimbar' : ''}">
      <button class="marcar" data-acao="concluir" data-tarefa="${t.id}" data-dia="${D.iso(dia)}" aria-pressed="${feita}" aria-label="${feita ? 'Desfazer conclusão de' : 'Concluir'} ${esc(t.nome)}"><span class="marcar__caixa">${ic('check')}</span></button>
      <button class="item__corpo item__abrir" data-acao="abrir" data-tela="tarefa" data-tarefa="${t.id}" data-dia="${D.iso(dia)}"><span class="item__nome">${esc(t.nome)}</span><span class="item__meta">${meta.join('')}</span></button>
      ${podeTrocar && !feita ? `<button class="botao-icone" data-acao="abrir-troca" data-tarefa="${t.id}" data-dia="${D.iso(dia)}" aria-label="Pedir troca de ${esc(t.nome)}">${ic('arrow-left-right', 'icone--p')}</button>` : ''}
    </li>`;
  }

  // Anel da casa: um segmento por pessoa (proporcional às tarefas dela hoje), preenchido pelo que já foi feito.
  function anelCasa() {
    const dia = D.hoje();
    const pessoas = estado.membros.map((m) => { const l = D.tarefasDe(estado, m.id, dia); return { m, total: l.length, feitas: l.filter((x) => x.feita).length }; });
    const total = pessoas.reduce((s, p) => s + p.total, 0);
    const feitas = pessoas.reduce((s, p) => s + p.feitas, 0);
    const pct = total ? Math.round((feitas / total) * 100) : 0;
    const r = 84, C = 2 * Math.PI * r, folga = total > 1 ? 6 : 0;
    let inicio = 0; const arcos = [];
    for (const p of pessoas) {
      if (!p.total) continue;
      const seg = (p.total / total) * C;
      const comp = Math.max(0, seg - folga);
      const cheio = comp * (p.feitas / p.total);
      arcos.push(`<g data-cor="${p.m.cor}"><circle class="anel__trilho" r="${r}" cx="100" cy="100" stroke-dasharray="${comp} ${C}" stroke-dashoffset="${-inicio}"/>${cheio ? `<circle class="anel__cheio" r="${r}" cx="100" cy="100" stroke-dasharray="${cheio} ${C}" stroke-dashoffset="${-inicio}"/>` : ''}</g>`);
      inicio += seg;
    }
    return `<section class="anel" aria-label="${pct}% das tarefas da casa concluídas hoje: ${feitas} de ${total}">
      <div class="anel__figura"><svg viewBox="0 0 200 200" aria-hidden="true"><g transform="rotate(-90 100 100)">${arcos.join('') || `<circle class="anel__trilho" r="${r}" cx="100" cy="100"/>`}</g></svg>
        <div class="anel__centro" aria-hidden="true"><span class="anel__pct numeros">${pct}%</span><span class="legenda">da casa hoje</span></div></div>
      <ul class="anel__legenda" aria-hidden="true">${pessoas.map((p) => `<li>${avatar(p.m, 'avatar--p')}<span class="numeros">${p.total ? `${p.feitas}/${p.total}` : 'livre'}</span></li>`).join('')}</ul>
    </section>`;
  }

  /* ---------- Tela: Início ---------- */
  function telaInicio() {
    const dia = D.hoje();
    const minhas = D.tarefasDe(estado, estado.eu, dia);
    const feitas = minhas.filter((x) => x.feita).length;
    const proxima = minhas.find((x) => !x.feita);
    const pedidos = estado.trocas.filter((x) => x.para === estado.eu && x.status === 'pendente');
    const enviados = estado.trocas.filter((x) => x.de === estado.eu && x.status === 'pendente');
    const ini = D.segundaDe(dia);

    const seuDia = `<section class="seu-dia" aria-labelledby="seu-dia-titulo">
      <div class="seu-dia__topo"><h2 class="titulo-secao" id="seu-dia-titulo">Seu dia</h2>
        ${minhas.length ? `<p class="seu-dia__numero"><span class="so-leitor">${feitas} de ${minhas.length} concluídas.</span><span class="seu-dia__feitas" aria-hidden="true"><span class="rolo" data-valor="${feitas}">${Array.from({ length: minhas.length + 1 }, (_, i) => `<span>${i}</span>`).join('')}</span></span><span class="seu-dia__total" aria-hidden="true">de ${minhas.length}</span></p>` : ''}</div>
      ${!minhas.length ? `<p class="texto-2" style="margin:var(--esp-2) 0 0">Nenhuma tarefa sua hoje. O rodízio volta a incluir você nos próximos dias.</p>`
        : proxima ? `<p class="agora__rotulo">Próxima</p><p class="agora__tarefa">${esc(proxima.tarefa.nome)}</p><p class="agora__local">${esc(proxima.tarefa.local)}${proxima.tarefa.subtarefas && proxima.tarefa.subtarefas.length ? `, ${plural(proxima.tarefa.subtarefas.length, 'etapa', 'etapas')}` : ''}</p>
          <div class="seu-dia__acoes"><button class="botao botao--tinta" data-acao="concluir" data-tarefa="${proxima.tarefa.id}" data-dia="${D.iso(dia)}">${ic('check', 'icone--p')}Concluir</button><button class="botao botao--contorno" data-acao="abrir" data-tela="tarefa" data-tarefa="${proxima.tarefa.id}" data-dia="${D.iso(dia)}">Abrir</button></div>`
        : `<p class="agora__tarefa">Tudo feito por hoje.</p><p class="agora__local">${plural(feitas, 'tarefa concluída', 'tarefas concluídas')}${seqTexto(estado.eu) ? `, ${seqTexto(estado.eu)}` : ''}.</p>`}
    </section>`;

    // Aplausos recebidos ainda não vistos
    const vistos = estado.reacoesVistas || [];
    const novos = Object.entries(estado.conclusoes).filter(([k, v]) => v.membro === estado.eu && v.reacoes && Object.keys(v.reacoes).length && !vistos.includes(k)).slice(0, 1);
    const aplausos = novos.map(([k, v]) => {
      const nomes = Object.keys(v.reacoes).map((id) => membro(id)?.nome).filter(Boolean);
      const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
      return `<div class="aplauso" role="status">${ic('hand-heart')}<p>${esc(lista)} ${nomes.length > 1 ? 'aplaudiram' : 'aplaudiu'} sua tarefa ${esc(tarefa(k.split('|')[0])?.nome)}.</p><button class="botao-icone" data-acao="ver-aplausos" aria-label="Dispensar">${ic('x', 'icone--p')}</button></div>`;
    }).join('');

    const ds = D.desafio(estado, ini);
    const desafio = `<button class="desafio" data-acao="abrir" data-tela="desafio">
      <span class="desafio__topo"><span class="agora__rotulo">Desafio da semana</span><span class="legenda numeros">meta ${ds.meta}%</span></span>
      <span class="desafio__linha"><span class="desafio__pct numeros">${ds.pct}%</span><span class="texto-2">${ds.batido ? 'Meta batida.' : 'da casa concluída até agora'}</span></span>
      <span class="desafio__barra" aria-hidden="true"><i style="width:${Math.min(100, ds.pct)}%"></i><b style="left:${ds.meta}%"></b></span>
      <span class="desafio__premio">${esc(estado.desafio.recompensa)}</span>
      ${ds.lider ? `<span class="desafio__lider">${avatar(ds.lider, 'avatar--p')}${esc(ds.lider.nome)} lidera com ${ds.placar[0].pontos} pontos</span>` : ''}
    </button>`;

    const comodos = D.comodos(estado);
    const statusComodo = (c) => c.dias === null ? ['Ainda sem limpeza', 'alerta'] : c.dias === 0 ? ['Limpo hoje', 'sucesso'] : c.dias === 1 ? ['Limpo ontem', 'sucesso'] : [`Há ${c.dias} dias`, c.dias >= 4 ? 'alerta' : ''];
    const mapa = `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Cômodos</h2><span class="legenda">${plural(comodos.length, 'cômodo', 'cômodos')}</span></div>
      <ul class="comodos">${comodos.map((c) => { const [txt, tipo] = statusComodo(c); return `<li><button class="comodo" data-acao="abrir-comodo" data-comodo="${esc(c.nome)}" data-matiz="${matizDe(c.nome)}"><span class="comodo__icone">${ic(iconeComodo(c.nome))}</span><span class="comodo__nome">${esc(c.nome)}</span><span class="etiqueta ${tipo ? `etiqueta--${tipo}` : ''}">${txt}</span>${c.pendentes ? `<span class="comodo__pend">${plural(c.pendentes, 'pendente hoje', 'pendentes hoje')}</span>` : `<span class="comodo__pend comodo__pend--ok">${c.hojeTotal ? 'Em dia hoje' : 'Nada para hoje'}</span>`}</button></li>`; }).join('')}</ul></section>`;

    const acabou = estado.produtos.filter((p) => p.acabou).length;
    const atalhos = `<nav class="atalhos" aria-label="Atalhos">
      <button class="atalho" data-acao="nova-avulsa" data-matiz="1"><span class="atalho__icone">${ic('plus')}</span><span>Tarefa avulsa</span></button>
      <button class="atalho" data-acao="abrir" data-tela="produtos" data-matiz="3"><span class="atalho__icone">${ic('shopping-basket')}</span><span>Produtos${acabou ? ` <b class="atalho__num">${acabou}</b>` : ''}</span></button>
      <button class="atalho" data-acao="abrir" data-tela="estatisticas" data-matiz="6"><span class="atalho__icone">${ic('chart-column')}</span><span>Números</span></button>
    </nav>`;

    const blocoPedidos = pedidos.map((p) => {
      const de = membro(p.de); const t = tarefa(p.tarefa); const d = D.deIso(p.data);
      return `<section class="pedido" aria-label="Pedido de troca">
        <p class="pedido__rotulo">Pedido de troca</p>
        <p class="pedido__texto">${avatar(de)}<span>${esc(de.nome)} pediu que você assuma <strong>${esc(t.nome)}</strong> na ${esc(D.fmt.diaSemana(d).toLowerCase())}, ${esc(D.fmt.diaMes(d))}.${p.motivo ? `<br><span class="texto-2">"${esc(p.motivo)}"</span>` : ''}</span></p>
        <div class="pedido__acoes"><button class="botao botao--texto botao--pequeno" data-acao="recusar-troca" data-id="${p.id}">Recusar</button><button class="botao botao--tinta botao--pequeno" data-acao="aceitar-troca" data-id="${p.id}">Aceitar</button></div>
      </section>`;
    }).join('');

    const blocoEnviados = enviados.length ? `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Trocas pedidas</h2></div><ul class="lista">${enviados.map((p) => {
      const t = tarefa(p.tarefa); const para = membro(p.para); const d = D.deIso(p.data);
      return `<li class="item">${avatar(para)}<div class="item__corpo"><span class="item__nome">${esc(t.nome)}</span><span class="item__meta"><span>${esc(D.fmt.diaSemana(d))}, ${esc(D.fmt.diaMes(d))}</span><span class="etiqueta">Aguardando ${esc(para.nome)}</span></span></div><button class="botao botao--texto botao--pequeno" data-acao="cancelar-troca" data-id="${p.id}">Cancelar</button></li>`;
    }).join('')}</ul></section>` : '';

    let fechamento = '';
    if (estado.fechamentoVisto !== D.iso(ini)) {
      const segAnt = D.somarDias(ini, -7);
      const dsAnt = D.desafio(estado, segAnt);
      if (dsAnt.prev) {
        const minhasSemana = estado.tarefas.filter((t) => D.responsavelRodizio(estado, t, ini) === estado.eu && D.diasDaSemana(ini).some((d) => D.ocorre(t, d)));
        fechamento = `<section class="fechamento" aria-labelledby="fech-titulo">
          <div class="fechamento__topo"><p class="agora__rotulo" id="fech-titulo">Semana encerrada, ${esc(D.fmt.intervalo(segAnt))}</p>
            <button class="botao-icone" data-acao="fechar-fechamento" aria-label="Dispensar resumo da semana">${ic('x', 'icone--p')}</button></div>
          <p class="fechamento__pct"><span>${dsAnt.pct}%</span> ${dsAnt.batido ? `da casa concluída. Desafio de ${dsAnt.meta}% batido.` : `da casa concluída. A meta era ${dsAnt.meta}%.`}</p>
          ${dsAnt.lider ? `<p class="fechamento__vencedor">${avatar(dsAnt.lider, 'avatar--p')}<span>${esc(dsAnt.lider.nome)} fez mais pontos${dsAnt.batido ? ` e ganhou: ${esc(estado.desafio.recompensa.replace(/^quem fizer mais pontos /i, ''))}` : ''}.</span></p>` : ''}
          <ul class="fechamento__pessoas">${dsAnt.placar.map((p) => `<li>${avatar(p.membro, 'avatar--p')}<span class="numeros">${p.pontos} pts</span><span class="so-leitor"> de ${esc(p.membro.nome)}</span></li>`).join('')}</ul>
          <p class="fechamento__nova">Suas tarefas nesta semana: ${esc(minhasSemana.map((t) => t.nome).join(', ') || 'nenhuma')}.</p>
          <button class="botao botao--secundario botao--pequeno" data-acao="ver-rodizio">Ver a divisão completa</button>
        </section>`;
      }
    }

    return `<main class="tela">
      <header class="inicio-topo">
        <div><h1 class="titulo-tela">${esc(estado.casa.nome)}</h1><p class="legenda" style="margin:2px 0 0">${esc(D.fmt.diaLongo(dia))}</p></div>
        <button class="botao-icone" data-acao="abrir" data-tela="perfil" aria-label="Seu perfil">${avatar(eu(), 'avatar--g')}</button>
      </header>
      ${avisoOffline()}${anelCasa()}${aplausos}${seuDia}${blocoPedidos}
      ${atalhos}
      <section class="secao">
        <div class="secao__topo"><h2 class="titulo-secao">Suas tarefas de hoje</h2></div>
        ${minhas.length ? `<ul class="lista">${minhas.map((x) => itemTarefa(x, dia, { podeTrocar: true })).join('')}</ul>` : `<p class="texto-2" style="margin:0">Sem tarefas para você hoje.</p>`}
      </section>
      ${blocoEnviados}
      <div class="secao secao--junta">${desafio}</div>
      ${mapa}
      ${fechamento}
    </main>`;
  }

  /* ---------- Tela: detalhe da tarefa ---------- */
  function telaTarefa(tarefaId, diaIso) {
    const t = tarefa(tarefaId);
    if (!t) return telaInicio();
    const d = D.deIso(diaIso);
    const k = D.chave(t.id, d);
    const quem = membro(D.responsavel(estado, t, d));
    const feita = estado.conclusoes[k];
    const subs = t.subtarefas || [];
    const marcadas = estado.subs[k] || [];
    const cr = estado.cronometros[k] || { inicio: null, acumulado: 0 };
    const seg = Math.floor(cr.acumulado + (cr.inicio ? (Date.now() - cr.inicio) / 1000 : 0));
    const fotos = estado.fotos[k] || {};
    const souEu = quem && quem.id === estado.eu;
    const tempoFeito = feita && feita.tempo ? `, em ${D.fmt.duracao(feita.tempo)}` : '';
    const reac = feita && feita.reacoes ? Object.keys(feita.reacoes).length : 0;

    const blocoFoto = (lado, rotulo) => fotos[lado]
      ? `<figure class="foto"><div class="foto__img" role="img" aria-label="${rotulo} de ${esc(t.nome)}" style="background-image:url('${fotos[lado]}')"></div><figcaption>${rotulo}</figcaption><button class="botao-icone foto__remover" data-acao="remover-foto" data-lado="${lado}" data-chave="${k}" aria-label="Remover foto ${rotulo.toLowerCase()}">${ic('x', 'icone--p')}</button></figure>`
      : `<label class="foto foto--vazia">${ic('camera')}<span>${rotulo}</span><input type="file" accept="image/*" class="so-leitor" data-campo="foto" data-lado="${lado}" data-chave="${k}"></label>`;

    return `<main class="tela tela--sem-barra">
      ${cabecalho(esc(t.nome), { voltar: true, sub: `${esc(D.fmt.diaLongo(d))}` })}
      <section class="secao secao--junta">
        <dl class="ficha">
          <div><dt>Cômodo</dt><dd>${esc(t.local)}</dd></div>
          <div><dt>Esforço</dt><dd>${pesoHtml(t)} ${NOMES_PESO[D.pesoDe(t)]}, ${D.pesoDe(t) * 10} pts</dd></div>
          <div><dt>Frequência</dt><dd>${esc(freqTexto(t))}</dd></div>
          <div><dt>Responsável</dt><dd>${avatar(quem, 'avatar--p')}${esc(quem ? quem.nome : 'Ninguém')}${t.fixa ? ' <span class="etiqueta">Fixa</span>' : ''}</dd></div>
        </dl>
        ${feita ? `<p class="feito-por">${ic('check', 'icone--p')}Concluída por ${esc(membro(feita.membro)?.nome)} às ${esc(feita.hora)}${tempoFeito}.${reac ? ` ${plural(reac, 'aplauso', 'aplausos')}.` : ''}</p>` : ''}
      </section>
      ${subs.length ? `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Etapas</h2><span class="legenda numeros">${marcadas.length} de ${subs.length}</span></div>
        <ul class="lista">${subs.map((s) => { const on = marcadas.includes(s.id); return `<li class="item item--compacto ${on ? 'item--feito' : ''}"><button class="marcar marcar--p" data-acao="sub" data-chave="${k}" data-sub="${s.id}" aria-pressed="${on}" aria-label="${on ? 'Desmarcar' : 'Marcar'} ${esc(s.nome)}"><span class="marcar__caixa">${ic('check')}</span></button><span class="item__nome">${esc(s.nome)}</span></li>`; }).join('')}</ul></section>` : ''}
      ${!feita ? `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Cronômetro</h2><span class="legenda">Ajuda a calibrar o esforço</span></div>
        <div class="cronometro"><span class="cronometro__tempo numeros" data-chave="${k}" aria-live="off">${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}</span>
          <div class="cronometro__acoes">${cr.inicio ? `<button class="botao botao--secundario botao--pequeno" data-acao="cron-pausar" data-chave="${k}">Pausar</button>` : `<button class="botao botao--secundario botao--pequeno" data-acao="cron-iniciar" data-chave="${k}">${seg ? 'Continuar' : 'Iniciar'}</button>`}${seg ? `<button class="botao botao--texto botao--pequeno" data-acao="cron-zerar" data-chave="${k}">Zerar</button>` : ''}</div></div></section>` : ''}
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Antes e depois</h2><span class="legenda">Opcional</span></div>
        <div class="fotos">${blocoFoto('antes', 'Antes')}${blocoFoto('depois', 'Depois')}</div></section>
      <section class="secao acoes-tarefa">
        <button class="botao ${feita ? 'botao--contorno' : 'botao--tinta'} botao--largo" data-acao="concluir" data-tarefa="${t.id}" data-dia="${diaIso}">${feita ? 'Desfazer conclusão' : `${ic('check', 'icone--p')}Concluir tarefa`}</button>
        <div class="acoes-tarefa__linha">
          ${souEu && !feita ? `<button class="botao botao--secundario" data-acao="abrir-troca" data-tarefa="${t.id}" data-dia="${diaIso}">${ic('arrow-left-right', 'icone--p')}Pedir troca</button>` : ''}
          <button class="botao botao--secundario" data-acao="editar-tarefa" data-tarefa="${t.id}">${ic('pencil', 'icone--p')}Editar</button>
        </div>
      </section>
    </main>`;
  }

  /* ---------- Tela: Família ---------- */
  function quandoTexto(data, hora) {
    const h = D.iso(D.hoje());
    if (data === h) {
      const [hh, mm] = hora.split(':').map(Number);
      const min = D.minutosAgora() - (hh * 60 + mm);
      if (min >= 0 && min < 60) return min < 2 ? 'agora' : `há ${min} min`;
      return `hoje, ${hora}`;
    }
    if (data === D.iso(D.somarDias(D.hoje(), -1))) return `ontem, ${hora}`;
    return `${D.fmt.diaCurto(D.deIso(data)).toLowerCase()}, ${D.fmt.diaMes(D.deIso(data))}`;
  }
  function atividadeHtml() {
    const itens = D.atividade(estado, 10);
    if (!itens.length) return '<p class="texto-2" style="margin:0">As conclusões da família aparecem aqui.</p>';
    return `<ol class="atividade">${itens.map((x) => {
      const m = membro(x.membro); const t = tarefa(x.tarefaId);
      const n = Object.keys(x.reacoes || {}).length;
      const meu = x.membro === estado.eu;
      const aplaudi = !!(x.reacoes && x.reacoes[estado.eu]);
      const botao = meu ? (n ? `<span class="legenda numeros">${plural(n, 'aplauso', 'aplausos')}</span>` : '')
        : `<button class="aplaudir" data-acao="aplaudir" data-chave="${x.k}" aria-pressed="${aplaudi}" aria-label="${aplaudi ? 'Retirar aplauso' : 'Aplaudir'}: ${esc(m?.nome)} concluiu ${esc(t.nome)}">${ic('hand-heart', 'icone--p')}${n ? `<span class="numeros">${n}</span>` : ''}</button>`;
      return `<li>${avatar(m, 'avatar--p')}<span class="atividade__texto">${esc(m ? m.nome : 'Alguém')} concluiu ${esc(t.nome)}<time class="legenda">${esc(x.pendente ? 'na fila de envio' : quandoTexto(x.data, x.hora))}</time></span>${botao}</li>`;
    }).join('')}</ol>`;
  }
  function telaFamilia() {
    const dia = D.hoje();
    const placar = D.placarSemana(estado, D.segundaDe(dia)).sort((a, b) => b.pontos - a.pontos);
    const maior = Math.max(1, ...placar.map((p) => p.pontos));
    const lider = placar[0] && placar[0].pontos > 0 && (!placar[1] || placar[0].pontos > placar[1].pontos) ? placar[0].membro.id : null;
    const linhas = placar.map((p) => {
      const nv = D.nivelDe(D.pontosDe(estado, p.membro.id));
      const sq = seqTexto(p.membro.id);
      return `<li><button class="placar__linha" data-acao="abrir" data-tela="membro" data-membro="${p.membro.id}" data-cor="${p.membro.cor}" aria-label="${esc(p.membro.nome)}: ${p.pontos} pontos na semana, ${p.feitas} de ${p.previstas} tarefas, nível ${nv.indice}, ${nv.nome}${sq ? `, ${sq}` : ''}${p.membro.id === lider ? ', na frente' : ''}. Ver a semana">
        ${avatar(p.membro, 'avatar--g', `av-${p.membro.id}`)}
        <span><span class="placar__nome">${esc(p.membro.nome)}${p.membro.id === estado.eu ? ' (você)' : ''}${p.membro.id === lider ? '<span class="placar__lider">Na frente</span>' : ''}</span>
          <span class="placar__seq">Nível ${nv.indice}, ${esc(nv.nome)}${sq ? `. ${sq}` : ''}</span>
          <span class="placar__barra"><i style="width:${Math.round((p.pontos / maior) * 100)}%"></i></span></span>
        <span class="placar__numero"><span>${p.pontos}<small> pts</small></span><small class="placar__tarefas">${p.feitas} de ${p.previstas} tarefas</small></span>
      </button></li>`;
    }).join('');
    const hojeCasa = estado.membros.map((m) => {
      const lista = D.tarefasDe(estado, m.id, dia);
      const f = lista.filter((x) => x.feita).length;
      const fora = D.ausente(estado, m.id, dia);
      return `<div class="membro-hoje">
        <div class="membro-hoje__topo">${avatar(m)}<strong>${esc(m.nome)}</strong><span class="legenda numeros">${fora ? 'Ausente' : lista.length ? `${f} de ${lista.length}` : 'Sem tarefas'}</span></div>
        ${lista.length ? `<ul class="mini-tarefas">${lista.map((x) => `<li class="${x.feita ? 'feito' : ''}"><span class="ponto">${x.feita ? ic('check') : ''}</span>${esc(x.tarefa.nome)}<span class="so-leitor">${x.feita ? ', concluída' : ', pendente'}</span></li>`).join('')}</ul>` : ''}
      </div>`;
    }).join('');
    const conq = D.conquistas(estado, estado.eu);
    return `<main class="tela">
      ${cabecalho('Família', { acoes: `<button class="botao botao--secundario botao--pequeno" data-acao="abrir" data-tela="historico">${ic('history', 'icone--p')}Histórico</button>` })}
      ${avisoOffline()}
      <section class="secao secao--junta">
        <div class="secao__topo secao__topo--empilhado"><h2 class="titulo-secao">Placar da semana</h2><span class="legenda">${esc(D.fmt.intervalo(D.segundaDe(dia)))}. Cada tarefa vale 10 pontos por nível de esforço.</span></div>
        <ul class="placar">${linhas}</ul>
      </section>
      <div class="secao secao--junta"><button class="linha-link" data-acao="abrir" data-tela="conquistas">${ic('award')}<span><strong>Suas conquistas</strong><small>${conq.filter((c) => c.feita).length} de ${conq.length} medalhas</small></span>${ic('chevron-right', 'icone--p')}</button></div>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Hoje na casa</h2></div>${hojeCasa}</section>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Atividade</h2><span class="legenda">Aplauda o que a família fez</span></div>${atividadeHtml()}</section>
    </main>`;
  }

  function telaMembro(id) {
    const m = membro(id);
    const ini = D.segundaDe(D.hoje());
    const h = D.iso(D.hoje());
    const pts = D.pontosDe(estado, id); const nv = D.nivelDe(pts);
    const dias = D.diasDaSemana(ini).map((d) => {
      const lista = D.tarefasDe(estado, id, d);
      const passado = D.iso(d) < h;
      const fora = D.ausente(estado, id, d);
      return `<li class="semana__dia ${D.iso(d) === h ? 'semana__dia--hoje' : ''}">
        <div class="semana__rotulo">${esc(D.fmt.diaCurto(d))}<small>${esc(D.fmt.diaMes(d))}</small></div>
        <div>${fora ? '<p class="legenda" style="margin:var(--esp-2) 0">Ausente</p>' : lista.length ? `<ul class="lista">${lista.map((x) => {
          const status = x.feita ? `<span class="etiqueta etiqueta--sucesso">Concluída</span>` : passado ? `<span class="etiqueta etiqueta--alerta">Não concluída</span>` : '';
          return `<li class="item"><button class="item__corpo item__abrir" data-acao="abrir" data-tela="tarefa" data-tarefa="${x.tarefa.id}" data-dia="${D.iso(d)}"><span class="item__nome">${esc(x.tarefa.nome)}</span><span class="item__meta"><span>${esc(x.tarefa.local)}</span>${status}</span></button></li>`;
        }).join('')}</ul>` : '<p class="legenda" style="margin:var(--esp-2) 0">Sem tarefas</p>'}</div>
      </li>`;
    }).join('');
    return `<main class="tela tela--sem-barra">
      ${cabecalho(esc(m.nome), { voltar: true, sub: `Nível ${nv.indice}, ${esc(nv.nome)}. ${D.fmt.numero(pts)} pontos`, acoes: avatar(m, 'avatar--g', `av-${m.id}`) })}
      <section class="secao secao--junta"><p class="legenda" style="margin:0 0 var(--esp-2)">Semana de ${esc(D.fmt.intervalo(ini))}</p><ul class="semana">${dias}</ul></section>
    </main>`;
  }

  function telaHistorico() {
    const atual = D.segundaDe(D.hoje());
    const semanas = [1, 2, 3, 4].map((n) => D.somarDias(atual, -7 * n));
    const tem = semanas.some((s) => D.placarSemana(estado, s).some((p) => p.feitas > 0));
    const corpo = !tem ? `<div class="vazio" style="padding-left:0"><h2 class="vazio__titulo">Sem semanas anteriores</h2><p>O histórico aparece aqui a partir da segunda semana de uso.</p></div>`
      : semanas.map((ini) => {
        const ds = D.desafio(estado, ini);
        const aberta = ui.histAberta === D.iso(ini);
        const detalhe = aberta ? `<div class="semana-hist__detalhe">${estado.membros.map((m) => {
          const nomes = {};
          D.diasDaSemana(ini).forEach((d) => D.tarefasDe(estado, m.id, d).filter((x) => x.feita).forEach((x) => { nomes[x.tarefa.nome] = (nomes[x.tarefa.nome] || 0) + 1; }));
          const lista = Object.entries(nomes).map(([n, q]) => q > 1 ? `${n} (${q}x)` : n).join(', ');
          return `<h3>${avatar(m, 'avatar--p')}${esc(m.nome)}</h3><p>${esc(lista || 'Nenhuma tarefa concluída')}</p>`;
        }).join('')}</div>` : '';
        return `<div class="semana-hist">
          <button data-acao="hist" data-semana="${D.iso(ini)}" aria-expanded="${aberta}">
            <span class="semana-hist__titulo"><strong>${esc(D.fmt.intervalo(ini))}</strong><span class="legenda">${ds.feitas} de ${ds.prev} tarefas. ${ds.batido ? 'Desafio batido.' : 'Desafio não batido.'}</span></span>
            <span class="semana-hist__pct">${ds.pct}%</span>${ic('chevron-right', 'icone--p')}
          </button>
          <div class="semana-hist__totais">${ds.placar.map((p) => `<span>${avatar(p.membro, 'avatar--p')}<span class="so-leitor">${esc(p.membro.nome)}:</span>${p.pontos} pts</span>`).join('')}</div>
          ${detalhe}
        </div>`;
      }).join('');
    return `<main class="tela tela--sem-barra">${cabecalho('Histórico', { voltar: true })}<section class="secao secao--junta">${corpo}</section></main>`;
  }

  function telaConquistas() {
    const lista = D.conquistas(estado, estado.eu);
    const pts = D.pontosDe(estado, estado.eu); const nv = D.nivelDe(pts);
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Conquistas', { voltar: true, sub: `${lista.filter((c) => c.feita).length} de ${lista.length} medalhas` })}
      <section class="secao secao--junta">
        <div class="nivel">
          <div class="nivel__topo"><span class="avatar-selo">${avatar(eu(), 'avatar--xg')}<span class="avatar-selo__icone">${ic(eu().icone || 'brush', 'icone--p')}</span></span><span class="nivel__num numeros">${nv.indice}</span><span><strong>${esc(nv.nome)}</strong><small>${D.fmt.numero(pts)} pontos no total</small></span></div>
          <div class="nivel__barra" aria-hidden="true"><i style="width:${Math.round(nv.progresso * 100)}%"></i></div>
          <p class="legenda" style="margin:var(--esp-2) 0 0">${nv.prox ? `Faltam ${D.fmt.numero(nv.falta)} pontos para ${esc(nv.prox.nome)}.` : 'Nível máximo alcançado.'}</p>
          <ol class="niveis" aria-label="Níveis">${D.NIVEIS.map((n, i) => `<li class="${i < nv.indice ? 'on' : ''}"><span>${esc(n.nome)}</span><span class="numeros">${D.fmt.numero(n.min)}</span></li>`).join('')}</ol>
        </div>
      </section>
      <section class="secao"><ul class="medalhas">${lista.map((c, i) => `<li class="medalha ${c.feita ? 'medalha--on' : ''}" data-matiz="${(i % 6) + 1}">
        <span class="medalha__selo">${ic(c.icone)}</span><strong>${esc(c.nome)}</strong><small>${esc(c.descricao)}</small><span class="medalha__prog numeros">${esc(c.progresso)}</span>
      </li>`).join('')}</ul></section>
    </main>`;
  }

  function telaEstatisticas() {
    const ref = new Date(D.hoje()); ref.setDate(1); ref.setMonth(ref.getMonth() + ui.mesStats);
    const mes = ref.getMonth(), ano = ref.getFullYear();
    const doMes = Object.entries(estado.conclusoes).filter(([k]) => { const d = D.deIso(k.split('|')[1]); return d.getMonth() === mes && d.getFullYear() === ano; });
    const total = doMes.length;
    const dias = []; const fim = new Date(ano, mes + 1, 0); const lim = D.hoje() < fim ? D.hoje() : fim;
    for (let d = new Date(ano, mes, 1); d <= lim; d = D.somarDias(d, 1)) dias.push(new Date(d));
    const previstas = dias.reduce((s, d) => s + D.tarefasDaCasa(estado, d).length, 0);
    const taxa = previstas ? Math.round((dias.reduce((s, d) => s + D.tarefasDaCasa(estado, d).filter((x) => x.feita).length, 0) / previstas) * 100) : 0;
    const tempos = doMes.map(([, v]) => v.tempo).filter(Boolean);
    const medio = tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : 0;
    const porPessoa = estado.membros.map((m) => ({ m, n: doMes.filter(([, v]) => v.membro === m.id).length })).sort((a, b) => b.n - a.n);
    const maxP = Math.max(1, ...porPessoa.map((x) => x.n));
    const porComodo = {}; doMes.forEach(([k]) => { const t = tarefa(k.split('|')[0]); if (t) porComodo[t.local] = (porComodo[t.local] || 0) + 1; });
    const comodos = Object.entries(porComodo).sort((a, b) => b[1] - a[1]); const maxC = Math.max(1, ...comodos.map((x) => x[1]));
    const porTarefaTempo = {}; doMes.forEach(([k, v]) => { if (!v.tempo) return; const t = tarefa(k.split('|')[0]); if (!t) return; (porTarefaTempo[t.nome] = porTarefaTempo[t.nome] || []).push(v.tempo); });
    const tempoTarefas = Object.entries(porTarefaTempo).map(([n, l]) => [n, Math.round(l.reduce((a, b) => a + b, 0) / l.length)]).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const semanas = [3, 2, 1, 0].map((n) => { const ini = D.somarDias(D.segundaDe(D.hoje()), -7 * n); return { ini, ds: D.desafio(estado, ini) }; });
    const barra = (rotulo, valor, max, extra = '', cor = '') => `<li ${cor ? `data-cor="${cor}"` : ''}><span class="barras__rotulo">${rotulo}</span><span class="barras__trilho"><i style="width:${Math.round((valor / max) * 100)}%"></i></span><span class="barras__valor numeros">${extra || valor}</span></li>`;
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Números', { voltar: true })}
      <section class="secao secao--junta">
        <div class="mes-nav"><button class="botao-icone" data-acao="mes" data-valor="-1" aria-label="Mês anterior">${ic('chevron-left')}</button><strong>${esc(D.fmt.mes(ref))}</strong><button class="botao-icone" data-acao="mes" data-valor="1" aria-label="Próximo mês" ${ui.mesStats >= 0 ? 'disabled' : ''}>${ic('chevron-right')}</button></div>
        <dl class="kpis"><div><dt>Tarefas concluídas</dt><dd class="numeros">${total}</dd></div><div><dt>Da casa em dia</dt><dd class="numeros">${taxa}%</dd></div><div><dt>Tempo médio</dt><dd class="numeros ${medio ? '' : 'kpis__vazio'}">${medio ? D.fmt.duracao(medio).replace(/ \d+ s$/, '') : 'Use o cronômetro'}</dd></div></dl>
      </section>
      ${total ? `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Por pessoa</h2></div><ul class="barras">${porPessoa.map((x) => barra(`${avatar(x.m, 'avatar--p')}${esc(x.m.nome)}`, x.n, maxP, '', x.m.cor)).join('')}</ul></section>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Por cômodo</h2></div><ul class="barras">${comodos.map(([n, v]) => barra(esc(n), v, maxC)).join('')}</ul></section>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Últimas 4 semanas</h2><span class="legenda">% da casa concluída</span></div><ul class="barras">${semanas.map((s) => barra(esc(D.fmt.diaMes(s.ini)), s.ds.pct, 100, `${s.ds.pct}%`)).join('')}</ul></section>
      ${tempoTarefas.length ? `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Tempo médio por tarefa</h2><span class="legenda">Medido com o cronômetro</span></div><ul class="barras">${tempoTarefas.map(([n, s]) => barra(esc(n), s, tempoTarefas[0][1], D.fmt.duracao(s).replace(/ \d+ s$/, ''))).join('')}</ul></section>` : ''}`
      : `<div class="vazio"><h2 class="vazio__titulo">Sem conclusões neste mês</h2><p>Os números aparecem conforme a família conclui as tarefas.</p></div>`}
    </main>`;
  }

  /* ---------- Tela: Tarefas ---------- */
  function telaTarefas() {
    const ref = D.somarDias(D.hoje(), ui.semanaTarefas * 7);
    const ini = D.segundaDe(ref);
    const linha = (t) => {
      const quem = membro(D.responsavelRodizio(estado, t, ini));
      const extra = t.freq === 'dias' ? `<span class="dias" aria-label="${esc(freqTexto(t))}">${D.LETRAS_DIAS.map((l, i) => `<span class="${t.dias.includes(i + 1) ? 'on' : ''}" aria-hidden="true">${l}</span>`).join('')}</span>`
        : t.freq === 'diaria' ? '' : `<span>${esc(freqTexto(t))}</span>`;
      return `<li class="item">
        <div class="item__corpo"><span class="item__nome">${esc(t.nome)}</span><span class="item__meta"><span>${esc(t.local)}</span>${extra}${pesoHtml(t)}${t.subtarefas && t.subtarefas.length ? `<span>${plural(t.subtarefas.length, 'etapa', 'etapas')}</span>` : ''}${t.fixa ? '<span class="etiqueta">Fixa</span>' : ''}</span></div>
        <div class="item__fim">${avatar(quem, 'avatar--p')}<span class="so-leitor">Na vez: ${esc(quem?.nome)}</span>
        <button class="botao-icone" data-acao="editar-tarefa" data-tarefa="${t.id}" aria-label="Editar ${esc(t.nome)}">${ic('pencil', 'icone--p')}</button></div>
      </li>`;
    };
    const grupos = [
      ['Todos os dias', estado.tarefas.filter((t) => t.freq === 'diaria')],
      ['Em dias fixos', estado.tarefas.filter((t) => t.freq === 'dias')],
      ['Mensais', estado.tarefas.filter((t) => t.freq === 'mensal')],
      ['Avulsas', estado.tarefas.filter((t) => t.freq === 'avulsa' && t.data >= D.iso(D.hoje()))]
    ];
    const carga = D.cargaSemana(estado, ini); const maxC = Math.max(1, ...Object.values(carga));
    const conteudo = estado.tarefas.length ? `
      <section class="secao secao--junta">
        <div class="alternar" role="group" aria-label="Semana do rodízio">
          <button data-acao="semana-tarefas" data-valor="0" aria-pressed="${ui.semanaTarefas === 0}">Esta semana</button>
          <button data-acao="semana-tarefas" data-valor="1" aria-pressed="${ui.semanaTarefas === 1}">Próxima semana</button>
        </div>
        <p class="legenda" style="margin:var(--esp-4) 0 0">${esc(D.fmt.intervalo(ini))}. A divisão equilibra o esforço, em pontos, e muda ${estado.config.quinzenal ? 'a cada duas semanas' : 'toda semana'}.</p>
        <ul class="carga" aria-label="Esforço da semana por pessoa">${estado.membros.map((m) => `<li data-cor="${m.cor}">${avatar(m, 'avatar--p')}<span class="carga__barra"><i style="width:${Math.round(((carga[m.id] || 0) / maxC) * 100)}%"></i></span><span class="numeros legenda">${carga[m.id] || 0} pts</span><span class="so-leitor">${esc(m.nome)}</span></li>`).join('')}</ul>
      </section>
      ${grupos.filter(([, l]) => l.length).map(([titulo, l]) => `<section class="secao"><div class="secao__topo"><h2 class="titulo-secao">${titulo}</h2><span class="legenda">${plural(l.length, 'tarefa', 'tarefas')}</span></div><ul class="lista">${l.map(linha).join('')}</ul></section>`).join('')}`
      : `<div class="vazio"><h2 class="vazio__titulo">Nenhuma tarefa cadastrada</h2><p>Cadastre as tarefas da casa. O rodízio distribui entre ${plural(estado.membros.length, 'pessoa', 'pessoas')} automaticamente.</p><button class="botao botao--tinta botao--largo" data-acao="nova-tarefa">${ic('plus')}Nova tarefa</button></div>`;
    return `<main class="tela">
      ${cabecalho('Tarefas', { acoes: estado.tarefas.length ? `<button class="botao botao--tinta botao--pequeno" data-acao="nova-tarefa">${ic('plus', 'icone--p')}Nova</button>` : '' })}
      ${conteudo}
    </main>`;
  }

  /* ---------- Tela: Mais (configurações) ---------- */
  function linhaMais(tela, icone, rotulo, valor = '', acao = 'abrir') {
    return `<li><button class="ajuste ajuste--cor" data-acao="${acao}" data-tela="${tela}" data-matiz="${matizDe(tela)}"><span class="ajuste__icone">${ic(icone, 'icone--p')}</span><span class="ajuste__corpo">${rotulo}${valor ? `<small>${valor}</small>` : ''}</span>${ic('chevron-right', 'icone--p icone--suave')}</button></li>`;
  }
  function telaMais() {
    const m = eu(); const pts = D.pontosDe(estado, m.id); const nv = D.nivelDe(pts);
    const conq = D.conquistas(estado, m.id);
    const ausentes = estado.ausencias.filter((a) => a.ate >= D.iso(D.hoje())).length;
    const acabou = estado.produtos.filter((p) => p.acabou).length;
    const lembretes = [estado.lembrete.ativo && `manhã ${estado.lembrete.hora}`, estado.lembreteNoite.ativo && `noite ${estado.lembreteNoite.hora}`].filter(Boolean).join(', ') || 'Desligados';
    return `<main class="tela">
      ${cabecalho('Mais')}
      <section class="secao secao--junta">
        <button class="perfil-cartao" data-acao="abrir" data-tela="perfil">
          <span class="avatar-selo">${avatar(m, 'avatar--xg')}<span class="avatar-selo__icone">${ic(m.icone || 'brush', 'icone--p')}</span></span>
          <span class="perfil-cartao__textos"><strong>${esc(m.nome)}</strong><small>Nível ${nv.indice}, ${esc(nv.nome)}. ${D.fmt.numero(pts)} pontos</small>
            <span class="nivel__barra" aria-hidden="true"><i style="width:${Math.round(nv.progresso * 100)}%"></i></span></span>
          ${ic('chevron-right', 'icone--p icone--suave')}
        </button>
      </section>
      <section class="secao"><h2 class="titulo-grupo">Casa</h2><ul class="lista">
        ${linhaMais('membros', 'users', 'Membros', `${plural(estado.membros.length, 'pessoa', 'pessoas')}, código ${estado.casa.codigo}`)}
        ${linhaMais('rodizio', 'refresh-cw', 'Rodízio', `${estado.config.virada === 7 ? 'Começa no domingo' : 'Começa na segunda'}, ${estado.config.quinzenal ? 'quinzenal' : 'semanal'}`)}
        ${linhaMais('desafio', 'target', 'Desafio da semana', `Meta de ${estado.desafio.meta}%`)}
        ${linhaMais('ausencias', 'plane', 'Ausências e férias', ausentes ? plural(ausentes, 'ausência programada', 'ausências programadas') : 'Nenhuma programada')}
        ${linhaMais('produtos', 'shopping-basket', 'Produtos de limpeza', acabou ? plural(acabou, 'item acabou', 'itens acabaram') : 'Tudo em casa')}
      </ul></section>
      <section class="secao"><h2 class="titulo-grupo">Você</h2><ul class="lista">
        ${linhaMais('conquistas', 'award', 'Conquistas', `${conq.filter((c) => c.feita).length} de ${conq.length} medalhas`)}
        ${linhaMais('estatisticas', 'chart-column', 'Números do mês', '')}
      </ul></section>
      <section class="secao"><h2 class="titulo-grupo">App</h2><ul class="lista">
        ${linhaMais('lembretes', 'bell', 'Lembretes', lembretes)}
        ${linhaMais('aparencia', 'palette', 'Aparência', `${{ sistema: 'Tema do celular', claro: 'Sempre claro', escuro: 'Sempre escuro' }[estado.config.tema]}, destaque ${DESTAQUES[estado.config.destaque]}`)}
        ${linhaMais('sons', 'volume-2', 'Sons e vibração', [estado.config.sons ? 'Sons ligados' : 'Sons desligados', estado.config.vibracao ? 'vibração ligada' : 'vibração desligada'].join(', '))}
        ${linhaMais('dados', 'database', 'Dados e backup', '')}
        ${linhaMais('sobre', 'info', 'Sobre o app', 'Versão 1.0.0')}
      </ul></section>
      ${nativo() ? '' : `<section class="secao"><h2 class="titulo-grupo">Demonstração do protótipo</h2><ul class="lista">
        <li><button class="ajuste" role="switch" aria-checked="${estado.demo.offline}" data-acao="demo-offline">${ic('wifi-off')}<span class="ajuste__corpo">Simular sem internet<small>Como o app se comporta offline</small></span><span class="chave" aria-hidden="true"></span></button></li>
        <li><button class="ajuste" data-acao="demo-fechamento">${ic('calendar-days')}<span class="ajuste__corpo">Mostrar o fechamento da semana</span></button></li>
        <li><button class="ajuste" data-acao="demo-celebrar">${ic('check')}<span class="ajuste__corpo">Ver a celebração de fim do dia</span></button></li>
        <li><button class="ajuste" data-acao="demo-entrada">${ic('log-out')}<span class="ajuste__corpo">Ver a tela de entrada</span></button></li>
        <li><button class="ajuste" data-acao="demo-restaurar">${ic('history')}<span class="ajuste__corpo">Restaurar dados de exemplo</span></button></li>
      </ul></section>`}
    </main>`;
  }

  function telaPerfil() {
    const m = eu();
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Perfil', { voltar: true })}
      <section class="secao secao--junta">
        <div class="perfil-foto">
          ${avatar(m, 'avatar--foto-g')}
          <div class="perfil-foto__acoes">
            <label class="botao botao--secundario botao--pequeno">${ic('camera', 'icone--p')}${m.foto ? 'Trocar foto' : 'Adicionar foto'}<input type="file" accept="image/*" class="so-leitor" data-campo="minha-foto"></label>
            ${m.foto ? '<button class="botao botao--texto botao--pequeno" data-acao="remover-minha-foto">Remover foto</button>' : '<p class="legenda" style="margin:0">Sem foto, aparece a inicial na sua cor.</p>'}
          </div>
        </div>
        <div class="campo"><label for="meu-nome">Nome</label><input id="meu-nome" class="entrada" value="${esc(m.nome)}" data-campo="meu-nome" autocomplete="given-name" maxlength="20"></div>
        <div class="campo"><span class="campo__rotulo" id="rot-cor">Cor</span>
          <div class="opcoes" role="group" aria-labelledby="rot-cor">${CORES.map((c) => `<button class="opcao opcao--pessoa" data-acao="minha-cor" data-valor="${c}" aria-pressed="${m.cor === c}"><span class="avatar avatar--p" data-cor="${c}" aria-hidden="true">${esc(m.nome.charAt(0))}</span>${NOMES_CORES[c]}</button>`).join('')}</div></div>
        <div class="campo"><span class="campo__rotulo" id="rot-icone">Ícone pessoal</span>
          <div class="icones-escolha" role="group" aria-labelledby="rot-icone">${ICONES_PESSOA.map((i) => `<button class="icone-opcao" data-acao="meu-icone" data-valor="${i}" aria-pressed="${m.icone === i}" aria-label="${i}">${ic(i)}</button>`).join('')}</div>
          <p class="legenda" style="margin:0">Aparece nas suas conquistas e no cartão do perfil.</p></div>
      </section>
      <section class="secao"><ul class="lista"><li><button class="ajuste ajuste--perigo" data-acao="sair-casa">${ic('log-out')}<span class="ajuste__corpo">Sair da casa</span></button></li></ul></section>
    </main>`;
  }

  function telaMembros() {
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Membros', { voltar: true, sub: souAdmin() ? 'Você administra esta casa' : 'Só quem administra pode adicionar ou remover pessoas' })}
      <section class="secao secao--junta"><ul class="lista">${estado.membros.map((m) => `<li class="item">${avatar(m, 'avatar--g')}<div class="item__corpo"><span class="item__nome">${esc(m.nome)}${m.id === estado.eu ? ' (você)' : ''}</span><span class="item__meta">${m.admin ? '<span class="etiqueta etiqueta--acento">Administra</span>' : '<span>Membro</span>'}<span>Nível ${D.nivelDe(D.pontosDe(estado, m.id)).indice}</span></span></div>
        ${souAdmin() && m.id !== estado.eu ? `<button class="botao-icone" data-acao="opcoes-membro" data-membro="${m.id}" aria-label="Opções de ${esc(m.nome)}">${ic('ellipsis')}</button>` : ''}</li>`).join('')}</ul>
        ${souAdmin() && estado.membros.length < 4 ? `<button class="botao botao--secundario botao--largo" data-acao="novo-membro" style="margin-top:var(--esp-4)">${ic('plus', 'icone--p')}Adicionar pessoa</button>` : ''}
        ${estado.membros.length >= 4 ? '<p class="legenda">Até 4 pessoas por casa.</p>' : ''}
      </section>
      <section class="secao"><h2 class="titulo-grupo">Código da casa</h2>
        <p class="codigo-casa">${esc(estado.casa.codigo)}</p>
        <p class="legenda" style="margin:var(--esp-2) 0 var(--esp-4)">Quem tiver este código consegue entrar na casa. Envie apenas para a família.</p>
        <div class="linha-botoes"><button class="botao botao--tinta botao--pequeno" data-acao="compartilhar-codigo">${ic('share-2', 'icone--p')}Enviar código</button>${souAdmin() ? `<button class="botao botao--secundario botao--pequeno" data-acao="novo-codigo">Gerar novo código</button>` : ''}</div>
      </section>
    </main>`;
  }

  function telaRodizio() {
    const c = estado.config;
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Rodízio', { voltar: true })}
      <section class="secao secao--junta">
        <div class="campo"><span class="campo__rotulo" id="rot-virada">A semana começa</span><div class="opcoes" role="group" aria-labelledby="rot-virada">
          <button class="opcao" data-acao="cfg-virada" data-valor="1" aria-pressed="${c.virada !== 7}">Na segunda-feira</button><button class="opcao" data-acao="cfg-virada" data-valor="7" aria-pressed="${c.virada === 7}">No domingo</button></div></div>
        <div class="campo"><span class="campo__rotulo" id="rot-freq-r">Troca dos responsáveis</span><div class="opcoes" role="group" aria-labelledby="rot-freq-r">
          <button class="opcao" data-acao="cfg-quinzenal" data-valor="0" aria-pressed="${!c.quinzenal}">Toda semana</button><button class="opcao" data-acao="cfg-quinzenal" data-valor="1" aria-pressed="${c.quinzenal}">A cada duas semanas</button></div></div>
        <div class="explica"><p><strong>Como a divisão é feita</strong></p><p class="texto-2">Cada tarefa vale pontos de esforço (leve 1, médio 2, pesado 3, multiplicado pelas vezes na semana). O app entrega as tarefas mais pesadas primeiro, sempre para quem está com menos carga, e gira a ordem das pessoas a cada troca. Tarefas fixas ficam sempre com a mesma pessoa, e quem estiver ausente tem as tarefas passadas para o próximo da ordem.</p></div>
        <button class="botao botao--secundario botao--largo" data-acao="ver-rodizio">Ver a divisão desta semana</button>
      </section>
    </main>`;
  }

  function telaDesafio() {
    const ini = D.segundaDe(D.hoje()); const ds = D.desafio(estado, ini);
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Desafio da semana', { voltar: true, sub: esc(D.fmt.intervalo(ini)) })}
      <section class="secao secao--junta">
        <p class="desafio__grande numeros">${ds.pct}%<small> de ${ds.meta}%</small></p>
        <span class="desafio__barra" aria-hidden="true"><i style="width:${Math.min(100, ds.pct)}%"></i><b style="left:${ds.meta}%"></b></span>
        <p class="texto-2">${ds.feitas} de ${ds.prev} tarefas da casa concluídas nesta semana. ${ds.batido ? 'Meta batida.' : 'A meta vale para a família toda.'}</p>
        <p class="desafio__premio desafio__premio--grande">${esc(estado.desafio.recompensa)}</p>
      </section>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Pontos da semana</h2></div>
        <ol class="ranking">${ds.placar.map((p, i) => `<li><span class="ranking__pos numeros">${i + 1}</span>${avatar(p.membro)}<span class="ranking__nome">${esc(p.membro.nome)}</span><span class="numeros">${p.pontos} pts</span></li>`).join('')}</ol></section>
      <section class="secao"><h2 class="titulo-grupo">Ajustes do desafio</h2>
        <div class="campo"><span class="campo__rotulo" id="rot-meta">Meta da casa</span><div class="opcoes" role="group" aria-labelledby="rot-meta">${[70, 80, 90, 100].map((v) => `<button class="opcao" data-acao="cfg-meta" data-valor="${v}" aria-pressed="${estado.desafio.meta === v}">${v}%</button>`).join('')}</div></div>
        <div class="campo"><label for="recompensa">Recompensa combinada</label><input id="recompensa" class="entrada" data-campo="recompensa" value="${esc(estado.desafio.recompensa)}" maxlength="80"></div>
      </section>
    </main>`;
  }

  function telaAusencias() {
    const h = D.iso(D.hoje());
    const lista = estado.ausencias.filter((a) => a.ate >= h).sort((a, b) => a.de.localeCompare(b.de));
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Ausências e férias', { voltar: true })}
      <section class="secao secao--junta">
        <p class="texto-2" style="margin:0 0 var(--esp-4)">Nos dias de ausência, as tarefas da pessoa passam para o próximo da ordem do rodízio.</p>
        ${lista.length ? `<ul class="lista">${lista.map((a) => { const m = membro(a.membro); const atual = a.de <= h; return `<li class="item">${avatar(m)}<div class="item__corpo"><span class="item__nome">${esc(m?.nome)}${a.motivo ? `, ${esc(a.motivo.toLowerCase())}` : ''}</span><span class="item__meta"><span>${esc(D.fmt.diaMes(D.deIso(a.de)))} a ${esc(D.fmt.diaMes(D.deIso(a.ate)))}</span>${atual ? '<span class="etiqueta etiqueta--acento">Agora</span>' : ''}</span></div><button class="botao botao--texto botao--pequeno" data-acao="remover-ausencia" data-id="${a.id}">Remover</button></li>`; }).join('')}</ul>`
          : '<div class="vazio" style="padding:0 0 var(--esp-4)"><p>Nenhuma ausência programada.</p></div>'}
        <button class="botao botao--tinta botao--largo" data-acao="nova-ausencia" style="margin-top:var(--esp-4)">${ic('plus', 'icone--p')}Programar ausência</button>
      </section>
    </main>`;
  }

  function telaProdutos() {
    const acabou = estado.produtos.filter((p) => p.acabou);
    const tem = estado.produtos.filter((p) => !p.acabou);
    const linha = (p) => `<li class="item">
      <div class="item__corpo"><span class="item__nome">${esc(p.nome)}</span>${p.acabou ? `<span class="item__meta"><span>Marcado por ${esc(membro(p.por)?.nome || 'alguém')}, ${esc(quandoTexto(p.quando, '').replace(/, $/, ''))}</span></span>` : ''}</div>
      ${p.acabou ? `<button class="botao botao--tinta botao--pequeno" data-acao="produto-comprado" data-id="${p.id}">Comprado</button>` : `<button class="botao botao--secundario botao--pequeno" data-acao="produto-acabou" data-id="${p.id}">Acabou</button>`}
      <button class="botao-icone" data-acao="produto-remover" data-id="${p.id}" aria-label="Remover ${esc(p.nome)} da lista">${ic('x', 'icone--p')}</button>
    </li>`;
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Produtos de limpeza', { voltar: true, sub: 'Lista compartilhada com a família' })}
      <section class="secao secao--junta">
        <form class="adicionar" data-form="produto"><label for="novo-produto" class="so-leitor">Novo produto</label><input id="novo-produto" class="entrada" data-campo="novo-produto" placeholder="Adicionar produto" maxlength="40" autocomplete="off"><button class="botao botao--tinta" type="submit" aria-label="Adicionar produto">${ic('plus', 'icone--p')}</button></form>
      </section>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Para comprar</h2><span class="legenda">${plural(acabou.length, 'item', 'itens')}</span></div>
        ${acabou.length ? `<ul class="lista">${acabou.map(linha).join('')}</ul>${acabou.length > 1 ? `<button class="botao botao--secundario botao--pequeno" data-acao="compartilhar-lista" style="margin-top:var(--esp-3)">${ic('share-2', 'icone--p')}Enviar lista</button>` : ''}` : '<p class="texto-2" style="margin:0">Nada acabou. Quando algo acabar, toque em "Acabou".</p>'}</section>
      <section class="secao"><div class="secao__topo"><h2 class="titulo-secao">Em casa</h2></div>${tem.length ? `<ul class="lista">${tem.map(linha).join('')}</ul>` : '<p class="texto-2" style="margin:0">Nenhum produto cadastrado.</p>'}</section>
    </main>`;
  }

  function telaLembretes() {
    const sw = (acao, ativo, titulo, sub) => `<li><button class="ajuste" role="switch" aria-checked="${ativo}" data-acao="${acao}">${ic('bell')}<span class="ajuste__corpo">${titulo}<small>${sub}</small></span><span class="chave" aria-hidden="true"></span></button></li>`;
    const hora = (id, campo, valor) => `<li class="ajuste">${ic('clock')}<label class="ajuste__corpo" for="${id}">Horário</label><input id="${id}" type="time" class="entrada entrada--hora" value="${valor}" data-campo="${campo}"></li>`;
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Lembretes', { voltar: true })}
      <section class="secao secao--junta"><ul class="lista">
        ${sw('lembrete', estado.lembrete.ativo, 'Lembrete da manhã', 'Suas tarefas do dia')}
        ${estado.lembrete.ativo ? hora('hora', 'hora', estado.lembrete.hora) : ''}
        ${sw('lembrete-noite', estado.lembreteNoite.ativo, 'Aviso de pendências', 'Só se houver tarefa sua por fazer; inclui pedidos de troca')}
        ${estado.lembreteNoite.ativo ? hora('hora-noite', 'hora-noite', estado.lembreteNoite.hora) : ''}
        ${sw('lembrete-desafio', estado.lembreteDesafio.ativo, 'Lembrete do desafio', 'Domingo às 18h, se a meta ainda não foi batida')}
      </ul>
      <p class="legenda" style="margin-top:var(--esp-4)">Os lembretes chegam mesmo com o app fechado, mas podem atrasar alguns minutos. Pedidos de troca e aplausos aparecem quando o app é aberto.</p></section>
    </main>`;
  }

  function telaAparencia() {
    const c = estado.config;
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Aparência', { voltar: true })}
      <section class="secao secao--junta">
        <div class="campo"><span class="campo__rotulo" id="rot-tema">Tema</span><div class="opcoes" role="group" aria-labelledby="rot-tema">${[['sistema', 'Do celular'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, n]) => `<button class="opcao" data-acao="cfg-tema" data-valor="${v}" aria-pressed="${c.tema === v}">${n}</button>`).join('')}</div></div>
        <div class="campo"><span class="campo__rotulo" id="rot-dest">Cor de destaque</span><div class="destaques" role="group" aria-labelledby="rot-dest">${Object.entries(DESTAQUES).map(([v, n]) => `<button class="destaque" data-acao="cfg-destaque" data-valor="${v}" data-amostra="${v}" aria-pressed="${c.destaque === v}"><span class="destaque__cor" aria-hidden="true"></span>${n}</button>`).join('')}</div>
        <p class="legenda" style="margin:0">Usada no progresso, no indicador das abas e nos detalhes.</p></div>
      </section>
    </main>`;
  }

  function telaSons() {
    const c = estado.config;
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Sons e vibração', { voltar: true })}
      <section class="secao secao--junta"><ul class="lista">
        <li><button class="ajuste" role="switch" aria-checked="${c.sons}" data-acao="cfg-sons">${ic('volume-2')}<span class="ajuste__corpo">Sons<small>Ao concluir tarefas e fechar o dia</small></span><span class="chave" aria-hidden="true"></span></button></li>
        <li><button class="ajuste" role="switch" aria-checked="${c.vibracao}" data-acao="cfg-vibracao">${ic('vibrate')}<span class="ajuste__corpo">Vibração<small>Um toque curto ao concluir</small></span><span class="chave" aria-hidden="true"></span></button></li>
      </ul><button class="botao botao--secundario botao--pequeno" data-acao="testar-som" style="margin-top:var(--esp-4)">${ic('volume-2', 'icone--p')}Ouvir o som</button></section>
    </main>`;
  }

  function telaDados() {
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Dados e backup', { voltar: true })}
      <section class="secao secao--junta">
        <p class="texto-2" style="margin:0 0 var(--esp-4)">Os dados da casa ficam guardados online e sincronizados entre os celulares. Este celular guarda uma cópia para abrir sem internet.</p>
        <ul class="lista">
          <li><button class="ajuste" data-acao="exportar">${ic('download')}<span class="ajuste__corpo">Exportar backup<small>Arquivo com tarefas, membros e histórico</small></span></button></li>
          <li><button class="ajuste ajuste--perigo" data-acao="apagar-historico">${ic('trash-2')}<span class="ajuste__corpo">Apagar o histórico<small>Remove conclusões, fotos e pontos; mantém tarefas e membros</small></span></button></li>
        </ul>
      </section>
    </main>`;
  }

  function telaSobre() {
    return `<main class="tela tela--sem-barra">
      ${cabecalho('Sobre o app', { voltar: true })}
      <section class="secao secao--junta sobre">
        ${marcaSvg('sobre__icone')}
        <h2 class="titulo-tela" style="font-size:var(--fs-titulo)">Keep it Clean!</h2>
        <p class="texto-2">Versão 1.0.0</p>
        <p>As tarefas da casa divididas entre a família, com rodízio equilibrado pelo esforço.</p>
        <p class="texto-2">Feito por Mateus Lopes para uso da família. Os dados ficam no banco online da casa e numa cópia neste celular; nada é compartilhado com terceiros.</p>
      </section>
    </main>`;
  }

  /* ---------- Entrada (primeiro uso) ---------- */
  function telaEntrada() {
    const e = ui.entrada;
    if (e.passo === 'inicio') {
      return `<main class="entrada-tela">
        <section class="entrada-tela__marca">
          ${marcaSvg('entrada-tela__simbolo')}
          <h1 class="marca">Keep it<br>Clean!</h1>
          <p class="entrada-tela__frase">As tarefas da casa divididas entre a família, com rodízio toda semana.</p>
        </section>
        <div class="entrada-tela__acoes">
          <button class="botao botao--tinta botao--largo" data-acao="entrada-passo" data-passo="criar">Criar uma casa</button>
          <button class="botao botao--contorno botao--largo" data-acao="entrada-passo" data-passo="entrar">Entrar com código</button>
        </div>
      </main>`;
    }
    if (e.passo === 'criar') {
      return `<main class="tela tela--sem-barra">
        ${cabecalho('Criar uma casa', { voltar: true })}
        <section class="secao secao--junta">
          <div class="campo"><label for="casa-nome">Nome da casa</label><input id="casa-nome" class="entrada" data-campo="casa-nome" value="${esc(e.casa)}" placeholder="Ex.: Casa dos Lopes" maxlength="30"></div>
          <div class="campo"><span class="campo__rotulo">Quem mora na casa</span>
            ${e.membros.map((n, i) => `<div class="membro-novo"><input class="entrada" data-campo="membro" data-i="${i}" value="${esc(n)}" placeholder="${i === 0 ? 'Seu nome' : 'Nome'}" aria-label="${i === 0 ? 'Seu nome' : `Nome da pessoa ${i + 1}`}" maxlength="20">${i > 0 ? `<button class="botao-icone" data-acao="remover-membro-novo" data-i="${i}" aria-label="Remover pessoa ${i + 1}">${ic('x')}</button>` : ''}</div>`).join('')}
            ${e.membros.length < 4 ? `<button class="botao botao--texto" data-acao="adicionar-membro-novo" style="justify-self:start">${ic('plus', 'icone--p')}Adicionar pessoa</button>` : '<p class="legenda" style="margin:0">Até 4 pessoas por casa.</p>'}
          </div>
          ${e.erro ? `<p class="campo__erro" role="alert" style="margin-bottom:var(--esp-4)">${esc(e.erro)}</p>` : ''}
          <button class="botao botao--tinta botao--largo" data-acao="criar-casa" ${e.ocupado ? 'disabled' : ''}>${e.ocupado ? 'Criando a casa...' : 'Criar casa'}</button>
        </section>
      </main>`;
    }
    if (e.passo === 'codigo') {
      return `<main class="tela tela--sem-barra">
        ${cabecalho('Casa criada')}
        <section class="secao secao--junta">
          <p class="texto-2" style="margin:0">Envie este código para a família. Cada pessoa digita o código no próprio celular e escolhe o nome.</p>
          <p class="codigo-grande" aria-label="Código ${esc(e.codigo.split('').join(' '))}">${esc(e.codigo)}</p>
          <div style="display:grid;gap:var(--esp-3)">
            <button class="botao botao--contorno botao--largo" data-acao="compartilhar-codigo">${ic('share-2')}Enviar código</button>
            <button class="botao botao--tinta botao--largo" data-acao="entrada-concluir">Começar</button>
          </div>
        </section>
      </main>`;
    }
    if (e.passo === 'entrar') {
      return `<main class="tela tela--sem-barra">
        ${cabecalho('Entrar com código', { voltar: true })}
        <section class="secao secao--junta">
          <div class="campo"><label for="codigo">Código da casa</label>
            <input id="codigo" class="entrada entrada--codigo" data-campo="codigo" value="${esc(e.codigo || '')}" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" ${e.erro ? 'aria-invalid="true" aria-describedby="erro-codigo"' : ''}>
            ${e.erro ? `<p class="campo__erro" id="erro-codigo" role="alert">${esc(e.erro)}</p>` : `<p class="legenda" style="margin:0">6 letras e números, recebidos de quem criou a casa.${nativo() ? '' : ' No protótipo, use KX7P2M.'}</p>`}
          </div>
          <button class="botao botao--tinta botao--largo" data-acao="buscar-casa" ${e.ocupado ? 'disabled' : ''}>${e.ocupado ? 'Procurando a casa...' : 'Continuar'}</button>
        </section>
      </main>`;
    }
    if (e.passo === 'nome') {
      const ex = e.remoto ? e.remoto.estado : D.exemplo();
      return `<main class="tela tela--sem-barra">
        ${cabecalho('Quem é você?', { voltar: true, sub: esc(ex.casa.nome) })}
        <section class="secao secao--junta"><ul class="lista">${ex.membros.map((m) => `<li><button class="ajuste" data-acao="escolher-nome" data-membro="${m.id}">${avatar(m, 'avatar--g')}<span class="ajuste__corpo"><strong>${esc(m.nome)}</strong></span>${ic('chevron-right', 'icone--p icone--suave')}</button></li>`).join('')}</ul></section>
      </main>`;
    }
    return '';
  }

  /* ---------- Folhas ---------- */
  function folha() {
    const f = ui.folha;
    if (!f) return '';
    let titulo = '', corpo = '';
    if (f.tipo === 'troca') {
      const t = tarefa(f.tarefa); const d = D.deIso(f.dia);
      titulo = 'Pedir troca';
      corpo = `<p style="margin:0 0 var(--esp-4)"><strong>${esc(t.nome)}</strong><br><span class="texto-2">${esc(D.fmt.diaLongo(d))}</span></p>
        <div class="campo"><span class="campo__rotulo" id="rot-para">Pedir para</span>
          <div class="opcoes" role="group" aria-labelledby="rot-para">${estado.membros.filter((m) => m.id !== estado.eu).map((m) => `<button class="opcao opcao--pessoa" data-acao="troca-para" data-membro="${m.id}" aria-pressed="${f.para === m.id}">${avatar(m, 'avatar--p')}${esc(m.nome)}</button>`).join('')}</div></div>
        <div class="campo"><label for="motivo">Motivo (opcional)</label><input id="motivo" class="entrada" data-campo="motivo" value="${esc(f.motivo || '')}" maxlength="80" placeholder="Ex.: Consulta médica no fim da tarde"></div>
        <p class="legenda" style="margin:0 0 var(--esp-4)">A tarefa só muda de responsável depois que a pessoa aceitar.</p>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--primario" data-acao="enviar-troca" ${f.para ? '' : 'disabled'}>Enviar pedido</button></div>`;
    }
    if (f.tipo === 'tarefa') {
      const novo = !f.id;
      titulo = novo ? (f.freq === 'avulsa' ? 'Tarefa avulsa' : 'Nova tarefa') : 'Editar tarefa';
      corpo = `<div class="campo"><label for="t-nome">Nome</label><input id="t-nome" class="entrada" data-campo="t-nome" value="${esc(f.nome)}" placeholder="Ex.: Limpar o fogão" maxlength="40"></div>
        <div class="campo"><label for="t-local">Cômodo</label><input id="t-local" class="entrada" data-campo="t-local" value="${esc(f.local)}" placeholder="Ex.: Cozinha" maxlength="24" list="lista-comodos"><datalist id="lista-comodos">${[...new Set(estado.tarefas.map((t) => t.local))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div class="campo"><span class="campo__rotulo" id="rot-freq">Frequência</span>
          <div class="opcoes" role="group" aria-labelledby="rot-freq">${[['diaria', 'Todos os dias'], ['dias', 'Dias da semana'], ['mensal', 'Uma vez por mês'], ['avulsa', 'Só uma vez']].map(([v, n]) => `<button class="opcao" data-acao="t-freq" data-valor="${v}" aria-pressed="${f.freq === v}">${n}</button>`).join('')}</div></div>
        ${f.freq === 'dias' ? `<div class="campo"><span class="campo__rotulo" id="rot-dias">Dias</span><div class="opcoes" role="group" aria-labelledby="rot-dias">${D.LETRAS_DIAS.map((l, i) => `<button class="opcao opcao--dia" data-acao="t-dia" data-valor="${i + 1}" aria-pressed="${f.dias.includes(i + 1)}" aria-label="${D.NOMES_DIAS[i]}">${l}</button>`).join('')}</div></div>` : ''}
        ${f.freq === 'mensal' ? `<div class="campo"><label for="t-diames">Dia do mês</label><input id="t-diames" class="entrada entrada--hora" type="number" min="1" max="28" inputmode="numeric" data-campo="t-diames" value="${f.diaMes}"><p class="legenda" style="margin:0">De 1 a 28, para existir em todos os meses.</p></div>` : ''}
        ${f.freq === 'avulsa' ? `<div class="campo"><label for="t-data">Data</label><input id="t-data" class="entrada entrada--hora" type="date" data-campo="t-data" value="${f.data}" min="${D.iso(D.hoje())}"></div>` : ''}
        <div class="campo"><span class="campo__rotulo" id="rot-peso">Esforço</span>
          <div class="opcoes" role="group" aria-labelledby="rot-peso">${[1, 2, 3].map((v) => `<button class="opcao" data-acao="t-peso" data-valor="${v}" aria-pressed="${f.peso === v}">${NOMES_PESO[v]}, ${v * 10} pts</button>`).join('')}</div></div>
        <div class="campo"><span class="campo__rotulo" id="rot-fixa">Quem faz</span>
          <div class="opcoes" role="group" aria-labelledby="rot-fixa"><button class="opcao" data-acao="t-fixa" data-valor="" aria-pressed="${!f.fixa}">Entra no rodízio</button>${estado.membros.map((m) => `<button class="opcao opcao--pessoa" data-acao="t-fixa" data-valor="${m.id}" aria-pressed="${f.fixa === m.id}">${avatar(m, 'avatar--p')}Sempre ${esc(m.nome)}</button>`).join('')}</div></div>
        <div class="campo"><span class="campo__rotulo">Etapas (opcional)</span>
          ${f.subtarefas.map((s, i) => `<div class="membro-novo"><input class="entrada" data-campo="t-sub" data-i="${i}" value="${esc(s.nome)}" aria-label="Etapa ${i + 1}" maxlength="40"><button class="botao-icone" data-acao="t-sub-remover" data-i="${i}" aria-label="Remover etapa ${i + 1}">${ic('x')}</button></div>`).join('')}
          ${f.subtarefas.length < 8 ? `<button class="botao botao--texto" data-acao="t-sub-adicionar" style="justify-self:start">${ic('plus', 'icone--p')}Adicionar etapa</button>` : ''}</div>
        ${f.erro ? `<p class="campo__erro" role="alert" style="margin-bottom:var(--esp-4)">${esc(f.erro)}</p>` : ''}
        <div class="folha__rodape">${novo ? `<button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button>` : `<button class="botao botao--perigo" data-acao="excluir-tarefa">${ic('trash-2', 'icone--p')}Excluir</button>`}<button class="botao botao--primario" data-acao="salvar-tarefa">${novo ? 'Criar tarefa' : 'Salvar'}</button></div>`;
    }
    if (f.tipo === 'excluir') {
      const t = tarefa(f.id);
      titulo = 'Excluir tarefa?';
      corpo = `<p style="margin:0 0 var(--esp-5)">"${esc(t.nome)}" sai do rodízio de todos. As conclusões antigas continuam no histórico.</p>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--destrutivo" data-acao="confirmar-excluir">Excluir tarefa</button></div>`;
    }
    if (f.tipo === 'sair') {
      titulo = 'Sair da casa?';
      corpo = `<p style="margin:0 0 var(--esp-5)">Você deixa de receber tarefas e o rodízio passa a dividir entre as outras pessoas. Para voltar, use o código da casa.</p>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--destrutivo" data-acao="confirmar-sair">Sair da casa</button></div>`;
    }
    if (f.tipo === 'comodo') {
      const lista = D.tarefasDaCasa(estado, D.hoje()).filter((x) => x.tarefa.local === f.nome);
      const outras = estado.tarefas.filter((t) => t.local === f.nome && !lista.some((x) => x.tarefa.id === t.id));
      titulo = f.nome;
      corpo = `${lista.length ? `<h3 class="titulo-grupo">Hoje</h3><ul class="lista">${lista.map((x) => { const m = membro(x.quem); return `<li class="item ${x.feita ? 'item--feito' : ''}"><button class="item__corpo item__abrir" data-acao="abrir-de-folha" data-tela="tarefa" data-tarefa="${x.tarefa.id}" data-dia="${D.iso(D.hoje())}"><span class="item__nome">${esc(x.tarefa.nome)}</span><span class="item__meta"><span>${x.feita ? `Concluída às ${esc(x.feita.hora)}` : 'Pendente'}</span></span></button>${avatar(m, 'avatar--p')}</li>`; }).join('')}</ul>` : '<p class="texto-2" style="margin:0 0 var(--esp-3)">Nada para hoje neste cômodo.</p>'}
        ${outras.length ? `<h3 class="titulo-grupo">Outros dias</h3><ul class="lista">${outras.map((t) => `<li class="item"><div class="item__corpo"><span class="item__nome">${esc(t.nome)}</span><span class="item__meta"><span>${esc(freqTexto(t))}</span></span></div></li>`).join('')}</ul>` : ''}`;
    }
    if (f.tipo === 'ausencia') {
      titulo = 'Programar ausência';
      corpo = `<div class="campo"><span class="campo__rotulo" id="rot-quem">Quem vai estar fora</span><div class="opcoes" role="group" aria-labelledby="rot-quem">${estado.membros.map((m) => `<button class="opcao opcao--pessoa" data-acao="aus-membro" data-membro="${m.id}" aria-pressed="${f.membro === m.id}">${avatar(m, 'avatar--p')}${esc(m.nome)}</button>`).join('')}</div></div>
        <div class="campo-duplo"><div class="campo"><label for="aus-de">De</label><input id="aus-de" type="date" class="entrada" data-campo="aus-de" value="${f.de}" min="${D.iso(D.hoje())}"></div><div class="campo"><label for="aus-ate">Até</label><input id="aus-ate" type="date" class="entrada" data-campo="aus-ate" value="${f.ate}" min="${f.de}"></div></div>
        <div class="campo"><label for="aus-motivo">Motivo (opcional)</label><input id="aus-motivo" class="entrada" data-campo="aus-motivo" value="${esc(f.motivo)}" placeholder="Ex.: Viagem" maxlength="40"></div>
        ${f.erro ? `<p class="campo__erro" role="alert" style="margin-bottom:var(--esp-4)">${esc(f.erro)}</p>` : ''}
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--primario" data-acao="salvar-ausencia">Programar</button></div>`;
    }
    if (f.tipo === 'membro-novo') {
      titulo = 'Adicionar pessoa';
      corpo = `<div class="campo"><label for="nm-nome">Nome</label><input id="nm-nome" class="entrada" data-campo="nm-nome" value="${esc(f.nome)}" maxlength="20"></div>
        ${f.erro ? `<p class="campo__erro" role="alert" style="margin-bottom:var(--esp-4)">${esc(f.erro)}</p>` : ''}
        <p class="legenda" style="margin:0 0 var(--esp-4)">A pessoa entra no rodízio a partir da próxima divisão. Envie o código da casa para ela entrar pelo celular.</p>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--primario" data-acao="salvar-membro">Adicionar</button></div>`;
    }
    if (f.tipo === 'opcoes-membro') {
      const m = membro(f.membro);
      titulo = m.nome;
      corpo = `<ul class="lista"><li><button class="ajuste" data-acao="alternar-admin" data-membro="${m.id}">${ic('shield')}<span class="ajuste__corpo">${m.admin ? 'Deixar de administrar' : 'Tornar administrador'}<small>Quem administra pode mudar membros e o código</small></span></button></li>
        <li><button class="ajuste ajuste--perigo" data-acao="remover-pessoa" data-membro="${m.id}">${ic('user-minus')}<span class="ajuste__corpo">Remover da casa<small>As tarefas passam a ser divididas entre os demais</small></span></button></li></ul>`;
    }
    if (f.tipo === 'novo-codigo') {
      titulo = 'Gerar novo código?';
      corpo = `<p style="margin:0 0 var(--esp-5)">O código atual deixa de funcionar. Quem já está na casa continua; novas pessoas vão precisar do código novo.</p>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--primario" data-acao="confirmar-codigo">Gerar código</button></div>`;
    }
    if (f.tipo === 'apagar') {
      titulo = 'Apagar o histórico?';
      corpo = `<p style="margin:0 0 var(--esp-5)">Remove todas as conclusões, fotos, aplausos e pontos da casa, para todos. Tarefas, membros e ajustes continuam. Não dá para desfazer.</p>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Cancelar</button><button class="botao botao--destrutivo" data-acao="confirmar-apagar">Apagar histórico</button></div>`;
    }
    if (f.tipo === 'backup') {
      titulo = 'Backup';
      corpo = `<p class="texto-2" style="margin:0 0 var(--esp-3)">Copie o texto abaixo e guarde num lugar seguro.</p><textarea class="entrada backup" readonly rows="6" aria-label="Conteúdo do backup">${esc(f.texto)}</textarea>
        <div class="folha__rodape"><button class="botao botao--texto" data-acao="fechar-folha">Fechar</button><button class="botao botao--primario" data-acao="copiar-backup">Copiar</button></div>`;
    }
    return `<div class="fundo-folha" data-acao="fechar-folha"></div>
      <div class="folha" role="dialog" aria-modal="true" aria-labelledby="folha-titulo">
        <div class="folha__pegar"><div class="folha__alca" aria-hidden="true"></div>
        <div class="folha__topo"><h2 class="titulo-secao" id="folha-titulo">${esc(titulo)}</h2><button class="botao-icone" data-acao="fechar-folha" aria-label="Fechar">${ic('x')}</button></div></div>
        ${corpo}
      </div>`;
  }

  function celebracao() {
    const c = ui.celebrar;
    if (!c) return '';
    const r = 54, C = 2 * Math.PI * r;
    return `<div class="celebra" role="dialog" aria-modal="true" aria-labelledby="celebra-titulo">
      <div class="celebra__cartao">
        <svg class="celebra__anel" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="${r}" class="celebra__trilho"/><circle cx="70" cy="70" r="${r}" class="celebra__traco" style="stroke-dasharray:${C};stroke-dashoffset:${C}"/><path d="M50 72l14 14 28-30" class="celebra__check"/></svg>
        <h2 class="titulo-tela" id="celebra-titulo">Tudo feito por hoje.</h2>
        <p class="texto-2">${plural(c.total, 'tarefa concluída', 'tarefas concluídas')}, ${c.pontos} pontos${c.seq >= 2 ? `. ${c.seq} dias seguidos com tudo feito` : ''}.</p>
        <button class="botao botao--tinta botao--largo" data-acao="fechar-celebra">Continuar</button>
      </div>
    </div>`;
  }

  function barra() {
    const pend = estado.trocas.filter((x) => x.para === estado.eu && x.status === 'pendente').length;
    const item = (id, rotulo, icone, extra = '') => `<button data-acao="aba" data-aba="${id}" ${ui.aba === id ? 'aria-current="page"' : ''}>${ic(icone)}${rotulo}${extra}</button>`;
    return `<nav class="barra" aria-label="Navegação principal">
      ${item('inicio', 'Início', 'house', pend ? `<span class="contador"><span class="so-leitor">, </span>${pend}<span class="so-leitor"> ${pend === 1 ? 'pedido de troca' : 'pedidos de troca'}</span></span>` : '')}
      ${item('familia', 'Família', 'users')}
      ${item('tarefas', 'Tarefas', 'list-checks')}
      ${item('mais', 'Mais', 'menu')}
    </nav>`;
  }

  /* ---------- Render ---------- */
  const TELAS = {
    tarefa: (t) => telaTarefa(t.tarefa, t.dia), membro: (t) => telaMembro(t.membro), historico: telaHistorico, conquistas: telaConquistas,
    estatisticas: telaEstatisticas, perfil: telaPerfil, membros: telaMembros, rodizio: telaRodizio, desafio: telaDesafio, ausencias: telaAusencias,
    produtos: telaProdutos, lembretes: telaLembretes, aparencia: telaAparencia, sons: telaSons, dados: telaDados, sobre: telaSobre
  };
  const ABAS = { inicio: telaInicio, familia: telaFamilia, tarefas: telaTarefas, mais: telaMais };

  function render() {
    if (!estado) return;
    let html; let comBarra = false;
    const topo = ui.pilha[ui.pilha.length - 1];
    if (ui.entrada) html = telaEntrada();
    else if (topo) html = (TELAS[topo.tela] || telaInicio)(topo);
    else { comBarra = true; html = ABAS[ui.aba]() + barra(); }
    if (ui.toast) html += `<div class="toast ${comBarra ? '' : 'toast--sem-barra'}" role="status"><span>${esc(ui.toast.texto)}</span>${ui.toast.desfazer ? '<button data-acao="desfazer">Desfazer</button>' : ''}</div>`;
    html += folha() + celebracao();
    const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.campo : null;
    raiz.innerHTML = html;
    ui.carimbo = null;
    if (foco) { const el = raiz.querySelector(`[data-campo="${foco}"]`); if (el) { el.focus(); const v = el.value; if (el.setSelectionRange && /text|search/.test(el.type)) el.setSelectionRange(v.length, v.length); } }
    girarNumero(); prepararArraste(); ligarCronometro();
    const ce = raiz.querySelector('.celebra button'); if (ce) ce.focus();
  }

  // Renders automáticos (aviso que some, sincronia) esperam o usuário terminar de digitar:
  // recriar o campo no meio da digitação faz o teclado do Android perder o texto e o apagar não funciona.
  let renderPendente = false;
  const digitando = () => { const a = document.activeElement; return !!(a && raiz.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && !['file', 'checkbox'].includes(a.type)); };
  function renderSeLivre() { if (digitando()) { renderPendente = true; return; } render(); }
  raiz.addEventListener('focusout', () => setTimeout(() => { if (renderPendente && !digitando()) { renderPendente = false; render(); } }, 0));

  function irPara(fn) {
    const trocar = () => { ui.toast = null; fn(); render(); window.scrollTo(0, 0); };
    if (podeTransicao()) {
      // Toques rápidos podem pular a animação; a troca de tela acontece do mesmo jeito.
      try { const vt = document.startViewTransition(trocar); vt.ready.catch(() => {}); vt.finished.catch(() => {}); vt.updateCallbackDone.catch(() => {}); }
      catch (e) { trocar(); }
    } else trocar();
  }
  function abrirFolha(f) { ui.folha = f; render(); const el = raiz.querySelector('.folha input:not([type=date]), .folha .opcao, .folha .botao--primario'); if (el) el.focus(); }

  function girarNumero() {
    const rolo = raiz.querySelector('.rolo');
    if (!rolo) { ui.numeroAnterior = null; return; }
    const alvo = Number(rolo.dataset.valor);
    const de = ui.numeroAnterior == null ? alvo : ui.numeroAnterior;
    rolo.style.transition = 'none';
    rolo.style.transform = `translateY(${-de}em)`;
    if (de !== alvo && !Plataforma.reduzirMovimento()) { rolo.getBoundingClientRect(); rolo.style.transition = ''; }
    rolo.style.transform = `translateY(${-alvo}em)`;
    ui.numeroAnterior = alvo;
  }
  function prepararArraste() {
    const f = raiz.querySelector('.folha');
    if (!f) return;
    const zona = f.querySelector('.folha__pegar');
    let y0 = null, dy = 0;
    zona.addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) return; y0 = ev.clientY; dy = 0; f.style.transition = 'none'; zona.setPointerCapture(ev.pointerId); });
    zona.addEventListener('pointermove', (ev) => { if (y0 == null) return; dy = Math.max(0, ev.clientY - y0); f.style.transform = `translateY(${dy}px)`; });
    const soltar = () => { if (y0 == null) return; y0 = null; f.style.transition = ''; if (dy > 90) { f.style.transform = 'translateY(100%)'; setTimeout(() => { ui.folha = null; render(); }, 180); } else f.style.transform = ''; };
    zona.addEventListener('pointerup', soltar); zona.addEventListener('pointercancel', soltar);
  }
  let relogio = null;
  function ligarCronometro() {
    clearInterval(relogio);
    const el = raiz.querySelector('.cronometro__tempo');
    if (!el) return;
    const cr = estado.cronometros[el.dataset.chave];
    if (!cr || !cr.inicio) return;
    relogio = setInterval(() => { const s = Math.floor(cr.acumulado + (Date.now() - cr.inicio) / 1000); el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 500);
  }

  /* ---------- Eventos ---------- */
  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    const a = alvo.dataset.acao; const ds = alvo.dataset;
    const salvarERender = () => { persistir(); render(); };
    switch (a) {
      case 'aba': irPara(() => { ui.aba = ds.aba; }); break;
      case 'abrir': irPara(() => ui.pilha.push({ tela: ds.tela, membro: ds.membro, tarefa: ds.tarefa, dia: ds.dia })); break;
      case 'abrir-de-folha': ui.folha = null; irPara(() => ui.pilha.push({ tela: ds.tela, tarefa: ds.tarefa, dia: ds.dia })); break;
      case 'voltar': Plataforma.dispararVoltar(); break;
      case 'concluir': { const r = raiz.querySelector('.rolo'); const antes = r ? Number(r.dataset.valor) : null; alternarConclusao(ds.tarefa, ds.dia); ui.numeroAnterior = antes; render(); break; }
      case 'desfazer': if (ui.toast && ui.toast.desfazer) { const r = raiz.querySelector('.rolo'); ui.numeroAnterior = r ? Number(r.dataset.valor) : null; ui.toast.desfazer(); ui.toast = null; persistir(); agendarLembretes(); render(); } break;
      case 'fechar-celebra': ui.celebrar = null; render(); break;
      case 'sub': { const l = estado.subs[ds.chave] || []; estado.subs[ds.chave] = l.includes(ds.sub) ? l.filter((x) => x !== ds.sub) : [...l, ds.sub]; vibrar(); salvarERender(); break; }
      case 'cron-iniciar': { const cr = estado.cronometros[ds.chave] || { inicio: null, acumulado: 0 }; cr.inicio = Date.now(); estado.cronometros[ds.chave] = cr; salvarERender(); break; }
      case 'cron-pausar': { const cr = estado.cronometros[ds.chave]; if (cr && cr.inicio) { cr.acumulado += (Date.now() - cr.inicio) / 1000; cr.inicio = null; } salvarERender(); break; }
      case 'cron-zerar': delete estado.cronometros[ds.chave]; salvarERender(); break;
      case 'remover-foto': { const fo = estado.fotos[ds.chave]; if (fo) { delete fo[ds.lado]; if (!fo.antes && !fo.depois) delete estado.fotos[ds.chave]; } salvarERender(); break; }

      case 'aceitar-troca': case 'recusar-troca': {
        const tr = estado.trocas.find((x) => x.id === ds.id);
        tr.status = a === 'aceitar-troca' ? 'aceita' : 'recusada';
        avisar(a === 'aceitar-troca' ? `Troca aceita. ${tarefa(tr.tarefa).nome} passou para você.` : 'Pedido recusado.');
        persistir(); agendarLembretes(); render(); break;
      }
      case 'cancelar-troca': estado.trocas = estado.trocas.filter((x) => x.id !== ds.id); avisar('Pedido cancelado.'); salvarERender(); break;
      case 'abrir-troca': abrirFolha({ tipo: 'troca', tarefa: ds.tarefa, dia: ds.dia, para: null, motivo: '' }); break;
      case 'troca-para': ui.folha.para = ds.membro; render(); break;
      case 'enviar-troca': { const f = ui.folha; estado.trocas.push({ id: D.novoId('tr'), tarefa: f.tarefa, data: f.dia, de: estado.eu, para: f.para, status: 'pendente', motivo: f.motivo.trim() }); ui.folha = null; avisar(`Pedido enviado para ${membro(f.para).nome}.`); salvarERender(); break; }

      case 'aplaudir': { const c = estado.conclusoes[ds.chave]; if (!c) break; c.reacoes = c.reacoes || {}; if (c.reacoes[estado.eu]) delete c.reacoes[estado.eu]; else { c.reacoes[estado.eu] = true; vibrar(); } salvarERender(); break; }
      case 'ver-aplausos': estado.reacoesVistas = Object.keys(estado.conclusoes).filter((k) => estado.conclusoes[k].membro === estado.eu && estado.conclusoes[k].reacoes); salvarERender(); break;
      case 'abrir-comodo': abrirFolha({ tipo: 'comodo', nome: ds.comodo }); break;
      case 'fechar-fechamento': estado.fechamentoVisto = D.iso(D.segundaDe(D.hoje())); salvarERender(); break;
      case 'ver-rodizio': estado.fechamentoVisto = D.iso(D.segundaDe(D.hoje())); persistir(); irPara(() => { ui.pilha = []; ui.aba = 'tarefas'; ui.semanaTarefas = 0; }); break;

      case 'semana-tarefas': ui.semanaTarefas = Number(ds.valor); render(); break;
      case 'nova-tarefa': abrirFolha({ tipo: 'tarefa', id: null, nome: '', local: '', freq: 'diaria', dias: [], diaMes: 1, data: D.iso(D.somarDias(D.hoje(), 1)), peso: 2, fixa: '', subtarefas: [] }); break;
      case 'nova-avulsa': abrirFolha({ tipo: 'tarefa', id: null, nome: '', local: '', freq: 'avulsa', dias: [], diaMes: 1, data: D.iso(D.hoje()), peso: 2, fixa: '', subtarefas: [] }); break;
      case 'editar-tarefa': { const t = tarefa(ds.tarefa); abrirFolha({ tipo: 'tarefa', id: t.id, nome: t.nome, local: t.local, freq: t.freq, dias: [...(t.dias || [])], diaMes: t.diaMes || 1, data: t.data || D.iso(D.hoje()), peso: D.pesoDe(t), fixa: t.fixa || '', subtarefas: (t.subtarefas || []).map((s) => ({ ...s })) }); break; }
      case 't-peso': ui.folha.peso = Number(ds.valor); render(); break;
      case 't-fixa': ui.folha.fixa = ds.valor; render(); break;
      case 't-freq': ui.folha.freq = ds.valor; ui.folha.erro = null; render(); break;
      case 't-dia': { const v = Number(ds.valor); const d = ui.folha.dias; ui.folha.dias = d.includes(v) ? d.filter((x) => x !== v) : [...d, v].sort(); ui.folha.erro = null; render(); break; }
      case 't-sub-adicionar': ui.folha.subtarefas.push({ id: D.novoId('s'), nome: '' }); render(); raiz.querySelector(`[data-campo="t-sub"][data-i="${ui.folha.subtarefas.length - 1}"]`)?.focus(); break;
      case 't-sub-remover': ui.folha.subtarefas.splice(Number(ds.i), 1); render(); break;
      case 'salvar-tarefa': {
        const f = ui.folha;
        if (!f.nome.trim()) { f.erro = 'Informe o nome da tarefa.'; render(); raiz.querySelector('#t-nome')?.focus(); break; }
        if (f.freq === 'dias' && !f.dias.length) { f.erro = 'Escolha pelo menos um dia da semana.'; render(); break; }
        if (f.freq === 'avulsa' && !f.data) { f.erro = 'Escolha a data da tarefa.'; render(); break; }
        const dados = { nome: f.nome.trim(), local: f.local.trim() || 'Casa', freq: f.freq, peso: f.peso || 2, fixa: f.fixa || undefined,
          dias: f.freq === 'dias' ? f.dias : undefined, diaMes: f.freq === 'mensal' ? Math.max(1, Math.min(28, Number(f.diaMes) || 1)) : undefined, data: f.freq === 'avulsa' ? f.data : undefined,
          subtarefas: f.subtarefas.filter((s) => s.nome.trim()).map((s) => ({ id: s.id, nome: s.nome.trim() })) };
        if (f.id) { const t = tarefa(f.id); ['dias', 'diaMes', 'data', 'fixa'].forEach((c) => delete t[c]); Object.assign(t, dados); } else estado.tarefas.push(Object.assign({ id: D.novoId('t'), criado: Date.now() }, dados));
        Object.keys(dados).forEach((c) => dados[c] === undefined && delete dados[c]);
        ui.folha = null; avisar(f.id ? 'Tarefa salva.' : f.fixa ? 'Tarefa criada.' : 'Tarefa criada e incluída no rodízio.'); persistir(); agendarLembretes(); render(); break;
      }
      case 'excluir-tarefa': ui.folha = { tipo: 'excluir', id: ui.folha.id }; render(); break;
      case 'confirmar-excluir': { const id = ui.folha.id; estado.tarefas = estado.tarefas.filter((t) => t.id !== id); ui.folha = null; ui.pilha = ui.pilha.filter((p) => p.tarefa !== id); avisar('Tarefa excluída.'); persistir(); agendarLembretes(); render(); break; }

      case 'hist': ui.histAberta = ui.histAberta === ds.semana ? null : ds.semana; render(); break;
      case 'mes': ui.mesStats = Math.min(0, ui.mesStats + Number(ds.valor)); render(); break;

      case 'minha-cor': eu().cor = ds.valor; salvarERender(); break;
      case 'remover-minha-foto': delete eu().foto; avisar('Foto removida.'); salvarERender(); break;
      case 'meu-icone': eu().icone = ds.valor; salvarERender(); break;
      case 'sair-casa': abrirFolha({ tipo: 'sair' }); break;
      case 'confirmar-sair': {
        ui.folha = null; ui.pilha = [];
        if (nativo() && Sincronia.ativo()) {
          estado.membros = estado.membros.filter((m) => m.id !== estado.eu);
          estado.tarefas.forEach((t) => { if (t.fixa === estado.eu) delete t.fixa; });
          await D.salvar(estado); await Sincronia.enviar(); await Sincronia.sair();
          estado = D.vazio(); await D.salvar(estado); Sincronia.trocarEstado(estado);
        }
        ui.entrada = { passo: 'inicio' }; render(); break;
      }
      case 'novo-membro': abrirFolha({ tipo: 'membro-novo', nome: '' }); break;
      case 'salvar-membro': {
        const nome = ui.folha.nome.trim();
        if (!nome) { ui.folha.erro = 'Informe o nome.'; render(); break; }
        const usadas = estado.membros.map((m) => m.cor);
        estado.membros.push({ id: D.novoId('m'), criado: Date.now(), nome, cor: CORES.find((c) => !usadas.includes(c)) || 'azul', icone: ICONES_PESSOA[estado.membros.length % ICONES_PESSOA.length], admin: false });
        ui.folha = null; avisar(`${nome} entrou na casa.`); salvarERender(); break;
      }
      case 'opcoes-membro': abrirFolha({ tipo: 'opcoes-membro', membro: ds.membro }); break;
      case 'alternar-admin': { const m = membro(ds.membro); m.admin = !m.admin; ui.folha = null; avisar(m.admin ? `${m.nome} agora administra a casa.` : `${m.nome} deixou de administrar.`); salvarERender(); break; }
      case 'remover-pessoa': { const m = membro(ds.membro); estado.membros = estado.membros.filter((x) => x.id !== m.id); estado.tarefas.forEach((t) => { if (t.fixa === m.id) delete t.fixa; }); ui.folha = null; avisar(`${m.nome} saiu da casa.`); persistir(); agendarLembretes(); render(); break; }
      case 'novo-codigo': abrirFolha({ tipo: 'novo-codigo' }); break;
      case 'confirmar-codigo': {
        const novo = D.novoCodigo(); ui.folha = null;
        if (nativo() && Sincronia.ativo()) { try { estado.casa.codigo = await Sincronia.trocarCodigo(novo); } catch (er) { avisar('Não foi possível trocar o código sem internet. Tente de novo mais tarde.'); render(); break; } }
        else estado.casa.codigo = novo;
        avisar(`Novo código: ${estado.casa.codigo}.`); salvarERender(); break;
      }

      case 'cfg-virada': estado.config.virada = Number(ds.valor); D.configurar(estado.config); salvarERender(); agendarLembretes(); break;
      case 'cfg-quinzenal': estado.config.quinzenal = ds.valor === '1'; D.configurar(estado.config); salvarERender(); agendarLembretes(); break;
      case 'cfg-meta': estado.desafio.meta = Number(ds.valor); salvarERender(); break;
      case 'cfg-tema': estado.config.tema = ds.valor; aplicarAparencia(); salvarERender(); break;
      case 'cfg-destaque': estado.config.destaque = ds.valor; aplicarAparencia(); salvarERender(); break;
      case 'cfg-sons': estado.config.sons = !estado.config.sons; salvarERender(); break;
      case 'cfg-vibracao': estado.config.vibracao = !estado.config.vibracao; if (estado.config.vibracao) vibrar(); salvarERender(); break;
      case 'testar-som': { const antes = estado.config.sons; estado.config.sons = true; tocarSom('celebrar'); estado.config.sons = antes; break; }

      case 'lembrete': case 'lembrete-noite': case 'lembrete-desafio': {
        const obj = a === 'lembrete' ? estado.lembrete : a === 'lembrete-noite' ? estado.lembreteNoite : estado.lembreteDesafio;
        if (!obj.ativo) { const ok = await Plataforma.notificacoes.permitir(); if (!ok) { avisar('Notificações bloqueadas. Ative nas configurações do Android para receber lembretes.'); render(); break; } }
        obj.ativo = !obj.ativo; persistir(); agendarLembretes(); avisar(obj.ativo ? 'Lembrete ativado.' : 'Lembrete desativado.'); render(); break;
      }
      case 'nova-ausencia': abrirFolha({ tipo: 'ausencia', membro: estado.eu, de: D.iso(D.somarDias(D.hoje(), 1)), ate: D.iso(D.somarDias(D.hoje(), 3)), motivo: '' }); break;
      case 'aus-membro': ui.folha.membro = ds.membro; render(); break;
      case 'salvar-ausencia': {
        const f = ui.folha;
        if (!f.de || !f.ate || f.ate < f.de) { f.erro = 'A data final precisa ser igual ou depois da inicial.'; render(); break; }
        estado.ausencias.push({ id: D.novoId('a'), membro: f.membro, de: f.de, ate: f.ate, motivo: f.motivo.trim() });
        ui.folha = null; avisar(`Ausência de ${membro(f.membro).nome} programada. As tarefas desses dias foram redistribuídas.`); persistir(); agendarLembretes(); render(); break;
      }
      case 'remover-ausencia': estado.ausencias = estado.ausencias.filter((x) => x.id !== ds.id); avisar('Ausência removida.'); persistir(); agendarLembretes(); render(); break;

      case 'produto-acabou': { const p = estado.produtos.find((x) => x.id === ds.id); p.acabou = true; p.por = estado.eu; p.quando = D.iso(D.hoje()); avisar(`${p.nome} foi para a lista de compras.`); salvarERender(); break; }
      case 'produto-comprado': { const p = estado.produtos.find((x) => x.id === ds.id); p.acabou = false; delete p.por; delete p.quando; avisar(`${p.nome}: comprado.`); salvarERender(); break; }
      case 'produto-remover': estado.produtos = estado.produtos.filter((x) => x.id !== ds.id); salvarERender(); break;
      case 'compartilhar-lista': Plataforma.compartilhar({ titulo: 'Produtos de limpeza', texto: `Comprar: ${estado.produtos.filter((p) => p.acabou).map((p) => p.nome).join(', ')}.` }); break;

      case 'exportar': abrirFolha({ tipo: 'backup', texto: JSON.stringify(Object.assign({}, estado, { demo: undefined }), null, 0) }); break;
      case 'copiar-backup': try { await navigator.clipboard.writeText(ui.folha.texto); avisar('Backup copiado.'); } catch (e) { raiz.querySelector('.backup')?.select(); avisar('Selecione o texto e copie manualmente.'); } render(); break;
      case 'apagar-historico': abrirFolha({ tipo: 'apagar' }); break;
      case 'confirmar-apagar': estado.conclusoes = {}; estado.subs = {}; estado.fotos = {}; estado.cronometros = {}; estado.fila = []; ui.folha = null; avisar('Histórico apagado.'); persistir(); agendarLembretes(); render(); break;
      case 'compartilhar-codigo': { const codigo = ui.entrada ? ui.entrada.codigo : estado.casa.codigo; Plataforma.compartilhar({ titulo: 'Keep it Clean!', texto: `Entre na nossa casa no Keep it Clean! com o código ${codigo}.` }); break; }
      case 'fechar-folha': ui.folha = null; render(); break;

      case 'demo-offline': {
        estado.demo.offline = !estado.demo.offline;
        if (!estado.demo.offline && estado.fila.length) { estado.fila.forEach((k) => { if (estado.conclusoes[k]) delete estado.conclusoes[k].pendente; }); avisar(`Conexão de volta. ${plural(estado.fila.length, 'conclusão enviada', 'conclusões enviadas')}.`); estado.fila = []; }
        salvarERender(); break;
      }
      case 'demo-fechamento': estado.fechamentoVisto = null; persistir(); irPara(() => { ui.pilha = []; ui.aba = 'inicio'; }); break;
      case 'demo-celebrar': tocarSom('celebrar'); ui.celebrar = { pontos: 30, seq: Math.max(2, D.sequencia(estado, estado.eu)), total: 2 }; render(); break;
      case 'demo-entrada': irPara(() => { ui.pilha = []; ui.entrada = { passo: 'inicio' }; }); break;
      case 'demo-restaurar': estado = D.exemplo(); aplicarAparencia(); ui.pilha = []; ui.aba = 'inicio'; persistir(); irPara(() => {}); avisar('Dados de exemplo restaurados.'); render(); break;

      case 'entrada-passo': irPara(() => { ui.entrada = ds.passo === 'criar' ? { passo: 'criar', casa: '', membros: [''] } : { passo: 'entrar', codigo: '' }; }); break;
      case 'adicionar-membro-novo': ui.entrada.membros.push(''); render(); raiz.querySelector(`[data-campo="membro"][data-i="${ui.entrada.membros.length - 1}"]`)?.focus(); break;
      case 'remover-membro-novo': ui.entrada.membros.splice(Number(ds.i), 1); render(); break;
      case 'criar-casa': {
        const e = ui.entrada; const nomes = e.membros.map((n) => n.trim()).filter(Boolean);
        if (!e.casa.trim()) { e.erro = 'Informe o nome da casa.'; render(); break; }
        if (nomes.length < 2) { e.erro = 'Adicione pelo menos duas pessoas para o rodízio funcionar.'; render(); break; }
        e.erro = null; e.nomes = nomes; e.codigo = D.novoCodigo();
        if (nativo()) {
          e.ocupado = true; render();
          try { e.remota = await Sincronia.criarCasa(e.casa.trim(), e.codigo); e.codigo = e.remota.codigo; }
          catch (er) { e.ocupado = false; e.erro = 'Não foi possível criar a casa agora. Verifique a internet e tente de novo.'; render(); break; }
          e.ocupado = false;
        }
        e.passo = 'codigo'; irPara(() => {}); break;
      }
      case 'entrada-concluir': {
        const e = ui.entrada; const novo = D.vazio();
        novo.casa = e.remota ? { id: e.remota.id, segredo: e.remota.segredo, codigo: e.remota.codigo, nome: e.casa.trim() } : { nome: e.casa.trim(), codigo: e.codigo };
        const base = Date.now();
        novo.membros = e.nomes.map((n, i) => ({ id: `m${i + 1}`, nome: n, cor: CORES[i], icone: ICONES_PESSOA[i], admin: i === 0, criado: base + i }));
        novo.eu = 'm1'; estado = novo; D.configurar(estado.config); aplicarAparencia(); ui.entrada = null; ui.aba = 'tarefas';
        if (window.Sincronia) { await Sincronia.adotarMeta(null); Sincronia.trocarEstado(estado); }
        persistir(); iniciarSincronia(); irPara(() => {}); break;
      }
      case 'buscar-casa': {
        const e = ui.entrada; const c = (e.codigo || '').trim().toUpperCase();
        if (c.length !== 6) { e.erro = 'O código tem 6 caracteres.'; render(); break; }
        if (nativo()) {
          e.ocupado = true; e.erro = null; render();
          try { e.remoto = await Sincronia.entrarCasa(c); }
          catch (er) { e.ocupado = false; e.erro = 'Sem conexão com o servidor. Verifique a internet e tente de novo.'; render(); break; }
          e.ocupado = false;
          if (!e.remoto) { e.erro = 'Nenhuma casa encontrada com este código. Confira com quem criou a casa.'; render(); break; }
        } else if (c !== 'KX7P2M') { e.erro = 'Nenhuma casa encontrada com este código. Confira com quem criou a casa.'; render(); break; }
        e.erro = null; e.passo = 'nome'; irPara(() => {}); break;
      }
      case 'escolher-nome': {
        const r = ui.entrada.remoto;
        estado = r ? r.estado : D.exemplo(); estado.eu = ds.membro; D.configurar(estado.config); aplicarAparencia(); ui.entrada = null; ui.aba = 'inicio';
        if (r && window.Sincronia) { await Sincronia.adotarMeta(r.meta); Sincronia.trocarEstado(estado); }
        persistir(); iniciarSincronia(); agendarLembretes(); irPara(() => {}); break;
      }
    }
  });

  raiz.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (ev.target.dataset.form === 'produto') {
      const el = ev.target.querySelector('input'); const nome = el.value.trim();
      if (!nome) return;
      estado.produtos.unshift({ id: D.novoId('p'), nome, acabou: true, por: estado.eu, quando: D.iso(D.hoje()) });
      avisar(`${nome} foi para a lista de compras.`); el.value = ''; persistir(); render(); raiz.querySelector('#novo-produto')?.focus();
    }
  });

  raiz.addEventListener('input', (ev) => {
    const el = ev.target; const c = el.dataset.campo;
    if (!c) return;
    const v = el.value;
    if (c === 'meu-nome') { if (v.trim()) { eu().nome = v.trim(); persistir(); } return; }
    if (c === 'hora') { if (v) { estado.lembrete.hora = v; persistir(); agendarLembretes(); } return; }
    if (c === 'hora-noite') { if (v) { estado.lembreteNoite.hora = v; persistir(); agendarLembretes(); } return; }
    if (c === 'recompensa') { if (v.trim()) { estado.desafio.recompensa = v.trim(); persistir(); } return; }
    if (c === 'casa-nome') ui.entrada.casa = v;
    if (c === 'membro') ui.entrada.membros[Number(el.dataset.i)] = v;
    if (c === 'codigo') ui.entrada.codigo = v;
    if (!ui.folha) return;
    const mapa = { motivo: 'motivo', 't-nome': 'nome', 't-local': 'local', 't-diames': 'diaMes', 't-data': 'data', 'aus-de': 'de', 'aus-ate': 'ate', 'aus-motivo': 'motivo', 'nm-nome': 'nome' };
    if (mapa[c]) ui.folha[mapa[c]] = v;
    if (c === 't-sub') ui.folha.subtarefas[Number(el.dataset.i)].nome = v;
  });
  raiz.addEventListener('change', async (ev) => {
    const el = ev.target;
    if (el.dataset.campo === 'meu-nome') render();
    if (el.dataset.campo === 'minha-foto' && el.files && el.files[0]) {
      try { eu().foto = await lerFotoPerfil(el.files[0]); avisar('Foto de perfil atualizada.'); persistir(); render(); }
      catch (e) { avisar('Não foi possível abrir a imagem. Tente outra foto.'); render(); }
    }
    if (el.dataset.campo === 'foto' && el.files && el.files[0]) {
      try {
        const url = await lerFoto(el.files[0]);
        estado.fotos[el.dataset.chave] = Object.assign({}, estado.fotos[el.dataset.chave], { [el.dataset.lado]: url });
        avisar('Foto guardada.'); persistir(); render();
      } catch (e) { avisar('Não foi possível abrir a imagem. Tente outra foto.'); render(); }
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && (ui.folha || ui.celebrar || ui.pilha.length)) { ev.preventDefault(); Plataforma.dispararVoltar(); return; }
    if (ev.key !== 'Tab') return;
    const cont = raiz.querySelector('.folha') || raiz.querySelector('.celebra');
    if (!cont) return;
    const focaveis = [...cont.querySelectorAll('button:not([disabled]), input, textarea')];
    if (!focaveis.length) return;
    const prim = focaveis[0], ult = focaveis[focaveis.length - 1];
    if (ev.shiftKey && document.activeElement === prim) { ev.preventDefault(); ult.focus(); }
    else if (!ev.shiftKey && document.activeElement === ult) { ev.preventDefault(); prim.focus(); }
    else if (!cont.contains(document.activeElement)) { ev.preventDefault(); prim.focus(); }
  });

  Plataforma.aoVoltar(() => {
    if (ui.celebrar) { ui.celebrar = null; render(); return true; }
    if (ui.folha) { ui.folha = null; render(); return true; }
    if (ui.entrada) {
      if (ui.entrada.passo === 'nome') { irPara(() => { ui.entrada = { passo: 'entrar', codigo: 'KX7P2M' }; }); return true; }
      if (ui.entrada.passo === 'criar' || ui.entrada.passo === 'entrar') { irPara(() => { ui.entrada = { passo: 'inicio' }; }); return true; }
      if (estado.casa && ui.entrada.passo === 'inicio') { irPara(() => { ui.entrada = null; }); return true; }
      return false;
    }
    if (ui.pilha.length) { irPara(() => ui.pilha.pop()); return true; }
    if (ui.aba !== 'inicio') { irPara(() => { ui.aba = 'inicio'; }); return true; }
    return false;
  });

  function iniciarSincronia() {
    if (!window.Sincronia || !Sincronia.disponivel() || !estado.casa || !estado.casa.id) return;
    Sincronia.iniciar(estado, () => { D.configurar(estado.config); D.salvar(estado); agendarLembretes(); if (!ui.folha) renderSeLivre(); }, () => { if (!ui.folha) renderSeLivre(); });
  }

  (async function iniciar() {
    estado = await D.carregar();
    aplicarAparencia();
    if (!estado.casa) ui.entrada = { passo: 'inicio' };
    render();
    agendarLembretes();
    iniciarSincronia();
  })();
})();
