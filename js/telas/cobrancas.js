/* Tela: Cobranças */

// ---------- COBRANÇAS ----------
let _cobFiltro = { busca: '', status: 'todas', mes: '', carteira: 'todas' };

// abre a tela já filtrada (usado pelo Painel)
function abrirCobrancas(filtro) {
  _cobFiltro = { busca: '', status: 'todas', mes: '', carteira: 'todas', ...filtro };
  navigate('cobrancas');
}

function renderCobrancas() {
  const charges = getCharges().slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const f = _cobFiltro;
  const contar = st => charges.filter(c => chargeStatus(c) === st).length;
  const nFaltando = charges.filter(c => chargeFaltaDados(c).length).length;
  const chips = [['todas', 'Todas', charges.length], ['atrasado', 'Atrasadas', contar('atrasado')], ['pendente', 'A vencer', contar('pendente')],
    ['faltando', 'Falta boleto/link', nFaltando], ['pago', 'Pagas', contar('pago')]].filter(([id, , n]) => id !== 'faltando' || n > 0 || f.status === 'faltando');

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Cobranças</div>
        <div class="view-desc">Cobranças de clientes e vendas avulsas</div>
      </div>
      <div class="tab-actions">
        <button class="btn btn-ghost" id="btnVerRecorrencias">Recorrências (${getClients().filter(c => c.recorrente).length})</button>
        <button class="btn btn-primary" id="btnNovaCobranca">+ Nova cobrança</button>
      </div>
    </div>
    ${charges.length === 0 ? emptyState('Nenhuma cobrança lançada', 'Clique em "Nova cobrança" para começar.') : `
      <div class="rec-chips cob-chips" role="group" aria-label="Situação">
        ${chips.map(([id, nome, n]) => `<button type="button" class="rec-chip ${f.status === id ? 'ativo' : ''}" aria-pressed="${f.status === id}" data-cob-status="${id}">${nome} (${n})</button>`).join('')}
      </div>
      <div class="filter-bar">
        <input class="input filter-search" id="cobBusca" type="search" aria-label="Buscar cobrança" placeholder="Buscar por cliente ou descrição" value="${escapeHtml(f.busca)}">
        <input class="input filter-select" id="cobMes" type="month" aria-label="Mês de vencimento" title="Mês de vencimento" value="${f.mes}">
        <select class="input filter-select" id="cobCarteira" aria-label="Carteira">
          <option value="todas" ${f.carteira === 'todas' ? 'selected' : ''}>Todas as carteiras</option>
          <option value="pessoal" ${f.carteira === 'pessoal' ? 'selected' : ''}>Dalton Neres Developer</option>
          <option value="orvyn" ${f.carteira === 'orvyn' ? 'selected' : ''}>ORVYN</option>
        </select>
        <button type="button" class="btn btn-ghost" id="cobLimpar">Limpar filtros</button>
      </div>
      <div id="cobLista"></div>`}
  `;

  qs('#btnNovaCobranca').onclick = () => openChargeModal();
  qs('#btnVerRecorrencias').onclick = () => navigate('recorrencias');
  if (!charges.length) return;

  function pintarLista() {
    const termos = semAcento(f.busca.trim()).split(/\s+/).filter(Boolean);
    const filtrando = !!(termos.length || f.mes || f.carteira !== 'todas' || f.status !== 'todas');
    const lista = charges.filter(c => {
      if (f.status === 'faltando' ? !chargeFaltaDados(c).length : f.status !== 'todas' && chargeStatus(c) !== f.status) return false;
      if (f.mes && (c.vencimento || '').slice(0, 7) !== f.mes) return false;
      if (f.carteira !== 'todas' && carteiraDaCobranca(c) !== f.carteira) return false;
      const alvo = semAcento(nomeDaCobranca(c) + ' ' + (c.descricao || ''));
      return termos.every(t => alvo.includes(t));
    });
    const emAberto = lista.filter(c => chargeStatus(c) !== 'pago');
    qs('#cobLimpar').classList.toggle('hidden', !filtrando);
    qs('#cobLista').innerHTML = !lista.length
      ? emptyState('Nenhuma cobrança encontrada', 'Mude ou limpe os filtros para ver as outras.')
      : `<div class="lista-resumo">${emAberto.length ? `<strong>${formatCurrency(somaValores(emAberto))}</strong> em ${emAberto.length} cobrança${emAberto.length === 1 ? '' : 's'} em aberto` : `${lista.length} cobrança${lista.length === 1 ? '' : 's'} paga${lista.length === 1 ? '' : 's'}`}</div>` +
        renderChargesComPagas(lista, { compact: false, abrirPagas: filtrando, soPagas: f.status === 'pago' });
    bindChargeActions();
  }
  qsa('[data-cob-status]').forEach(b => b.onclick = () => { f.status = b.dataset.cobStatus; renderCobrancas(); });
  qs('#cobBusca').oninput = e => { f.busca = e.target.value; pintarLista(); };
  qs('#cobMes').onchange = e => { f.mes = e.target.value; pintarLista(); };
  qs('#cobCarteira').onchange = e => { f.carteira = e.target.value; pintarLista(); };
  qs('#cobLimpar').onclick = () => abrirCobrancas({});
  pintarLista();
}

// Separa as cobranças: em aberto ficam à vista; as pagas "descem" pra uma
// seção recolhida no fim da lista (ainda dá pra abrir, buscar, ver recibo etc.).
function renderChargesComPagas(charges, opts = {}) {
  const abertas = charges.filter(c => chargeStatus(c) !== 'pago')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const pagas = charges.filter(c => chargeStatus(c) === 'pago')
    .sort((a, b) => (b.dataPagamento || b.vencimento).localeCompare(a.dataPagamento || a.vencimento));
  const totalPagas = pagas.reduce((sum, c) => sum + Number(c.valor || 0), 0);

  const blocoAbertas = opts.soPagas || (!abertas.length && opts.abrirPagas) ? '' : abertas.length
    ? renderChargeLedger(abertas, opts)
    : emptyState('Tudo em dia', 'Nenhuma cobrança em aberto.');

  const blocoPagas = pagas.length ? `
    <details class="pagas-box" ${opts.abrirPagas ? 'open' : ''}>
      <summary>Cobranças pagas (${pagas.length}) · ${formatCurrency(totalPagas)}</summary>
      <input type="search" class="input pagas-busca" placeholder="Buscar nas pagas (cliente, descrição...)">
      <div class="pagas-lista">${renderChargeLedger(pagas, opts)}</div>
    </details>` : '';

  return blocoAbertas + blocoPagas;
}

function renderChargeLedger(charges, opts = {}) {
  if (charges.length === 0) return emptyState('Nada por aqui', 'Nenhuma cobrança encontrada.');
  return `
    <div class="ledger">
      ${charges.map(c => {
        const client = c.clientId ? clientById(c.clientId) : null;
        const nomeExibicao = client ? client.nome : (c.avulsoNome || 'Cliente removido');
        const temContato = !!(client || (c.avulsoTelefone && c.avulsoTelefone.length >= 10));
        const status = chargeStatus(c);
        const stampClass = { pago: 'stamp-pago', pendente: 'stamp-pendente', atrasado: 'stamp-atrasado' }[status];
        const stampLabel = c.isenta ? 'Isenta' : { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado' }[status];
        const podeIsentar = status !== 'pago' && c.tipo === 'mensalidade' && client && (Number(client.isencoesDisponiveis) || 0) > 0;
        return `
        <div class="ledger-row">
          <div class="ledger-main">
            <div class="ledger-title">${escapeHtml(nomeExibicao)}${!client && c.avulsoNome ? ' <span class="avulso-tag">avulsa</span>' : ''}${c.recorrente ? ' <span class="avulso-tag">mensal</span>' : ''}${['contratacao_inicial', 'contratacao_final'].includes(c.tipoCobranca) ? ` <span class="avulso-tag">${TIPOS_COBRANCA_ROTULO[c.tipoCobranca]}</span>` : ''}${chargeFaltaDados(c).length ? ` <span class="avulso-tag" data-alerta>falta ${chargeFaltaDados(c).map(k => FALTA_LABEL[k]).join(' e ')}</span>` : ''}</div>
            <div class="ledger-sub">${escapeHtml(c.descricao)} · vence ${formatDateBR(c.vencimento)}${status === 'pago' && c.formaPagamentoUsada ? ' · pago via ' + formaPagamentoLabel(c.formaPagamentoUsada) : ''}</div>
          </div>
          <span class="stamp-badge ${stampClass}">${stampLabel}</span>
          <div class="ledger-value ${opts.compact ? 'dashboard-money-value' : ''}">${formatCurrency(c.valor)}</div>
          <div class="ledger-actions">
            ${status !== 'pago' && !c.isenta && (c.formasPagamento || []).some(f => f === 'boleto' || f === 'cartao') ? `<button class="btn btn-ghost btn-sm" data-dados-charge="${c.id}">${(c.formasPagamento || []).includes('boleto') && (c.formasPagamento || []).includes('cartao') ? 'Boleto/cartão' : (c.formasPagamento || []).includes('boleto') ? 'Boleto' : 'Link do cartão'}</button>` : ''}
            ${(status !== 'pago' || c.isenta) && temContato ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${c.id}">${c.enviadaEm ? '✓ Enviada' : 'Enviar'}</button>` : ''}
            ${status !== 'pago' ? `<button class="btn btn-ghost btn-sm" data-pay-charge="${c.id}">Marcar pago</button>` : ''}
            ${podeIsentar ? `<button class="btn btn-ghost btn-sm" data-isentar-charge="${c.id}">Isentar</button>` : ''}
            ${status === 'pago' && !c.isenta ? `<button class="btn btn-ghost btn-sm" data-recibo-charge="${c.id}">Recibo</button>` : ''}
            ${status === 'pago' && !c.isenta && temContato ? `<button class="btn btn-whatsapp btn-sm" data-send-recibo="${c.id}">Enviar recibo</button>` : ''}
            ${status === 'pago' && !c.isenta && c.comprovanteLink ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(c.comprovanteLink)}" target="_blank" rel="noopener">Comprovante</a>` : ''}
            ${status === 'pago' && !c.isenta && !c.comprovanteLink ? `<button class="btn btn-ghost btn-sm" data-add-comprovante="${c.id}">+ Comprovante</button>` : ''}
            ${!opts.compact ? `<button class="btn btn-danger btn-sm" data-del-charge="${c.id}">Excluir</button>` : ''}
          </div>
        </div>`;
      }).join('')}
    </div>
  `;
}

function bindChargeActions() {
  qsa('.pagas-busca').forEach(inp => inp.oninput = () => {
    const termo = inp.value.trim().toLowerCase();
    inp.parentElement.querySelectorAll('.ledger-row').forEach(row => {
      row.style.display = row.textContent.toLowerCase().includes(termo) ? '' : 'none';
    });
  });
  qsa('[data-dados-charge]').forEach(b => b.onclick = () => openDadosPagamentoModal(b.dataset.dadosCharge));
  qsa('[data-send-charge]').forEach(b => b.onclick = () => openWhatsappModal(b.dataset.sendCharge));
  qsa('[data-pay-charge]').forEach(b => b.onclick = () => openMarkPaidModal(b.dataset.payCharge));
  qsa('[data-isentar-charge]').forEach(b => b.onclick = () => isentarCobranca(b.dataset.isentarCharge));
  qsa('[data-add-comprovante]').forEach(b => b.onclick = () => openComprovanteModal(b.dataset.addComprovante));
  qsa('[data-recibo-charge]').forEach(b => b.onclick = () => gerarReciboPDF(b.dataset.reciboCharge));
  qsa('[data-send-recibo]').forEach(b => b.onclick = () => openReciboWhatsappModal(b.dataset.sendRecibo));
  qsa('[data-del-charge]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir esta cobrança?')) {
      const removida = getCharges().find(c => c.id === b.dataset.delCharge);
      saveCharges(getCharges().filter(c => c.id !== b.dataset.delCharge));
      atualizarTela();
      if (removida) avisarExclusao('Cobrança excluída.', () => saveCharges([...getCharges(), removida]));
    }
  });
}

