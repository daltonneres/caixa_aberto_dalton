/* Tela: Recorrências */

// ---------- RECORRÊNCIAS (acompanhamento das mensalidades automáticas) ----------
let _recFiltro = { busca: '', filtro: 'todos', mes: '', carteira: 'todos' };

function mesAnteriorISO(mes) {
  let [a, m] = mes.split('-').map(Number);
  m--; if (m < 1) { m = 12; a--; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
// Cobrança de mensalidade recorrente de um cliente em determinado mês (AAAA-MM).
// Procura a mensalidade do cliente naquele mês, mesmo que tenha sido lançada à mão
// (sem a marca de "recorrente") ou sem competência (aí vale o mês do vencimento).
// Se houver mais de uma (ex.: uma paga e uma duplicada em aberto), vale a paga.
function cobMensalidadeNoMes(lista, clienteId, mes) {
  const achadas = lista.filter(ch => ch.clientId === clienteId && (
    ch.id === `rec-${clienteId}-${mes}` ||
    (cobrancaEhMensalidade(ch) && (ch.competencia === mes || (!ch.competencia && String(ch.vencimento || '').startsWith(mes))))));
  return achadas.find(ch => ch.isenta) || achadas.find(ch => ch.status === 'pago') || achadas[0] || null;
}
function recCobrancaDoMes(clienteId, mes) {
  return cobMensalidadeNoMes(getCharges(), clienteId, mes);
}
// sem | isenta | pago | pendente | atrasado
function recStatus(cob) {
  if (!cob) return 'sem';
  if (cob.isenta) return 'isenta';
  return chargeStatus(cob);
}
const REC_ROTULO = { sem: 'Sem cobrança', isenta: 'Isenta', pago: 'Paga', pendente: 'Pendente', atrasado: 'Atrasada' };
const REC_CLASSE = { sem: 'stamp-pausado', isenta: 'stamp-pago', pago: 'stamp-pago', pendente: 'stamp-pendente', atrasado: 'stamp-atrasado' };
const REC_ICONE = { sem: '▫️', isenta: '🎁', pago: '✅', pendente: '⏳', atrasado: '⚠️' };
const REC_PRIORIDADE = { atrasado: 0, pendente: 1, sem: 2, pago: 3, isenta: 3 };
const REC_FORMA_ROTULO = { pix: 'Pix', boleto: 'boleto', cartao: 'cartão' };

// ---- apoio da tela de Recorrências ----
function recMesExtenso(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES_PT[m - 1]} de ${a}`;
}
function recMesCurto(mes) { return MESES_PT[Number(mes.split('-')[1]) - 1].slice(0, 3); }
function recDiasAte(iso) {
  return Math.round((new Date(iso + 'T00:00:00') - new Date(todayISO() + 'T00:00:00')) / 86400000);
}
// Frase curta em português claro explicando a situação do cliente no mês
function recFrase(c, cob, st, mes, mesHoje) {
  if (st === 'atrasado') {
    const n = Math.max(1, -recDiasAte(cob.vencimento));
    return `Venceu em ${formatDateBR(cob.vencimento)} · ${n} dia${n > 1 ? 's' : ''} de atraso`;
  }
  if (st === 'pendente') {
    const d = recDiasAte(cob.vencimento);
    if (d === 0) return 'Vence hoje';
    if (d === 1) return `Vence amanhã (${formatDateBR(cob.vencimento)})`;
    return `Vence em ${formatDateBR(cob.vencimento)} · faltam ${d} dias`;
  }
  if (st === 'pago') return cob.dataPagamento ? `Pago em ${formatDateBR(cob.dataPagamento)}` : 'Pago';
  if (st === 'isenta') return cob ? 'Mês isento (ganhou por indicação)' : 'Mês isento programado: a cobrança sai com valor zero';
  if (st === 'fora') return `Ainda não era recorrente neste mês (começa em ${competenciaLabel(c.recorrenciaInicio)})`;
  if (mes > mesHoje) return 'Será lançada automaticamente quando o mês chegar';
  return `A cobrança de ${competenciaLabel(mes)} ainda não foi lançada`;
}

const REC_GRUPOS = [
  { st: ['atrasado'], titulo: '⚠️ Atrasadas', sub: 'venceram e ainda não foram pagas' },
  { st: ['pendente'], titulo: '⏳ Pendentes', sub: 'dentro do prazo, esperando o pagamento' },
  { st: ['sem'], titulo: '▫️ Sem cobrança lançada', sub: 'ainda não existe cobrança deste mês' },
  { st: ['pago', 'isenta'], titulo: '✅ Pagas', sub: 'já recebidas (inclui meses isentos)' },
  { st: ['fora'], titulo: 'Ainda não começaram', sub: 'o cliente só vira recorrente depois deste mês' }
];

// Registra que o cliente já pagou a mensalidade de um mês que ainda não tem cobrança
// lançada: cria a cobrança já como paga (assim o sistema também não gera outra em aberto).
function openRecPagoManualModal(clientId, mes) {
  const cli = clientById(clientId);
  if (!cli) return;
  const opcoes = [['pix', 'PIX'], ['cartao_credito', 'Cartão de crédito'], ['cartao_debito', 'Cartão de débito'], ['boleto', 'Boleto bancário'], ['dinheiro', 'Dinheiro'], ['transferencia', 'Transferência bancária'], ['outro', 'Outro']];
  openModal(`
    <div class="modal-title">✅ ${escapeHtml(cli.nome)} já pagou — ${recMesExtenso(mes)}</div>
    <p class="view-desc" style="margin:-8px 0 14px;">Registra a mensalidade deste mês como paga, pra ficar certo na tela de Recorrências e nos relatórios.</p>
    <div class="field">
      <label class="field-label">Valor pago (R$)</label>
      <input class="input" type="number" min="0" step="0.01" id="rpValor" value="${Number(cli.valorPlano) || ''}">
    </div>
    <div class="field">
      <label class="field-label">Forma de pagamento usada</label>
      <select class="input" id="rpForma">${opcoes.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    </div>
    <div class="field">
      <label class="field-label">Data do pagamento</label>
      <input class="input" type="date" id="rpData" value="${todayISO()}">
    </div>
    <div class="field">
      <label class="field-label">Link do comprovante (opcional)</label>
      <input class="input" type="url" id="rpComp" placeholder="Print do comprovante no Drive/Fotos">
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="rpCancel">Cancelar</button>
      <button type="button" class="btn btn-primary" id="rpSalvar">Registrar pagamento</button>
    </div>
  `);
  qs('#rpCancel').onclick = closeModal;
  qs('#rpSalvar').onclick = () => {
    const valor = Number(qs('#rpValor').value);
    if (!(valor > 0)) { avisar('Informe o valor pago.'); return; }
    if (cobMensalidadeNoMes(getCharges(), cli.id, mes)) { avisar('Esse mês já tem uma mensalidade lançada.'); closeModal(); atualizarTela(); return; }
    let link = qs('#rpComp').value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const nova = {
      id: `rec-${cli.id}-${mes}`, clientId: cli.id, avulsoNome: null, avulsoTelefone: null,
      tipo: 'mensalidade', competencia: mes, recorrente: true,
      vencimento: `${mes}-${String(diaVencimentoValido(cli.diaVencimento)).padStart(2, '0')}`,
      createdAt: todayISO(), linkPagamentoCartao: null, boletoLink: null, boletoCodigo: null,
      descricao: `Mensalidade ${competenciaLabel(mes)} — ${cli.plano || 'plano'}`,
      valor, status: 'pago', dataPagamento: qs('#rpData').value || todayISO(),
      comprovanteLink: link || null, formaPagamentoUsada: qs('#rpForma').value,
      formasPagamento: formasDaRecorrencia(cli, getSettings())
    };
    saveCharges([...getCharges(), nova]);
    const premiado = concederIsencaoPorIndicacao(nova);
    closeModal();
    if (premiado) avisar(`🎁 ${premiado} ganhou 1 mensalidade isenta por essa indicação!`);
    atualizarTela();
  };
}

function renderRecorrencias() {
  const mesHoje = todayISO().slice(0, 7);
  if (!_recFiltro.mes) _recFiltro.mes = mesHoje;
  if (!['todos', 'atrasadas', 'pendentes', 'pagas', 'sem', 'falta', 'bloqueados'].includes(_recFiltro.filtro)) _recFiltro.filtro = 'todos';
  const mes = _recFiltro.mes;
  if (!['todos', 'pessoal', 'orvyn'].includes(_recFiltro.carteira)) _recFiltro.carteira = 'todos';
  const recorrentes = getClients().filter(c => c.recorrente && (
    _recFiltro.carteira === 'todos' ||
    (_recFiltro.carteira === 'orvyn' ? c.origem === 'orvyn' : c.origem !== 'orvyn')
  ));
  const pl = (n, s, p) => (n === 1 ? s : p);

  const cabecalho = `
    <div class="view-header">
      <div>
        <div class="view-title">Recorrências</div>
        <div class="view-desc">Mensalidades automáticas: veja quem já pagou e quem ainda falta, mês a mês</div>
      </div>
      <div class="rec-mes-nav">
        <button class="btn btn-ghost btn-sm" id="recMesPrev" title="Mês anterior" aria-label="Mês anterior">‹</button>
        <input class="input" type="month" id="recMes" value="${mes}" aria-label="Mês">
        <button class="btn btn-ghost btn-sm" id="recMesNext" title="Próximo mês" aria-label="Próximo mês">›</button>
        <button class="btn btn-primary" id="btnNovaCobrancaRec">+ Nova cobrança</button>
      </div>
    </div>
    <div class="portfolio-switch rec-carteira-switch" aria-label="Carteira de recorrências">
        <button type="button" data-rec-carteira="todos" class="${_recFiltro.carteira === 'todos' ? 'active' : ''}">Todas</button>
        <button type="button" data-rec-carteira="pessoal" class="${_recFiltro.carteira === 'pessoal' ? 'active' : ''}">Pessoal</button>
        <button type="button" data-rec-carteira="orvyn" class="${_recFiltro.carteira === 'orvyn' ? 'active' : ''}">ORVYN Studio</button>
    </div>`;

  if (recorrentes.length === 0) {
    const carteiraVazia = _recFiltro.carteira === 'orvyn' ? ' da ORVYN' : _recFiltro.carteira === 'pessoal' ? ' pessoal' : '';
    qs('#main').innerHTML = cabecalho + emptyState(`Nenhum cliente recorrente${carteiraVazia}`, 'Edite um cliente dessa carteira e marque "Lançar a mensalidade automaticamente todo mês" (com o valor do plano) para ele aparecer aqui.');
    wireTopo();
    return;
  }

  // fotografia do mês escolhido
  const linhas = recorrentes.map(c => {
    const cob = recCobrancaDoMes(c.id, mes);
    let st = recStatus(cob);
    if (st === 'sem' && c.recorrenciaInicio && mes < c.recorrenciaInicio) st = 'fora';
    if (st === 'sem' && isencaoProgramadaDoMes(c, mes)) st = 'isenta';
    const historico = [];
    let m = mes;
    for (let i = 0; i < 6; i++) {
      historico.unshift({ mes: m, st: recStatus(recCobrancaDoMes(c.id, m)), antes: !!(c.recorrenciaInicio && m < c.recorrenciaInicio) });
      m = mesAnteriorISO(m);
    }
    const valor = st === 'isenta' ? 0 : cob ? (Number(cob.valor) || 0) : (Number(c.valorPlano) || 0);
    return { c, cob, st, historico, valor, falta: cob ? chargeFaltaDados(cob) : [] };
  });

  const soma = (sts) => linhas.filter(l => sts.includes(l.st)).reduce((s, l) => s + l.valor, 0);
  const cont = (sts) => linhas.filter(l => sts.includes(l.st)).length;
  const vPago = soma(['pago']), vPend = soma(['pendente']), vAtr = soma(['atrasado']), vSem = soma(['sem']);
  const esperado = vPago + vPend + vAtr + vSem;
  const pct = esperado > 0 ? Math.round((vPago / esperado) * 100) : 0;
  const w = (v) => (esperado > 0 ? ((v / esperado) * 100).toFixed(2) : 0);
  const nBloq = recorrentes.filter(c => c.bloqueio && c.bloqueio.ativo).length;
  const nFalta = linhas.filter(l => l.falta.length && l.st !== 'pago').length;
  const previstoCheio = recorrentes.reduce((s, c) => s + (Number(c.valorPlano) || 0), 0);

  const tiles = [
    { f: 'atrasadas', cls: 'atrasado', ico: '⚠️', nome: 'Atrasadas', n: cont(['atrasado']), v: vAtr, dica: 'venceram e não pagaram' },
    { f: 'pendentes', cls: 'pendente', ico: '⏳', nome: 'Pendentes', n: cont(['pendente']), v: vPend, dica: 'ainda dentro do prazo' },
    { f: 'sem', cls: 'sem', ico: '▫️', nome: 'Sem cobrança', n: cont(['sem']), v: vSem, dica: 'cobrança ainda não lançada' },
    { f: 'pagas', cls: 'pago', ico: '✅', nome: 'Pagas', n: cont(['pago', 'isenta']), v: vPago, dica: 'já recebidas' }
  ];

  qs('#main').innerHTML = `
    ${cabecalho}

    <div class="rec-resumo">
      <div class="rec-resumo-topo">
        <div>
          <div class="stat-label">${recMesExtenso(mes)}</div>
          <div class="rec-resumo-frase">
            Já entrou <strong class="emerald-txt">${formatCurrency(vPago)}</strong>
            de <strong>${formatCurrency(esperado)}</strong> esperados
          </div>
        </div>
        <div class="rec-pct">${pct}%</div>
      </div>
      <div class="rec-bar" role="img" aria-label="${pct}% recebido">
        <span class="seg seg-pago" style="width:${w(vPago)}%"></span>
        <span class="seg seg-pendente" style="width:${w(vPend)}%"></span>
        <span class="seg seg-atrasado" style="width:${w(vAtr)}%"></span>
        <span class="seg seg-sem" style="width:${w(vSem)}%"></span>
      </div>
      <div class="rec-legenda">
        <span><i class="dot dot-pago"></i>Recebido</span>
        <span><i class="dot dot-pendente"></i>Pendente</span>
        <span><i class="dot dot-atrasado"></i>Atrasado</span>
        <span><i class="dot dot-sem"></i>Falta lançar</span>
      </div>
      <div class="rec-resumo-rodape">
        ${recorrentes.length} ${pl(recorrentes.length, 'cliente recorrente', 'clientes recorrentes')} · mensalidade cheia de todos: ${formatCurrency(previstoCheio)}/mês${nBloq ? ` · 🔒 ${nBloq} com sistema bloqueado` : ''}
      </div>
    </div>

    <div class="rec-tiles">
      ${tiles.map(t => `
        <button type="button" class="rec-tile rec-tile-${t.cls}" data-rec-f="${t.f}">
          <div class="rec-tile-nome">${t.ico} ${t.nome}</div>
          <div class="rec-tile-n">${t.n}</div>
          <div class="rec-tile-v">${formatCurrency(t.v)}</div>
          <div class="rec-tile-dica">${t.dica}</div>
        </button>`).join('')}
    </div>

    <div class="rec-filtros">
      <input class="input" id="recBusca" placeholder="Buscar cliente..." value="${escapeHtml(_recFiltro.busca)}">
      <button type="button" class="rec-chip" data-rec-f="todos">Todos (${linhas.length})</button>
      ${nFalta ? `<button type="button" class="rec-chip" data-rec-f="falta">🧾 Falta boleto / link do cartão (${nFalta})</button>` : ''}
      ${nBloq ? `<button type="button" class="rec-chip" data-rec-f="bloqueados">🔒 Sistema bloqueado (${nBloq})</button>` : ''}
    </div>
    <div id="recLista"></div>
  `;

  function wireTopo() {
    qs('#recMes').onchange = (e) => { _recFiltro.mes = e.target.value || mesHoje; renderRecorrencias(); };
    qs('#recMesPrev').onclick = () => { _recFiltro.mes = mesAnteriorISO(mes); renderRecorrencias(); };
    qs('#recMesNext').onclick = () => { _recFiltro.mes = proximoMesISO(mes); renderRecorrencias(); };
    qs('#btnNovaCobrancaRec').onclick = () => openChargeModal(undefined, () => renderRecorrencias());
    qsa('[data-rec-carteira]').forEach(b => b.onclick = () => { _recFiltro.carteira = b.dataset.recCarteira; renderRecorrencias(); });
  }
  wireTopo();

  function marcarAtivos() {
    qsa('[data-rec-f]').forEach(b => b.classList.toggle('ativo', b.dataset.recF === _recFiltro.filtro));
  }
  qsa('[data-rec-f]').forEach(b => b.onclick = () => {
    _recFiltro.filtro = (_recFiltro.filtro === b.dataset.recF) ? 'todos' : b.dataset.recF;
    marcarAtivos();
    pintar();
  });

  function cardCliente({ c, cob, st, historico, valor, falta }) {
    const bloqueado = !!(c.bloqueio && c.bloqueio.ativo);
    const aberta = !!cob && st !== 'pago' && st !== 'isenta';
    const temTel = !!(c.telefone && onlyDigits(c.telefone).length >= 10);
    const forma = REC_FORMA_ROTULO[formaRecorrenciaDoCliente(c)];
    const nIsenc = Number(c.isencoesDisponiveis) || 0;
    const rotulo = st === 'fora' ? 'Não começou' : REC_ROTULO[st];
    const classeSelo = st === 'fora' ? 'stamp-pausado' : REC_CLASSE[st];
    const hist = historico.map(h => {
      const ico = (h.st === 'sem' && h.antes) ? '–' : REC_ICONE[h.st];
      const tit = (h.st === 'sem' && h.antes) ? 'antes de começar' : REC_ROTULO[h.st];
      return `<span class="rec-h${h.mes === mes ? ' atual' : ''}" title="${competenciaLabel(h.mes)}: ${tit}"><b>${recMesCurto(h.mes)}</b>${ico}</span>`;
    }).join('');
    const rotuloFalta = falta.length === 1 && falta[0] === 'boleto' ? 'boleto' : 'link do cartão';

    return `
      <div class="rec-card rec-${st}">
        <div class="rec-card-topo">
          <div class="rec-nome">
            ${escapeHtml(c.nome)}
            ${bloqueado ? '<span class="avulso-tag">🔒 bloqueado</span>' : ''}
            ${nIsenc > 0 ? `<span class="avulso-tag">🎁 ${nIsenc} ${pl(nIsenc, 'isenção', 'isenções')}</span>` : ''}
          </div>
          <div class="rec-valor">${st === 'isenta' ? `<span class="rec-valor-isento">Isenta</span><small class="rec-valor-plano">plano ${formatCurrency(c.valorPlano)}</small>` : formatCurrency(valor)}</div>
        </div>
        <div class="rec-situacao">
          <span class="stamp-badge ${classeSelo}">${rotulo}</span>
          <span class="rec-frase">${recFrase(c, cob, st, mes, mesHoje)}</span>
        </div>
        ${aberta && falta.length ? `
        <div class="rec-aviso">
          <span>🧾 Falta anexar o ${rotuloFalta} deste mês.</span>
          <button class="btn btn-ghost btn-sm" data-dados-charge="${cob.id}">Anexar ${rotuloFalta}</button>
        </div>` : ''}
        <div class="rec-meta">
          <span><em>Carteira</em> <select class="input rec-wallet-select" data-rec-wallet-client="${escapeHtml(c.id)}" aria-label="Carteira de ${escapeHtml(c.nome)}">
            <option value="pessoal" ${(c.origem || 'pessoal') !== 'orvyn' ? 'selected' : ''}>Pessoal</option>
            <option value="orvyn" ${c.origem === 'orvyn' ? 'selected' : ''}>ORVYN Studio</option>
          </select></span>
          <span><em>Plano</em> ${escapeHtml(c.plano || '—')}</span>
          <span><em>Vencimento</em> todo dia ${diaVencimentoValido(c.diaVencimento)}</span>
          <span><em>Paga via</em> ${forma}</span>
        </div>
        <div class="rec-hist"><span class="rec-hist-tit">Últimos 6 meses</span>${hist}</div>
        <div class="rec-acoes">
          ${aberta && temTel ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${cob.id}">${cob.enviadaEm ? '✓ Cobrança enviada · reenviar' : 'Enviar cobrança'}</button>` : ''}
          ${aberta ? `<button class="btn btn-primary btn-sm" data-pay-charge="${cob.id}">Marcar como pago</button>` : ''}
          ${st === 'sem' ? `<button class="btn btn-primary btn-sm" data-rec-pago-manual="${c.id}">✅ Cliente já pagou</button>` : ''}
          ${st === 'pago' && temTel ? `<button class="btn btn-whatsapp btn-sm" data-send-recibo="${cob.id}">📲 Enviar recibo</button>` : ''}
          ${st === 'isenta' && cob && temTel ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${cob.id}">${cob.enviadaEm ? '✓ Enviada · reenviar' : 'Enviar mensalidade (isenta)'}</button>` : ''}
          ${st === 'isenta' && !cob && temTel ? `<button class="btn btn-whatsapp btn-sm" data-aviso-isencao="${c.id}" data-aviso-mes="${mes}">📲 Avisar que vai ficar isenta</button>` : ''}
          <span class="rec-acoes-sec">
            <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver cliente</button>
            <button class="btn btn-ghost btn-sm" data-edit-rec="${c.id}">Editar</button>
            <button class="btn btn-ghost btn-sm" data-pausar-rec="${c.id}">Pausar</button>
          </span>
        </div>
      </div>`;
  }

  function pintar() {
    const termo = _recFiltro.busca.trim().toLowerCase();
    let lista = linhas.filter(l => !termo || String(l.c.nome).toLowerCase().includes(termo));
    const f = _recFiltro.filtro;
    if (f === 'atrasadas') lista = lista.filter(l => l.st === 'atrasado');
    else if (f === 'pendentes') lista = lista.filter(l => l.st === 'pendente');
    else if (f === 'pagas') lista = lista.filter(l => l.st === 'pago' || l.st === 'isenta');
    else if (f === 'sem') lista = lista.filter(l => l.st === 'sem');
    else if (f === 'falta') lista = lista.filter(l => l.falta.length && l.st !== 'pago');
    else if (f === 'bloqueados') lista = lista.filter(l => l.c.bloqueio && l.c.bloqueio.ativo);
    const porNome = (a, b) => String(a.c.nome).localeCompare(String(b.c.nome));

    if (lista.length === 0) {
      qs('#recLista').innerHTML = emptyState('Nenhum cliente aqui', 'Nada encontrado com esse filtro.');
    } else {
      qs('#recLista').innerHTML = REC_GRUPOS.map(g => {
        const itens = lista.filter(l => g.st.includes(l.st)).sort(porNome);
        if (!itens.length) return '';
        return `
          <section class="rec-grupo">
            <div class="rec-grupo-titulo">${g.titulo} <span class="rec-grupo-n">${itens.length}</span><small>${g.sub}</small></div>
            ${itens.map(cardCliente).join('')}
          </section>`;
      }).join('');
    }

    bindChargeActions();
    qsa('[data-aviso-isencao]').forEach(b => b.onclick = () => openIsencaoWhatsappModal(b.dataset.avisoIsencao, b.dataset.avisoMes));
    qsa('[data-rec-pago-manual]').forEach(b => b.onclick = () => openRecPagoManualModal(b.dataset.recPagoManual, mes));
    qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
    qsa('[data-edit-rec]').forEach(b => b.onclick = () => openClientModal(b.dataset.editRec, () => renderRecorrencias()));
    qsa('[data-pausar-rec]').forEach(b => b.onclick = () => openPausaModal(b.dataset.pausarRec));
    qsa('[data-rec-wallet-client]').forEach(select => select.onchange = () => {
      const id = select.dataset.recWalletClient;
      const origem = select.value === 'orvyn' ? 'orvyn' : 'pessoal';
      saveClients(getClients().map(c => c.id === id ? { ...c, origem } : c));
      renderRecorrencias();
    });
  }

  qs('#recBusca').oninput = (e) => { _recFiltro.busca = e.target.value; pintar(); };
  marcarAtivos();
  pintar();
}
