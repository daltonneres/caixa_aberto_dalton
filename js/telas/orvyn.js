/* Ambiente ORVYN Studio */

// ---------- ORVYN STUDIO (ambiente de agência isolado dos dados pessoais) ----------
function orvynTotals() {
  const o = getOrvyn();
  const recebido = o.payments.filter(x => x.status === 'recebido').reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const pendenteCliente = o.payments.filter(x => x.status !== 'recebido').reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const repassado = o.transfers.reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const despesas = o.expenses.reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const percentual = Number(o.settings?.partnerPercent) || 50;
  const parteSocio = recebido * percentual / 100;
  return { recebido, pendenteCliente, repassado, despesas, percentual, parteSocio, faltaRepassar: Math.max(0, parteSocio - repassado) };
}

let _orvynSubpage = 'home';

function abrirClientesOrvyn() {
  _clientesAba = 'lista';
  _clientesFiltro = { ..._clientesFiltro, busca: '', status: 'todos', ordem: 'nome', origem: 'orvyn' };
  navigate('clientes');
}

function renderOrvyn() {
  if (_orvynSubpage === 'finance') return renderOrvynFinance();

  const nome = getNomeSaudacao();
  qs('#main').innerHTML = `
    <section class="orvyn-view orvyn-home">
      <header class="orvyn-home-hero">
        <img src="images/orvyn-logo.png" alt="ORVYN Studio">
        <div class="orvyn-home-copy">
          <span class="orvyn-eyebrow">ORVYN STUDIO</span>
          <h1>${getGreeting()}${nome ? `, ${escapeHtml(nome)}` : ''}.</h1>
          <p>Bem-vindo ao seu espaço de gestão. Escolha uma área para continuar.</p>
        </div>
      </header>
      <div class="orvyn-home-grid">
        <button class="orvyn-home-card" id="orvynAbrirFinanceiro">
          <span class="orvyn-home-icon">↗</span><span class="orvyn-home-kicker">CONTROLE</span>
          <strong>Financeiro do Studio</strong><span>Recebimentos, despesas e repasses</span>
          <i>Entrar na área <b>→</b></i>
        </button>
        <button class="orvyn-home-card" id="orvynAbrirClientes">
          <span class="orvyn-home-icon">◎</span><span class="orvyn-home-kicker">RELACIONAMENTO</span>
          <strong>Clientes da agência</strong><span>Consulte e gerencie a carteira ORVYN</span>
          <i>Entrar na área <b>→</b></i>
        </button>
        <button class="orvyn-home-card" id="orvynAbrirContratos">
          <span class="orvyn-home-icon">▤</span><span class="orvyn-home-kicker">DOCUMENTOS</span>
          <strong>Contratos</strong><span>Gere e acompanhe os contratos</span>
          <i>Entrar na área <b>→</b></i>
        </button>
      </div>
      <footer class="orvyn-footer"><span>ORVYN STUDIO</span><span>O mundo digital, já viu o suficiente!</span></footer>
    </section>`;

  qs('#orvynAbrirFinanceiro').onclick = () => { _orvynSubpage = 'finance'; renderOrvyn(); };
  qs('#orvynAbrirClientes').onclick = abrirClientesOrvyn;
  qs('#orvynAbrirContratos').onclick = () => navigate('contratos', { origem: 'orvyn' });
}