function formaPagamentoLabel(valor) {
  const labels = {
    pix: 'PIX', PIX: 'PIX',
    cartao_credito: 'Cartão de crédito',
    cartao_debito: 'Cartão de débito',
    boleto: 'Boleto bancário',
    dinheiro: 'Dinheiro',
    transferencia: 'Transferência bancária',
    outro: 'Outro'
  };
  return labels[valor] || valor || '';
}

// Anexa (ou corrige) o boleto / link do cartão de uma cobrança já criada —
// é o que você faz todo mês nas mensalidades de boleto e cartão.
function openDadosPagamentoModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) return;
  const f = charge.formasPagamento || [];
  const client = charge.clientId ? clientById(charge.clientId) : null;
  openModal(`
    <div class="modal-title">Dados de pagamento — ${escapeHtml(client ? client.nome : (charge.avulsoNome || ''))}</div>
    <p class="view-desc" style="margin:-8px 0 14px;">${escapeHtml(charge.descricao)} · ${formatCurrency(charge.valor)}</p>
    ${f.includes('boleto') ? `
    <div class="field">
      <label class="field-label">🧾 Link do boleto</label>
      <input class="input" id="dpBoletoLink" placeholder="https://..." value="${escapeHtml(charge.boletoLink || '')}">
    </div>
    <div class="field">
      <label class="field-label">🔢 Código de barras / linha digitável</label>
      <input class="input" id="dpBoletoCodigo" value="${escapeHtml(charge.boletoCodigo || '')}">
    </div>` : ''}
    ${f.includes('cartao') ? `
    <div class="field">
      <label class="field-label">💳 Link para pagar no cartão</label>
      <input class="input" id="dpCartaoLink" placeholder="https://..." value="${escapeHtml(charge.linkPagamentoCartao || '')}">
    </div>` : ''}
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="btnDpCancelar">Cancelar</button>
      <button type="button" class="btn btn-primary" id="btnDpSalvar">Salvar</button>
    </div>
  `);
  qs('#btnDpCancelar').onclick = closeModal;
  const normLink = (v) => { v = (v || '').trim(); return v && !/^https?:\/\//i.test(v) ? 'https://' + v : v; };
  qs('#btnDpSalvar').onclick = () => {
    const charges = getCharges();
    const idx = charges.findIndex(c => c.id === chargeId);
    if (idx < 0) return;
    if (qs('#dpBoletoLink')) {
      charges[idx].boletoLink = normLink(qs('#dpBoletoLink').value) || null;
      charges[idx].boletoCodigo = qs('#dpBoletoCodigo').value.trim() || null;
    }
    if (qs('#dpCartaoLink')) charges[idx].linkPagamentoCartao = normLink(qs('#dpCartaoLink').value) || null;
    saveCharges(charges);
    closeModal();
    atualizarTela();
  };
}

function openMarkPaidModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  const aceitas = (charge && charge.formasPagamento) || [];
  // Sugere primeiro a(s) forma(s) que foram marcadas como aceitas nessa
  // cobrança, mas sempre deixa trocar — o cliente pode ter pago diferente
  // do combinado.
  const opcoes = [
    { valor: 'pix', label: 'PIX' },
    { valor: 'cartao_credito', label: 'Cartão de crédito' },
    { valor: 'cartao_debito', label: 'Cartão de débito' },
    { valor: 'boleto', label: 'Boleto bancário' },
    { valor: 'dinheiro', label: 'Dinheiro' },
    { valor: 'transferencia', label: 'Transferência bancária' },
    { valor: 'outro', label: 'Outro' }
  ];
  const sugerida = aceitas.includes('pix') ? 'pix'
    : aceitas.includes('cartao') ? 'cartao_credito'
    : aceitas.includes('boleto') ? 'boleto'
    : aceitas.includes('dinheiro') ? 'dinheiro'
    : 'pix';

  openModal(`
    <div class="modal-title">Marcar como pago</div>
    <div class="field">
      <label class="field-label">Forma de pagamento usada</label>
      <select class="input" id="mpForma">
        ${opcoes.map(o => `<option value="${o.valor}" ${o.valor === sugerida ? 'selected' : ''}>${o.label}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Data do pagamento</label>
      <input class="input" type="date" id="mpData" value="${todayISO()}">
    </div>
    <div class="field">
      <label class="field-label">Link do comprovante (opcional)</label>
      <input class="input" type="url" id="mpComprovante" placeholder="Ex: print do comprovante no Google Drive/Fotos">
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="btnCancelPago">Cancelar</button>
      <button type="button" class="btn btn-primary" id="btnConfirmPago">Confirmar</button>
    </div>
  `);
  qs('#btnCancelPago').onclick = closeModal;
  qs('#btnConfirmPago').onclick = () => {
    let link = qs('#mpComprovante').value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const charges = getCharges();
    const idx = charges.findIndex(c => c.id === chargeId);
    if (idx < 0) { closeModal(); avisar('Essa cobrança não existe mais.'); return; }
    charges[idx].status = 'pago';
    charges[idx].dataPagamento = qs('#mpData').value || todayISO();
    charges[idx].comprovanteLink = link || null;
    charges[idx].formaPagamentoUsada = qs('#mpForma').value;
    saveCharges(charges);
    const premiado = concederIsencaoPorIndicacao(charges[idx]);
    closeModal();
    if (premiado) avisar(`🎁 ${premiado} ganhou 1 mensalidade isenta por essa indicação! Ela será usada na próxima mensalidade recorrente dele(a) — ou use o botão "Isentar" numa mensalidade em aberto.`);
    const cliPago = charges[idx].clientId ? clientById(charges[idx].clientId) : null;
    if (charges[idx].recorrente && cliPago && formaRecorrenciaDoCliente(cliPago) !== 'pix') {
      const oque = formaRecorrenciaDoCliente(cliPago) === 'boleto' ? 'o boleto' : 'o link do cartão';
      avisar(`✅ Pago! Agora é a hora de gerar ${oque} da próxima mensalidade de ${cliPago.nome}. Quando ela for lançada, vai aparecer em Cobranças com o aviso "falta ${oque.replace('o ', '')}" e o botão pra anexar.`);
    }
    atualizarTela();
  };
}

function openComprovanteModal(chargeId) {
  openModal(`
    <div class="modal-title">Adicionar comprovante</div>
    <p class="view-desc" style="margin:-8px 0 14px;">Cole o link de onde o print/nota está salvo (Google Drive, Google Fotos, Dropbox...).</p>
    <div class="field">
      <label class="field-label">Link do comprovante</label>
      <input class="input" type="url" id="cpLink" required>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="btnCancelComprovante">Cancelar</button>
      <button type="button" class="btn btn-primary" id="btnSalvarComprovante">Salvar</button>
    </div>
  `);
  qs('#btnCancelComprovante').onclick = closeModal;
  qs('#btnSalvarComprovante').onclick = () => {
    let link = qs('#cpLink').value.trim();
    if (!link) { avisar('Cole o link do comprovante.'); return; }
    if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
    const charges = getCharges();
    const idx = charges.findIndex(c => c.id === chargeId);
    charges[idx].comprovanteLink = link;
    saveCharges(charges);
    closeModal();
    atualizarTela();
  };
}

function openChargeModal(presets, onSaved) {
  presets = presets || {};
  const clients = getClients();
  const temClientes = clients.length > 0;
  const modoAvulso = presets.avulso || !temClientes;

  openModal(`
    <div class="modal-title">Nova cobrança</div>
    <form id="chargeForm">
      ${temClientes ? `
        <div class="field">
          <label class="field-label">Cobrar de</label>
          <select class="input" id="chTipo">
            <option value="cliente" ${!modoAvulso ? 'selected' : ''}>Cliente cadastrado</option>
            <option value="avulso" ${modoAvulso ? 'selected' : ''}>Venda avulsa (não é cliente fixo)</option>
          </select>
        </div>
      ` : `<p class="view-desc" style="margin:-4px 0 14px;">Você ainda não tem clientes cadastrados — essa cobrança vai ser uma venda avulsa.</p>`}

      <div class="field" id="chClienteRow" style="${modoAvulso ? 'display:none;' : ''}">
        <label class="field-label">Cliente</label>
        <select class="input" id="chCliente" ${modoAvulso ? '' : 'required'}>
          ${clients.map(c => `<option value="${c.id}" ${presets.clientId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
        <div id="chPlanoHint" style="margin-top:8px;"></div>
      </div>

      <div class="field-row" id="chAvulsoRow" style="${modoAvulso ? '' : 'display:none;'}">
        <div class="field">
          <label class="field-label">Nome</label>
          <input class="input" id="chAvulsoNome" ${modoAvulso ? 'required' : ''} placeholder="Ex: vizinho, familiar...">
        </div>
        <div class="field">
          <label class="field-label">WhatsApp (opcional)</label>
          <input class="input" id="chAvulsoTelefone" placeholder="Só se quiser poder enviar a cobrança">
        </div>
      </div>

      <div class="field">
        <label class="field-label">Tipo da cobrança</label>
        <select class="input" id="chTipoCobranca">
          <option value="unica" ${!presets.tipo && !presets.tipoCobranca ? 'selected' : ''}>Cobrança única (avulsa)</option>
          <option value="mensalidade" ${presets.tipo === 'mensalidade' ? 'selected' : ''}>Mensalidade (só este mês)</option>
          <option value="mensalidade_recorrente">Mensalidade recorrente (repete todo mês)</option>
          <option value="contratacao_inicial" ${presets.tipoCobranca === 'contratacao_inicial' ? 'selected' : ''}>Contratação inicial (50%)</option>
          <option value="contratacao_final" ${presets.tipoCobranca === 'contratacao_final' ? 'selected' : ''}>Contratação final (50%)</option>
        </select>
        <div class="view-desc" id="chTipoCobrancaNote" style="margin-top:4px;"></div>
      </div>

      <div class="field">
        <label class="field-label">Descrição</label>
        <input class="input" id="chDescricao" placeholder="Ex: Mensalidade de agosto" required value="${presets.descricao ? escapeHtml(presets.descricao) : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor (R$)</label>
          <input class="input" id="chValor" type="number" min="0" step="0.01" required value="${presets.valor != null ? presets.valor.toFixed(2) : ''}">
        </div>
        <div class="field">
          <label class="field-label">Vencimento</label>
          <input class="input" id="chVencimento" type="date" required value="${todayISO()}">
        </div>
      </div>

      <div class="field" id="chRecRow" style="display:none;">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer;">
          <input type="checkbox" id="chRecorrente">
          <span>🔁 Repetir todo mês</span>
        </label>
        <div class="view-desc" id="chRecNote" style="margin-top:4px;"></div>
      </div>

      <div class="field">
        <label class="field-label">Formas de pagamento aceitas nesta cobrança</label>
        <div class="payment-check-group">
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagPix" ${getSettings().pix ? 'checked' : ''}>
            <span>Pix ${getSettings().pix ? '' : '<span class="quick-calc-result" style="color:var(--ink-soft); display:inline;">(cadastre sua chave Pix em Configurações)</span>'}</span>
          </label>
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagCartao">
            <span>Cartão de crédito/débito</span>
          </label>
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagBoleto">
            <span>Boleto</span>
          </label>
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagDinheiro">
            <span>Dinheiro</span>
          </label>
        </div>
      </div>

      <div class="field-row hidden" id="chCartaoLinkRow">
        <div class="field">
          <label class="field-label">Link de pagamento (cartão) — opcional</label>
          <input class="input" id="chCartaoLink" type="url" placeholder="Ex: link do Mercado Pago, PagSeguro, Stripe...">
        </div>
      </div>

      <div class="field-row hidden" id="chBoletoFieldsRow">
        <div class="field">
          <label class="field-label">Link do boleto — opcional</label>
          <input class="input" id="chBoletoLink" type="url" placeholder="Link pra abrir/baixar o boleto">
        </div>
        <div class="field">
          <label class="field-label">Código de barras / linha digitável — opcional</label>
          <input class="input" id="chBoletoCodigo" placeholder="Cole aqui a linha digitável">
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelCharge">Cancelar</button>
        <button type="submit" class="btn btn-primary">Lançar cobrança</button>
      </div>
    </form>
  `);

  const TIPO_COBRANCA_NOTAS = {
    unica: 'Cobrança de uma vez só. A mensagem sai sem o aviso de bloqueio do sistema.',
    mensalidade: 'Cobra só este mês, sem repetir. A mensagem leva o aviso de bloqueio do sistema.',
    mensalidade_recorrente: 'As próximas cobranças serão lançadas sozinhas todo mês, com este valor e no mesmo dia do vencimento, a partir do mês que vem. A mensagem leva o aviso de bloqueio do sistema.',
    contratacao_inicial: 'Parcela única da contratação. A mensagem sai sem o aviso de bloqueio do sistema.',
    contratacao_final: 'Parcela única da contratação. A mensagem sai sem o aviso de bloqueio do sistema.'
  };
  const DESC_AUTO_TIPO = { contratacao_inicial: 'Contratação inicial (50%)', contratacao_final: 'Contratação final (50%)' };

  // O tipo escolhido manda em tudo: liga/desliga a recorrência e define a mensagem.
  function atualizarRecorrenciaUI() {
    const sel = qs('#chTipoCobranca'), box = qs('#chRecorrente');
    if (!sel || !box) return;
    const avulso = temClientes ? qs('#chTipo').value === 'avulso' : true;
    const cli = avulso ? null : clientById(qs('#chCliente').value);
    const jaRecorrente = !!(cli && cli.recorrente);
    const optRec = sel.querySelector('option[value="mensalidade_recorrente"]');
    const parado = !!cli && situacaoCliente(cli) !== 'ativo';
    optRec.disabled = avulso || jaRecorrente || parado;
    if (optRec.disabled && sel.value === 'mensalidade_recorrente') sel.value = 'mensalidade';
    box.checked = sel.value === 'mensalidade_recorrente';
    let nota = TIPO_COBRANCA_NOTAS[sel.value] || '';
    if (jaRecorrente) nota = `Este cliente já tem mensalidade automática (${formatCurrency(cli.valorPlano)}, vence todo dia ${diaVencimentoValido(cli.diaVencimento)}), então "recorrente" fica indisponível. ` + nota;
    else if (parado) nota = 'Este cliente está pausado ou cancelado, então "recorrente" fica indisponível. ' + nota;
    else if (avulso) nota = 'Venda avulsa não tem mensalidade recorrente. ' + nota;
    qs('#chTipoCobrancaNote').textContent = nota;
  }

  function atualizarHintPlano() {
    atualizarRecorrenciaUI();
    const cliPix = qs('#chCliente') ? clientById(qs('#chCliente').value) : null;
    const hintEl = qs('#chPlanoHint');
    if (!hintEl) return;
    const clienteSelect = qs('#chCliente');
    const client = clienteSelect ? clientById(clienteSelect.value) : null;
    if (client && client.valorPlano != null) {
      hintEl.innerHTML = `<button type="button" class="btn btn-ghost btn-sm" id="btnUsarPlano">📋 Usar mensalidade do plano${client.plano ? ' — ' + escapeHtml(client.plano) : ''} (${formatCurrency(client.valorPlano)})</button>`;
      qs('#btnUsarPlano').onclick = () => {
        qs('#chDescricao').value = `Mensalidade${client.plano ? ' — ' + client.plano : ''}`;
        qs('#chValor').value = client.valorPlano.toFixed(2);
      };
    } else {
      hintEl.innerHTML = '';
    }
  }
  if (!modoAvulso) atualizarHintPlano(); else atualizarRecorrenciaUI();
  if (temClientes && !modoAvulso) qs('#chCliente').onchange = atualizarHintPlano;

  if (temClientes) {
    qs('#chTipo').onchange = () => {
      const avulso = qs('#chTipo').value === 'avulso';
      qs('#chClienteRow').style.display = avulso ? 'none' : '';
      qs('#chAvulsoRow').style.display = avulso ? '' : 'none';
      qs('#chCliente').required = !avulso;
      qs('#chAvulsoNome').required = avulso;
      if (!avulso) { qs('#chCliente').onchange = atualizarHintPlano; atualizarHintPlano(); }
      atualizarRecorrenciaUI();
    };
  }

  qs('#btnCancelCharge').onclick = closeModal;

  qs('#chTipoCobranca').onchange = () => {
    const v = qs('#chTipoCobranca').value;
    const d = qs('#chDescricao'), autos = Object.values(DESC_AUTO_TIPO);
    if (DESC_AUTO_TIPO[v] && (!d.value.trim() || autos.includes(d.value.trim()))) d.value = DESC_AUTO_TIPO[v];
    else if (!DESC_AUTO_TIPO[v] && autos.includes(d.value.trim())) d.value = '';
    atualizarRecorrenciaUI();
  };
  if (presets.tipoCobranca && DESC_AUTO_TIPO[presets.tipoCobranca] && !qs('#chDescricao').value) qs('#chDescricao').value = DESC_AUTO_TIPO[presets.tipoCobranca];

  qs('#chPagCartao').onchange = () => {
    qs('#chCartaoLinkRow').classList.toggle('hidden', !qs('#chPagCartao').checked);
  };
  qs('#chPagBoleto').onchange = () => {
    qs('#chBoletoFieldsRow').classList.toggle('hidden', !qs('#chPagBoleto').checked);
  };

  qs('#chargeForm').onsubmit = (e) => {
    e.preventDefault();
    const tipo = temClientes ? qs('#chTipo').value : 'avulso';
    let extra;
    if (tipo === 'avulso') {
      const avulsoNome = qs('#chAvulsoNome').value.trim();
      if (!avulsoNome) { avisar('Digite o nome da pessoa.'); return; }
      const avulsoTelefoneDigits = onlyDigits(qs('#chAvulsoTelefone').value);
      extra = { clientId: null, avulsoNome, avulsoTelefone: avulsoTelefoneDigits || null };
    } else {
      const clientId = qs('#chCliente').value;
      if (!clientId) { avisar('Selecione um cliente.'); return; }
      extra = { clientId, avulsoNome: null, avulsoTelefone: null };
    }

    const formasPagamento = [];
    if (qs('#chPagPix').checked) formasPagamento.push('pix');
    if (qs('#chPagCartao').checked) formasPagamento.push('cartao');
    if (qs('#chPagBoleto').checked) formasPagamento.push('boleto');
    if (qs('#chPagDinheiro').checked) formasPagamento.push('dinheiro');

    let cartaoLink = qs('#chCartaoLink').value.trim();
    if (cartaoLink && !/^https?:\/\//i.test(cartaoLink)) cartaoLink = 'https://' + cartaoLink;
    let boletoLink = qs('#chBoletoLink').value.trim();
    if (boletoLink && !/^https?:\/\//i.test(boletoLink)) boletoLink = 'https://' + boletoLink;
    const boletoCodigo = qs('#chBoletoCodigo').value.trim();

    const charges = getCharges();
    const descricao = qs('#chDescricao').value.trim();
    const valor = Number(qs('#chValor').value);
    const vencimento = qs('#chVencimento').value;

    // 🔁 Repetir todo mês: liga a recorrência no cliente e já registra esta
    // cobrança como a mensalidade do mês, pra não duplicar com a automática.
    let recExtra = {};
    const querRecorrer = tipo !== 'avulso' && qs('#chRecorrente') && qs('#chRecorrente').checked;
    if (querRecorrer) {
      if (!(valor > 0)) { avisar('Pra repetir todo mês, informe um valor maior que zero.'); return; }
      const cli = clientById(extra.clientId);
      const mesVenc = vencimento.slice(0, 7);
      const mesHoje = todayISO().slice(0, 7);
      const base = mesVenc > mesHoje ? mesVenc : mesHoje;
      const diaVenc = diaVencimentoValido(Number(vencimento.slice(8, 10)));
      saveClients(getClients().map(x => x.id === cli.id ? {
        ...x,
        recorrente: true,
        formaPagamentoRecorrente: formasPagamento.includes('pix') ? 'pix' : formasPagamento.includes('boleto') ? 'boleto' : formasPagamento.includes('cartao') ? 'cartao' : formaRecorrenciaDoCliente(x),
        valorPlano: valor,
        plano: x.plano || descricao,
        diaVencimento: diaVenc,
        recorrenciaInicio: proximoMesISO(base),
        recorrenciaUltimoMes: base
      } : x));
      const idRec = `rec-${cli.id}-${mesVenc}`;
      recExtra = {
        tipo: 'mensalidade', competencia: mesVenc, recorrente: true,
        ...(charges.some(ch => ch.id === idRec) ? {} : { id: idRec })
      };
    }

    charges.push({
      id: uid(),
      ...extra,
      descricao,
      valor,
      vencimento,
      status: 'pendente',
      dataPagamento: null,
      createdAt: todayISO(),
      ...(presets.tipo ? { tipo: presets.tipo } : {}),
      ...recExtra,
      tipoCobranca: qs('#chTipoCobranca').value,
      formasPagamento,
      linkPagamentoCartao: cartaoLink || null,
      boletoLink: boletoLink || null,
      boletoCodigo: boletoCodigo || null
    });
    saveCharges(charges);
    closeModal();
    if (onSaved) onSaved(); else atualizarTela();
  };
}
