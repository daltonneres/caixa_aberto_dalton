/* Tela: Financeiro e Saídas */

// ---------- SAÍDAS ----------
// Registro de tudo que sai do caixa. O "recebido" vem das cobranças já pagas
// (as vendas), então o saldo = o que entrou − o que você registrou aqui.
const CATEGORIAS_SAIDA = [
  'Hospedagem e domínio',
  'Ferramentas e assinaturas',
  'Comissão de parceria',
  'Impostos e taxas',
  'Marketing',
  'Equipamentos',
  'Retirada pessoal',
  'Outros'
];
let _saidasPeriodo = null; // 'AAAA-MM' (sempre um mês específico)

function financeWalletSwitch(ativa) {
  return `<div class="portfolio-switch finance-wallet-switch" aria-label="Carteira financeira">
    <button type="button" data-finance-wallet="pessoal" class="${ativa === 'pessoal' ? 'active' : ''}">Meu financeiro</button>
    <button type="button" data-finance-wallet="orvyn" class="${ativa === 'orvyn' ? 'active' : ''}">ORVYN Studio</button>
  </div>`;
}
function wireFinanceWalletSwitch() {
  qsa('[data-finance-wallet]').forEach(b => b.onclick = () => {
    if (b.dataset.financeWallet === 'orvyn') navigate('orvyn', { orvynSubpage: 'finance' });
    else navigate('saidas');
  });
}

function hojeLocalISO() { return todayISO(); }
// cobranças pagas dentro do mês (pela data em que o dinheiro entrou)
function recebidosDoMes(mes) {
  return getCharges()
    .filter(c => c.status === 'pago' && !c.isenta && (c.dataPagamento || '').slice(0, 7) === mes && (!c.clientId || clientById(c.clientId)?.origem !== 'orvyn'))
    .sort((a, b) => (b.dataPagamento || '').localeCompare(a.dataPagamento || ''));
}
function totalRecebidoPeriodo(mes) {
  return recebidosDoMes(mes).reduce((s, c) => s + Number(c.valor || 0), 0);
}

function renderFinanceiroHub() {
  qs('#main').innerHTML = `
    <div class="view-header">
      <div><div class="view-title">Financeiro</div><div class="view-desc">Escolha qual carteira quer consultar. Os valores ficam dentro de cada área.</div></div>
    </div>
    <div class="finance-hub-grid">
      <button type="button" class="finance-hub-card" id="abrirFinanceiroPessoal">
        <span class="finance-hub-icon">◉</span><strong>Meu financeiro</strong>
        <span>Entradas e saídas da carteira pessoal</span><i>Abrir carteira <b>→</b></i>
      </button>
      <button type="button" class="finance-hub-card finance-hub-orvyn" id="abrirFinanceiroOrvyn">
        <span class="finance-hub-icon">O</span><strong>ORVYN Studio</strong>
        <span>Recebimentos, despesas e repasses da agência</span><i>Abrir carteira <b>→</b></i>
      </button>
    </div>`;
  qs('#abrirFinanceiroPessoal').onclick = () => navigate('saidas');
  qs('#abrirFinanceiroOrvyn').onclick = () => navigate('orvyn', { orvynSubpage: 'finance' });
}