function renderOrvynFinance() {
  const o = getOrvyn();
  const t = orvynTotals();
  const main = qs('#main');
  main.innerHTML = `
    <section class="orvyn-view">
      <button class="orvyn-btn orvyn-btn-light" id="orvynVoltarInicio" style="margin:0 0 12px;">← Início ORVYN</button>
      ${financeWalletSwitch('orvyn')}
      <header class="orvyn-hero">
        <div class="orvyn-brand-lockup"><img class="orvyn-logo" src="images/orvyn-logo.png" alt="ORVYN — O mundo digital, já viu o suficiente!"></div>
        <div class="orvyn-hero-copy"><span class="orvyn-eyebrow">FINANCEIRO · AGÊNCIA</span><h1>Studio</h1><p>Recebimentos, despesas e repasses da operação ORVYN.</p></div>
        <div class="orvyn-share-pill"><strong>${t.percentual}%</strong><span>parte do sócio<br>sobre o recebido</span></div>
      </header>

      <div class="orvyn-section-head"><div><span class="orvyn-kicker">VISÃO GERAL</span><h2>Resumo financeiro</h2></div><div class="orvyn-quick-actions"><button class="orvyn-btn orvyn-btn-primary" id="orvynNovoRecebimento">+ Lançar recebimento</button></div></div>

      <div class="orvyn-stats">
        <article class="orvyn-stat"><span>Recebido dos clientes</span><strong>${formatCurrency(t.recebido)}</strong><small>${o.payments.filter(x => x.status === 'recebido').length} lançamentos confirmados</small></article>
        <article class="orvyn-stat"><span>Parte do sócio · ${t.percentual}%</span><strong>${formatCurrency(t.parteSocio)}</strong><small>Calculada apenas sobre valores recebidos</small></article>
        <article class="orvyn-stat"><span>Repasses registrados</span><strong>${formatCurrency(t.repassado)}</strong><small>Histórico de valores já repassados</small></article>
        <article class="orvyn-stat orvyn-stat-highlight"><span>Pendente de repasse</span><strong>${formatCurrency(t.faltaRepassar)}</strong><small>Saldo da participação do sócio</small></article>
      </div>

      <div class="orvyn-overview-grid">
        <section class="orvyn-panel orvyn-route-panel"><div class="orvyn-panel-head"><div><span class="orvyn-kicker">CARTEIRA ÚNICA</span><h2>Clientes e contratos</h2></div><span class="orvyn-share-icon">${getOrvynClients().length}</span></div>
          <p class="orvyn-share-note">Cadastre e acompanhe todos os clientes, projetos e contratos na carteira Clientes. Marque a origem como ORVYN para vinculá-los ao financeiro da agência.</p><div class="orvyn-route-actions"><button class="orvyn-btn orvyn-btn-light" id="orvynGerenciarClientes">Abrir carteira de clientes</button><button class="orvyn-text-btn" id="orvynGerenciarContratos">Ir para contratos ↗</button></div>
        </section>
        <section class="orvyn-panel orvyn-share-panel"><div class="orvyn-panel-head"><div><span class="orvyn-kicker">PARTICIPAÇÃO</span><h2>Repasse ao sócio</h2></div><span class="orvyn-share-icon">↗</span></div>
          <p class="orvyn-share-note">Cada recebimento confirmado gera automaticamente <strong>${t.percentual}%</strong> de participação.</p><div class="orvyn-share-equation"><div><span>Parte acumulada</span><strong>${formatCurrency(t.parteSocio)}</strong></div><b>−</b><div><span>Já repassado</span><strong>${formatCurrency(t.repassado)}</strong></div></div><div class="orvyn-due-line"><span>Em aberto</span><strong>${formatCurrency(t.faltaRepassar)}</strong></div><button class="orvyn-btn orvyn-btn-dark" id="orvynRegistrarRepasse" ${t.faltaRepassar <= 0 ? 'disabled' : ''}>Registrar repasse</button>
          ${o.transfers.length ? `<div class="orvyn-recent-transfer"><span>Último repasse</span><strong>${formatDateBR(o.transfers.slice().sort((a,b) => String(b.data).localeCompare(String(a.data)))[0].data)} · ${formatCurrency(o.transfers.slice().sort((a,b) => String(b.data).localeCompare(String(a.data)))[0].valor)}</strong></div>` : ''}
        </section>
      </div>

      <div class="orvyn-section-head orvyn-ledger-head"><div><span class="orvyn-kicker">MOVIMENTAÇÕES</span><h2>Financeiro da agência</h2></div><div class="orvyn-quick-actions"><button class="orvyn-btn orvyn-btn-outline" id="orvynNovaDespesa">+ Registrar saída</button></div></div>
      <section class="orvyn-panel orvyn-ledger-panel"><div class="orvyn-ledger-summary"><span>Em recebimentos pendentes <strong>${formatCurrency(t.pendenteCliente)}</strong></span><span>Saídas registradas <strong>${formatCurrency(t.despesas)}</strong></span></div>
        ${o.payments.length || o.expenses.length ? `<div class="orvyn-ledger">${[
          ...o.payments.map(x => ({...x, kind:'payment'})), ...o.expenses.map(x => ({...x, kind:'expense'}))
        ].sort((a,b) => String(b.data || '').localeCompare(String(a.data || ''))).map(x => { const cliente = getClients().find(c => c.id === x.clientId); const despesa = x.kind === 'expense'; return `<div class="orvyn-ledger-row"><span class="orvyn-ledger-symbol ${despesa ? 'is-out' : x.status === 'recebido' ? 'is-in' : 'is-pending'}">${despesa ? '−' : x.status === 'recebido' ? '+' : '·'}</span><div class="orvyn-ledger-desc"><strong>${escapeHtml(x.descricao || (despesa ? 'Saída da agência' : 'Recebimento'))}</strong><span>${escapeHtml(cliente?.nome || (despesa ? 'Despesa ORVYN' : 'Cliente não informado'))} · ${formatDateBR(x.data)}</span></div><span class="orvyn-ledger-status ${despesa ? 'is-out' : x.status === 'recebido' ? 'is-paid' : 'is-pending'}">${despesa ? 'Saída' : x.status === 'recebido' ? 'Recebido' : 'Pendente'}</span><strong class="orvyn-ledger-amount ${despesa ? 'is-out' : ''}">${despesa ? '− ' : ''}${formatCurrency(x.valor)}</strong>${!despesa && x.status !== 'recebido' ? `<button class="orvyn-small-action" data-orvyn-mark-payment="${escapeHtml(x.id)}">Confirmar</button>` : ''}<button class="orvyn-small-action is-delete" data-orvyn-delete-entry="${escapeHtml(x.id)}" data-orvyn-kind="${x.kind}">Remover</button></div>`; }).join('')}</div>` : `<div class="orvyn-empty orvyn-empty-compact"><strong>Nenhuma movimentação por enquanto.</strong><p>Lance recebimentos de clientes para acompanhar automaticamente a participação do sócio.</p></div>`}
      </section>
      ${o.transfers.length ? `<section class="orvyn-panel orvyn-transfers-panel"><div class="orvyn-panel-head"><div><span class="orvyn-kicker">HISTÓRICO</span><h2>Repasses registrados</h2></div></div><div class="orvyn-ledger">${o.transfers.slice().sort((a,b) => String(b.data).localeCompare(String(a.data))).map(x => `<div class="orvyn-ledger-row"><span class="orvyn-ledger-symbol is-transfer">↗</span><div class="orvyn-ledger-desc"><strong>Repasse ao sócio</strong><span>${escapeHtml(x.nota || 'Participação ORVYN')} · ${formatDateBR(x.data)}</span></div><span class="orvyn-ledger-status is-paid">Registrado</span><strong class="orvyn-ledger-amount">${formatCurrency(x.valor)}</strong></div>`).join('')}</div></section>` : ''}
      <footer class="orvyn-footer"><span>ORVYN STUDIO</span><span>O mundo digital, já viu o suficiente!</span></footer>
    </section>`;

  wireFinanceWalletSwitch();
  qs('#orvynVoltarInicio').onclick = () => { _orvynSubpage = 'home'; renderOrvyn(); };
  qs('#orvynGerenciarClientes').onclick = abrirClientesOrvyn;
  qs('#orvynGerenciarContratos').onclick = () => navigate('contratos', { origem: 'orvyn' });
  qs('#orvynNovoRecebimento').onclick = () => openOrvynPaymentModal();
  qs('#orvynRegistrarRepasse').onclick = () => { if (t.faltaRepassar > 0) openOrvynTransferModal(t.faltaRepassar); };
  qs('#orvynNovaDespesa').onclick = () => openOrvynExpenseModal();
  qsa('[data-orvyn-mark-payment]').forEach(b => b.onclick = () => {
    saveOrvyn({ payments: o.payments.map(x => x.id === b.dataset.orvynMarkPayment ? { ...x, status: 'recebido', data: todayISO() } : x) }); renderOrvyn();
  });
  qsa('[data-orvyn-delete-entry]').forEach(b => b.onclick = async () => {
    if (!await confirmar('Remover este lançamento do financeiro da ORVYN?')) return;
    const key = b.dataset.orvynKind === 'expense' ? 'expenses' : 'payments';
    saveOrvyn({ [key]: o[key].filter(x => x.id !== b.dataset.orvynDeleteEntry) }); renderOrvyn();
  });
}

