/* Tela: Negociações */

// ---------- NEGOCIAÇÕES (parcerias com colaboradora(s)) ----------
// Aqui você registra, por projeto/cliente, o valor de contratação (pago
// uma vez), a mensalidade (recorrente) e o percentual que a pessoa que te
// ajuda recebe. O valor a receber dela é calculado automaticamente sobre
// cada um dos dois — contratação é comissão única, mensalidade é todo mês.
function comissaoContratacao(n) { return (Number(n.valorContratacao) || 0) * (Number(n.percentual) || 0) / 100; }
function comissaoMensal(n) { return (Number(n.valorMensalidade) || 0) * (Number(n.percentual) || 0) / 100; }
function mesAtualISO() { return todayISO().slice(0, 7); }
function mesAnoLabel(isoMonth) {
  const [y, m] = isoMonth.split('-');
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(Number(y), Number(m) - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}
// a mensalidade "renova" sozinha todo dia 01: comparamos o mês salvo em
// mensalidadePagaMes com o mês atual — se não bater, volta a pendente.
function mensalidadeEstaPagaEsteMes(n) { return n.mensalidadePagaMes === mesAtualISO(); }

function renderNegociacoes() {
  const negociacoes = getNegociacoes();
  const clients = getClients();

  const totalMensal = negociacoes.reduce((sum, n) => sum + comissaoMensal(n), 0);
  const totalContratacaoAberta = negociacoes.filter(n => !n.contratacaoPaga).reduce((sum, n) => sum + comissaoContratacao(n), 0);
  const totalMensalidadePendente = negociacoes.filter(n => Number(n.valorMensalidade) > 0 && !mensalidadeEstaPagaEsteMes(n)).reduce((sum, n) => sum + comissaoMensal(n), 0);
  const colaboradorasAtivas = new Set(negociacoes.map(n => n.colaboradora.trim().toLowerCase())).size;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Negociações</div>
        <div class="view-desc">Projetos em parceria — cliente, contratação, mensalidade e quanto cada colaboradora recebe</div>
      </div>
      <button class="btn btn-primary" id="btnNovaNegociacao">+ Nova negociação</button>
    </div>

    ${negociacoes.length > 0 ? `
      <div class="cards-grid">
        <div class="stat-card">
          <div class="stat-label">Comissão recorrente / mês</div>
          <div class="stat-value">${formatCurrency(totalMensal)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Mensalidades pendentes (${mesAnoLabel(mesAtualISO())})</div>
          <div class="stat-value brick">${formatCurrency(totalMensalidadePendente)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Comissão de contratação em aberto</div>
          <div class="stat-value brick">${formatCurrency(totalContratacaoAberta)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Colaboradoras com projetos</div>
          <div class="stat-value">${colaboradorasAtivas}</div>
        </div>
      </div>
    ` : ''}

    ${negociacoes.length === 0 ? emptyState('Nenhuma negociação registrada', 'Registre um projeto em parceria: escolha o cliente, o valor de contratação, a mensalidade e o percentual que a colaboradora recebe.') : (() => {
      const grupos = new Map();
      negociacoes.forEach(n => {
        const nome = (n.colaboradora || 'Sem nome').trim();
        const chave = nome.toLowerCase();
        if (!grupos.has(chave)) grupos.set(chave, { nome, itens: [] });
        grupos.get(chave).itens.push(n);
      });
      const mesLabel = mesAnoLabel(mesAtualISO());
      return Array.from(grupos.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(g => {
        const recMes = g.itens.reduce((s, n) => s + comissaoMensal(n), 0);
        const pendente =
          g.itens.filter(n => !n.contratacaoPaga).reduce((s, n) => s + comissaoContratacao(n), 0) +
          g.itens.filter(n => Number(n.valorMensalidade) > 0 && !mensalidadeEstaPagaEsteMes(n)).reduce((s, n) => s + comissaoMensal(n), 0);
        return `
        <div class="neg-group">
          <div class="neg-group-head">
            <div>
              <div class="neg-group-name">${escapeHtml(g.nome)}</div>
              <div class="ledger-sub">${g.itens.length} projeto${g.itens.length > 1 ? 's' : ''}</div>
            </div>
            <div class="neg-group-totais">
              <span class="stamp-badge stamp-pausado">${formatCurrency(recMes)}/mês recorrente</span>
              <span class="stamp-badge ${pendente > 0 ? 'stamp-pendente' : 'stamp-pago'}">${pendente > 0 ? formatCurrency(pendente) + ' a pagar agora' : 'tudo em dia'}</span>
            </div>
          </div>
          <div class="ledger">
            ${g.itens.map(n => {
              const cliente = clientById(n.clienteId);
              const temContr = Number(n.valorContratacao) > 0;
              const temMens = Number(n.valorMensalidade) > 0;
              const mensalidadePaga = mensalidadeEstaPagaEsteMes(n);
              return `
              <div class="ledger-row neg-row">
                <div class="neg-client">
                  <div class="ledger-title">${escapeHtml(cliente ? cliente.nome : (n.projeto || 'Cliente removido'))}${!n.clienteId && n.projeto ? ' <span class="avulso-tag">outro projeto</span>' : ''}</div>
                  <div class="ledger-sub">${Number(n.percentual) || 0}% de comissão</div>
                  ${n.observacoes ? `<div class="ledger-sub" style="margin-top:4px;">${escapeHtml(n.observacoes)}</div>` : ''}
                </div>
                <div class="neg-col">
                  <div class="neg-col-label">Contratação (uma vez)</div>
                  ${temContr ? `
                    <div class="neg-col-valor">${formatCurrency(comissaoContratacao(n))} <span class="neg-col-base">de ${formatCurrency(n.valorContratacao)}</span></div>
                    <div class="neg-col-acao">
                      <span class="stamp-badge ${n.contratacaoPaga ? 'stamp-pago' : 'stamp-pendente'}">${n.contratacaoPaga ? 'paga' : 'pendente'}</span>
                      <button class="btn btn-ghost btn-sm" data-toggle-paga-negociacao="${n.id}">${n.contratacaoPaga ? 'Desfazer' : 'Marcar paga'}</button>
                    </div>` : '<div class="neg-col-vazio">—</div>'}
                </div>
                <div class="neg-col">
                  <div class="neg-col-label">Mensalidade (${mesLabel})</div>
                  ${temMens ? `
                    <div class="neg-col-valor">${formatCurrency(comissaoMensal(n))}/mês <span class="neg-col-base">de ${formatCurrency(n.valorMensalidade)}</span></div>
                    <div class="neg-col-acao">
                      <span class="stamp-badge ${mensalidadePaga ? 'stamp-pago' : 'stamp-pendente'}">${mensalidadePaga ? 'paga' : 'pendente'}</span>
                      <button class="btn btn-ghost btn-sm" data-toggle-mensalidade-negociacao="${n.id}">${mensalidadePaga ? 'Desfazer' : 'Marcar paga'}</button>
                    </div>` : '<div class="neg-col-vazio">—</div>'}
                </div>
                <div class="ledger-actions">
                  <button class="btn btn-ghost btn-sm" data-edit-negociacao="${n.id}">Editar</button>
                  <button class="btn btn-danger btn-sm" data-del-negociacao="${n.id}">Excluir</button>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>`;
      }).join('');
    })()}
  `;

  qs('#btnNovaNegociacao').onclick = () => openNegociacaoModal();
  qsa('[data-edit-negociacao]').forEach(b => b.onclick = () => openNegociacaoModal(b.dataset.editNegociacao));
  qsa('[data-toggle-paga-negociacao]').forEach(b => b.onclick = () => {
    const list = getNegociacoes();
    const idx = list.findIndex(n => n.id === b.dataset.togglePagaNegociacao);
    if (idx === -1) return;
    list[idx] = { ...list[idx], contratacaoPaga: !list[idx].contratacaoPaga };
    saveNegociacoes(list);
    renderNegociacoes();
  });
  qsa('[data-toggle-mensalidade-negociacao]').forEach(b => b.onclick = () => {
    const list = getNegociacoes();
    const idx = list.findIndex(n => n.id === b.dataset.toggleMensalidadeNegociacao);
    if (idx === -1) return;
    const jaPaga = mensalidadeEstaPagaEsteMes(list[idx]);
    list[idx] = { ...list[idx], mensalidadePagaMes: jaPaga ? null : mesAtualISO() };
    saveNegociacoes(list);
    renderNegociacoes();
  });
  qsa('[data-del-negociacao]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir esta negociação? Isso não mexe em nada já cadastrado no cliente, só remove o registro da parceria.')) {
      saveNegociacoes(getNegociacoes().filter(n => n.id !== b.dataset.delNegociacao));
      renderNegociacoes();
    }
  });
}

function openNegociacaoModal(id) {
  const editing = id ? getNegociacoes().find(n => n.id === id) : null;
  const clients = getClients();
  const colaboradorasConhecidas = Array.from(new Set(getNegociacoes().map(n => n.colaboradora).filter(Boolean)));

  openModal(`
    <div class="modal-title">${editing ? 'Editar negociação' : 'Nova negociação'}</div>
    <form id="negociacaoForm">
      <div class="field">
        <label class="field-label">Cliente</label>
        <select class="input" id="ngCliente">
          ${clients.map(c => `<option value="${c.id}" ${editing && editing.clienteId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
          <option value="" ${editing && !editing.clienteId ? 'selected' : ''}>— Outro projeto (sem cliente cadastrado) —</option>
        </select>
      </div>
      <div class="field" id="ngProjetoField" style="display:none;">
        <label class="field-label">Nome do projeto</label>
        <input class="input" id="ngProjeto" placeholder="Ex.: Site da loja X" value="${editing ? escapeHtml(editing.projeto || '') : ''}">
      </div>
      <div class="field">
        <label class="field-label">Colaboradora</label>
        <input class="input" id="ngColaboradora" list="ngColaboradorasList" required placeholder="Nome de quem vai receber a comissão" value="${editing ? escapeHtml(editing.colaboradora) : ''}">
        <datalist id="ngColaboradorasList">
          ${colaboradorasConhecidas.map(nome => `<option value="${escapeHtml(nome)}">`).join('')}
        </datalist>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor de contratação (R$)</label>
          <input class="input" type="number" min="0" step="0.01" id="ngContratacao" value="${editing ? editing.valorContratacao : ''}" placeholder="Pago uma vez só">
        </div>
        <div class="field">
          <label class="field-label">Mensalidade (R$)</label>
          <input class="input" type="number" min="0" step="0.01" id="ngMensalidade" value="${editing ? editing.valorMensalidade : ''}" placeholder="Cobrado todo mês">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Percentual da colaboradora (%)</label>
        <input class="input" type="number" min="0" max="100" step="0.1" id="ngPercentual" required value="${editing ? editing.percentual : ''}">
      </div>
      <div class="field" id="ngPreview" style="font-size:13px; color:var(--ink-soft);"></div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="ngObservacoes" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.observacoes || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelNegociacao">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>
  `);

  const atualizarPreview = () => {
    const contratacao = Number(qs('#ngContratacao').value) || 0;
    const mensalidade = Number(qs('#ngMensalidade').value) || 0;
    const percentual = Number(qs('#ngPercentual').value) || 0;
    qs('#ngPreview').textContent =
      `Ela recebe ${formatCurrency(contratacao * percentual / 100)} na contratação (uma vez) e ${formatCurrency(mensalidade * percentual / 100)}/mês enquanto a mensalidade continuar.`;
  };
  ['ngContratacao', 'ngMensalidade', 'ngPercentual'].forEach(idInput => qs('#' + idInput).addEventListener('input', atualizarPreview));
  atualizarPreview();
  const syncProjeto = () => { qs('#ngProjetoField').style.display = qs('#ngCliente').value === '' ? '' : 'none'; };
  qs('#ngCliente').addEventListener('change', syncProjeto);
  syncProjeto();

  qs('#btnCancelNegociacao').onclick = closeModal;
  qs('#negociacaoForm').onsubmit = (e) => {
    e.preventDefault();
    const data = {
      clienteId: qs('#ngCliente').value,
      projeto: qs('#ngCliente').value === '' ? qs('#ngProjeto').value.trim() : '',
      colaboradora: qs('#ngColaboradora').value.trim(),
      valorContratacao: Number(qs('#ngContratacao').value) || 0,
      valorMensalidade: Number(qs('#ngMensalidade').value) || 0,
      percentual: Number(qs('#ngPercentual').value) || 0,
      observacoes: qs('#ngObservacoes').value.trim()
    };
    if (!data.colaboradora) return;
    if (!data.clienteId && !data.projeto) { avisar('Informe o nome do projeto.'); return; }
    const negociacoes = getNegociacoes();
    if (editing) {
      const idx = negociacoes.findIndex(n => n.id === editing.id);
      negociacoes[idx] = { ...editing, ...data };
    } else {
      negociacoes.push({ id: uid(), contratacaoPaga: false, mensalidadePagaMes: null, ...data });
    }
    saveNegociacoes(negociacoes);
    closeModal();
    renderNegociacoes();
  };
}