function renderSaidas() {
  const mesAtual = hojeLocalISO().slice(0, 7);
  if (!_saidasPeriodo || _saidasPeriodo === 'tudo') _saidasPeriodo = mesAtual;
  const periodo = _saidasPeriodo;

  const todas = getSaidas();
  const doPeriodo = todas
    .filter(s => (s.data || '').slice(0, 7) === periodo)
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  const recebimentos = recebidosDoMes(periodo);
  const entradas = recebimentos.reduce((s, c) => s + Number(c.valor || 0), 0);
  const saidas = doPeriodo.reduce((s, x) => s + Number(x.valor || 0), 0);
  const saldo = entradas - saidas;
  const pct = entradas > 0 ? Math.round(saidas / entradas * 100) : (saidas > 0 ? 100 : 0);
  const classePct = pct <= 60 ? 'ok' : (pct <= 90 ? 'alerta' : 'perigo');

  const porCategoria = {};
  doPeriodo.forEach(s => { const k = s.categoria || 'Outros'; porCategoria[k] = (porCategoria[k] || 0) + Number(s.valor || 0); });
  const categorias = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Saídas</div>
        <div class="view-desc">Cada mês é separado: o que saiu, comparado com o que você recebeu das vendas naquele mês</div>
      </div>
      <button class="btn btn-primary" id="btnNovaSaida">+ Nova saída</button>
    </div>

    ${financeWalletSwitch('pessoal')}

    <div class="periodo-nav">
      <button class="btn btn-ghost btn-sm" id="perAnt" aria-label="Mês anterior">‹</button>
      <div class="periodo-label">${mesAnoLabel(periodo)}</div>
      <button class="btn btn-ghost btn-sm" id="perProx" ${periodo >= mesAtual ? 'disabled' : ''} aria-label="Próximo mês">›</button>
      ${periodo !== mesAtual ? '<button class="btn btn-ghost btn-sm" id="perHoje">Mês atual</button>' : ''}
    </div>

    <div class="cards-grid">
      <div class="stat-card">
        <div class="stat-label">Recebido em ${mesAnoLabel(periodo)}</div>
        <div class="stat-value emerald">${formatCurrency(entradas)}</div>
        <div class="stat-sub">${recebimentos.length} pagamento${recebimentos.length === 1 ? '' : 's'} no mês</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Saídas</div>
        <div class="stat-value brick">${formatCurrency(saidas)}</div>
        <div class="stat-sub">${doPeriodo.length} lançamento${doPeriodo.length === 1 ? '' : 's'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Saldo</div>
        <div class="stat-value ${saldo >= 0 ? 'emerald' : 'brick'}">${formatCurrency(saldo)}</div>
        <div class="stat-sub">${saldo >= 0 ? 'sobrou do que entrou no mês' : 'saiu mais do que entrou no mês'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Já saiu do recebido</div>
        <div class="stat-value">${pct}%</div>
        <div class="gasto-bar"><div class="gasto-bar-fill ${classePct}" style="width:${Math.min(pct, 100)}%;"></div></div>
      </div>
    </div>

    <details class="entradas-box">
      <summary>O que entrou em ${mesAnoLabel(periodo)} (${recebimentos.length}) — ${formatCurrency(entradas)}</summary>
      ${recebimentos.length === 0 ? '<div class="view-desc" style="padding:10px 4px;">Nenhum pagamento recebido neste mês.</div>' : `
      <div class="ledger" style="margin-top:10px;">
        ${recebimentos.map(c => {
          const cli = c.clientId ? clientById(c.clientId) : null;
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(cli ? cli.nome : (c.avulsoNome || 'Cliente removido'))}</div>
              <div class="ledger-sub">${escapeHtml(c.descricao)} · pago em ${formatDateBR(c.dataPagamento)}</div>
            </div>
            <div class="ledger-value" style="color:var(--emerald);">+ ${formatCurrency(c.valor)}</div>
          </div>`;
        }).join('')}
      </div>`}
    </details>

    ${categorias.length > 0 ? `
      <div class="section-title">Para onde foi o dinheiro</div>
      <div class="cat-list">
        ${categorias.map(([nome, valor]) => `
          <div class="cat-row">
            <div class="cat-row-top"><span>${escapeHtml(nome)}</span><span class="cat-valor">${formatCurrency(valor)} · ${saidas > 0 ? Math.round(valor / saidas * 100) : 0}%</span></div>
            <div class="gasto-bar"><div class="gasto-bar-fill neutro" style="width:${saidas > 0 ? Math.round(valor / saidas * 100) : 0}%;"></div></div>
          </div>`).join('')}
      </div>
    ` : ''}

    <div class="section-title">Lançamentos</div>
    ${doPeriodo.length === 0
      ? emptyState('Nenhuma saída neste mês', 'Clique em "Nova saída" pra registrar um gasto.')
      : `
      <div class="ledger">
        ${doPeriodo.map(s => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(s.descricao)} <span class="avulso-tag">${escapeHtml(s.categoria || 'Outros')}</span></div>
              <div class="ledger-sub">${formatDateBR(s.data)}${s.observacoes ? ' · ' + escapeHtml(s.observacoes) : ''}</div>
            </div>
            <div class="ledger-value saida-valor">− ${formatCurrency(s.valor)}</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-saida="${s.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-saida="${s.id}">Excluir</button>
            </div>
          </div>`).join('')}
      </div>`}
  `;

  wireFinanceWalletSwitch();
  qs('#btnNovaSaida').onclick = () => openSaidaModal();
  qs('#perAnt').onclick = () => { _saidasPeriodo = mesAnteriorISO(periodo); renderSaidas(); };
  qs('#perProx').onclick = () => { _saidasPeriodo = proximoMesISO(periodo); renderSaidas(); };
  const perHoje = qs('#perHoje');
  if (perHoje) perHoje.onclick = () => { _saidasPeriodo = mesAtual; renderSaidas(); };
  qsa('[data-edit-saida]').forEach(b => b.onclick = () => openSaidaModal(b.dataset.editSaida));
  qsa('[data-del-saida]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir esta saída?')) {
      const removida = getSaidas().find(s => s.id === b.dataset.delSaida);
      saveSaidas(getSaidas().filter(s => s.id !== b.dataset.delSaida));
      renderSaidas();
      if (removida) avisarExclusao('Saída excluída.', () => saveSaidas([...getSaidas(), removida]));
    }
  });
}

function openSaidaModal(id) {
  const editing = id ? getSaidas().find(s => s.id === id) : null;
  openModal(`
    <div class="modal-title">${editing ? 'Editar saída' : 'Nova saída'}</div>
    <form id="saidaForm">
      <div class="field">
        <label class="field-label">Descrição</label>
        <input class="input" id="sdDescricao" required placeholder="Ex: Domínio do site da Ana, assinatura do Canva..." value="${editing ? escapeHtml(editing.descricao) : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor (R$)</label>
          <input class="input" id="sdValor" type="number" min="0.01" step="0.01" required value="${editing ? Number(editing.valor).toFixed(2) : ''}">
        </div>
        <div class="field">
          <label class="field-label">Data</label>
          <input class="input" id="sdData" type="date" required value="${editing ? editing.data : hojeLocalISO()}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Categoria</label>
        <select class="input" id="sdCategoria">
          ${CATEGORIAS_SAIDA.map(c => `<option value="${c}" ${(editing ? editing.categoria : '') === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="sdObs" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.observacoes || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelSaida">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Registrar saída'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelSaida').onclick = closeModal;
  qs('#saidaForm').onsubmit = (e) => {
    e.preventDefault();
    const valor = Number(qs('#sdValor').value);
    if (!(valor > 0)) { avisar('Informe um valor maior que zero.'); return; }
    const data = {
      descricao: qs('#sdDescricao').value.trim(),
      valor,
      data: qs('#sdData').value,
      categoria: qs('#sdCategoria').value,
      observacoes: qs('#sdObs').value.trim()
    };
    const lista = getSaidas().slice();
    if (editing) {
      const idx = lista.findIndex(s => s.id === editing.id);
      lista[idx] = { ...editing, ...data };
    } else {
      lista.push({ id: uid(), criadoEm: todayISO(), ...data });
    }
    saveSaidas(lista);
    // se a saída é de outro mês, mostra o mês dela pra ela não "sumir"
    _saidasPeriodo = data.data.slice(0, 7);
    closeModal();
    renderSaidas();
  };
}