function openOrvynPaymentModal() {
  const clients = getOrvynClients();
  openModal(`<div class="modal-title">Lançar recebimento</div><form id="orvynPaymentForm"><div class="field"><label class="field-label">Cliente</label><select class="input" id="ovPaymentClient"><option value="">Recebimento avulso</option>${clients.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nome)}</option>`).join('')}</select></div><div class="field"><label class="field-label">Descrição</label><input class="input" id="ovPaymentDesc" required placeholder="Ex.: Mensalidade de novembro"></div><div class="field-row"><div class="field"><label class="field-label">Valor (R$)</label><input class="input" type="number" min="0.01" step="0.01" id="ovPaymentValue" required></div><div class="field"><label class="field-label">Data</label><input class="input" type="date" id="ovPaymentDate" value="${todayISO()}" required></div></div><div class="field"><label class="field-label">Situação</label><select class="input" id="ovPaymentStatus"><option value="recebido">Já recebido</option><option value="pendente">A receber</option></select></div><p class="orvyn-form-note">O repasse de 50% só é calculado quando a situação estiver como recebido.</p><div class="modal-actions"><button type="button" class="btn btn-ghost" id="ovPaymentCancel">Cancelar</button><button class="btn btn-primary" type="submit">Salvar recebimento</button></div></form>`);
  qs('#ovPaymentCancel').onclick = closeModal;
  qs('#orvynPaymentForm').onsubmit = e => { e.preventDefault(); const o = getOrvyn(); const item = { id: uid(), clientId: qs('#ovPaymentClient').value, descricao: qs('#ovPaymentDesc').value.trim(), valor: Number(qs('#ovPaymentValue').value) || 0, data: qs('#ovPaymentDate').value, status: qs('#ovPaymentStatus').value }; saveOrvyn({ payments: [...o.payments, item] }); closeModal(); renderOrvyn(); };
}

function openOrvynTransferModal(pendente) {
  openModal(`<div class="modal-title">Registrar repasse ao sócio</div><p class="view-desc">O saldo estimado em aberto é <strong>${formatCurrency(pendente)}</strong>. Este registro documenta um repasse já realizado.</p><form id="orvynTransferForm"><div class="field-row"><div class="field"><label class="field-label">Valor repassado (R$)</label><input class="input" type="number" min="0.01" step="0.01" max="${pendente.toFixed(2)}" id="ovTransferValue" value="${pendente.toFixed(2)}" required></div><div class="field"><label class="field-label">Data do repasse</label><input class="input" type="date" id="ovTransferDate" value="${todayISO()}" required></div></div><div class="field"><label class="field-label">Observação (opcional)</label><input class="input" id="ovTransferNote" placeholder="Ex.: repasse referente à primeira quinzena"></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="ovTransferCancel">Cancelar</button><button class="btn btn-primary" type="submit">Salvar registro</button></div></form>`);
  qs('#ovTransferCancel').onclick = closeModal;
  qs('#orvynTransferForm').onsubmit = e => { e.preventDefault(); const valor = Number(qs('#ovTransferValue').value) || 0; if (valor <= 0 || valor > pendente + 0.001) { avisar(`Informe um valor entre R$ 0,01 e ${formatCurrency(pendente)}.`); return; } const o = getOrvyn(); saveOrvyn({ transfers: [...o.transfers, { id: uid(), valor, data: qs('#ovTransferDate').value, nota: qs('#ovTransferNote').value.trim() }] }); closeModal(); renderOrvyn(); };
}

function openOrvynExpenseModal() {
  openModal(`<div class="modal-title">Registrar saída da agência</div><form id="orvynExpenseForm"><div class="field"><label class="field-label">Descrição</label><input class="input" id="ovExpenseDesc" required placeholder="Ex.: Ferramenta de criação"></div><div class="field-row"><div class="field"><label class="field-label">Valor (R$)</label><input class="input" type="number" min="0.01" step="0.01" id="ovExpenseValue" required></div><div class="field"><label class="field-label">Data</label><input class="input" type="date" id="ovExpenseDate" value="${todayISO()}" required></div></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="ovExpenseCancel">Cancelar</button><button class="btn btn-primary" type="submit">Salvar saída</button></div></form>`);
  qs('#ovExpenseCancel').onclick = closeModal;
  qs('#orvynExpenseForm').onsubmit = e => { e.preventDefault(); const o = getOrvyn(); saveOrvyn({ expenses: [...o.expenses, { id: uid(), descricao: qs('#ovExpenseDesc').value.trim(), valor: Number(qs('#ovExpenseValue').value) || 0, data: qs('#ovExpenseDate').value }] }); closeModal(); renderOrvyn(); };
}
