/* Tela: Serviços e orçamentos */

// ---------- SERVIÇOS, MENSALIDADES E ORÇAMENTOS (tela única com abas) ----------
function renderServicos() {
  const servicos = getServicos();
  const planos = getMensalidades();
  const recorrentes = getClients().filter(c => c.recorrente);
  const receitaMensal = recorrentes.reduce((sum, c) => sum + (Number(c.valorPlano) || 0), 0);
  const orcAbertos = getOrcamentos().filter(o => ['nao_enviado', 'enviado', 'aguardando_retorno'].includes(o.status || 'nao_enviado')).length;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Serviços</div>
        <div class="view-desc">Catálogo, planos de suporte recorrentes e orçamentos — tudo num lugar só</div>
      </div>
    </div>

    <div class="cards-grid">
      <div class="stat-card">
        <div class="stat-label">Serviços no catálogo</div>
        <div class="stat-value">${servicos.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Planos de mensalidade</div>
        <div class="stat-value">${planos.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Recorrente / mês</div>
        <div class="stat-value emerald">${formatCurrency(receitaMensal)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Orçamentos em aberto</div>
        <div class="stat-value amber">${orcAbertos}</div>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button class="tab-btn ${_servicosTab === 'catalogo' ? 'active' : ''}" data-tab="catalogo" role="tab">Catálogo <span class="tab-count">${servicos.length}</span></button>
      <button class="tab-btn ${_servicosTab === 'mensalidades' ? 'active' : ''}" data-tab="mensalidades" role="tab">Mensalidades <span class="tab-count">${planos.length}</span></button>
      <button class="tab-btn ${_servicosTab === 'orcamentos' ? 'active' : ''}" data-tab="orcamentos" role="tab">Orçamentos <span class="tab-count">${getOrcamentos().length}</span></button>
    </div>

    <div id="tabContent"></div>
  `;

  qsa('.tab-btn').forEach(b => b.onclick = () => {
    _servicosTab = b.dataset.tab;
    renderServicos();
  });

  if (_servicosTab === 'mensalidades') renderTabMensalidades();
  else if (_servicosTab === 'orcamentos') renderTabOrcamentos();
  else renderTabCatalogo();
}

function renderTabCatalogo() {
  const servicos = getServicos();

  qs('#tabContent').innerHTML = `
    <div class="tab-toolbar">
      <div class="view-desc" style="margin:0;">Os serviços que você oferece e os preços de cada um</div>
      <div class="tab-actions">
        ${servicos.length > 0 ? `<button class="btn btn-ghost" id="btnSyncServicos">🔄 Atualizar valores</button>` : ''}
        <button class="btn btn-primary" id="btnNovoServico">+ Novo serviço</button>
      </div>
    </div>

    ${servicos.length === 0 ? `
      <div class="section-title">Catálogo sugerido</div>
      <p class="view-desc" style="margin-bottom:14px;">
        Comecei com os serviços que você já oferece. Os que já têm preço definido
        (baseado na proposta da Ana Luiza) já vêm prontos; os outros ficam sem
        preço — você define ao adicionar, ou depois clicando em "Editar".
      </p>
      <div class="ledger" style="margin-bottom:20px;">
        ${SERVICOS_SUGERIDOS.map((s, i) => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(s.nome)}</div>
              <div class="ledger-sub">${escapeHtml(s.descricao)}</div>
            </div>
            ${s.precoUnico != null || s.precoMensal != null
              ? `<span class="stamp-badge stamp-pago">${s.precoUnico != null ? formatCurrency(s.precoUnico) + ' único' : ''}${s.precoUnico != null && s.precoMensal != null ? ' + ' : ''}${s.precoMensal != null ? formatCurrency(s.precoMensal) + '/mês' : ''}</span>`
              : `<span class="stamp-badge stamp-pendente">sem preço ainda</span>`}
            <div class="ledger-actions">
              <button class="btn btn-primary btn-sm" data-add-sugerido="${i}">+ Adicionar</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-ghost btn-sm" id="btnAddTodosSugeridos" style="margin-bottom:30px;">+ Adicionar todos de uma vez</button>
    ` : `
      <div class="section-title">Catálogo de serviços</div>
      <div class="ledger" style="margin-bottom:30px;">
        ${servicos.map(s => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(s.nome)}</div>
              ${s.descricao ? `<div class="ledger-sub">${escapeHtml(s.descricao)}</div>` : ''}
            </div>
            ${s.precoUnico != null || s.precoMensal != null
              ? `<span class="stamp-badge stamp-pago">${s.precoUnico != null ? formatCurrency(s.precoUnico) + ' único' : ''}${s.precoUnico != null && s.precoMensal != null ? ' + ' : ''}${s.precoMensal != null ? formatCurrency(s.precoMensal) + '/mês' : ''}</span>`
              : `<span class="stamp-badge stamp-pendente">sem preço ainda</span>`}
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-servico="${s.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-servico="${s.id}">Excluir</button>
            </div>
          </div>
        `).join('')}
      </div>
    `}


  `;

  qs('#btnNovoServico').onclick = () => openServiceModal();
  const btnSyncServicos = qs('#btnSyncServicos');
  if (btnSyncServicos) btnSyncServicos.onclick = () => sincronizarServicosSugeridos();
  qsa('[data-add-sugerido]').forEach(b => b.onclick = () => {
    const s = SERVICOS_SUGERIDOS[Number(b.dataset.addSugerido)];
    saveServicos([...getServicos(), { id: uid(), ...s }]);
    renderServicos();
  });
  const btnTodos = qs('#btnAddTodosSugeridos');
  if (btnTodos) btnTodos.onclick = () => {
    saveServicos([...getServicos(), ...SERVICOS_SUGERIDOS.map(s => ({ id: uid(), ...s }))]);
    renderServicos();
  };
  qsa('[data-edit-servico]').forEach(b => b.onclick = () => openServiceModal(b.dataset.editServico));
  qsa('[data-del-servico]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir este serviço do catálogo?')) {
      saveServicos(getServicos().filter(s => s.id !== b.dataset.delServico));
      renderServicos();
    }
  });
}

function renderTabOrcamentos() {
  const servicos = getServicos();
  const orcamentos = getOrcamentos().slice().reverse();

  qs('#tabContent').innerHTML = `
    <div class="tab-toolbar">
      <div class="view-desc" style="margin:0;">Monte orçamentos e mande pelo WhatsApp</div>
      <div class="tab-actions">
        <button class="btn btn-ghost" id="btnOrcamentoSimples">✏️ Orçamento simples</button>
        <button class="btn btn-whatsapp" id="btnGerarOrcamento" ${servicos.length === 0 ? 'disabled title="Cadastre pelo menos um serviço primeiro"' : ''}>💬 Orçamento pelo catálogo</button>
      </div>
    </div>

    <div class="section-title" style="display:flex; align-items:center; justify-content:space-between;">
      <span>Histórico de orçamentos</span>
      ${orcamentos.length > 0 ? `
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm ${_orcamentoView === 'lista' ? 'btn-primary' : 'btn-ghost'}" id="btnViewLista">Lista</button>
          <button class="btn btn-sm ${_orcamentoView === 'funil' ? 'btn-primary' : 'btn-ghost'}" id="btnViewFunil">Funil</button>
        </div>
      ` : ''}
    </div>
    ${orcamentos.length === 0 ? emptyState('Nenhum orçamento ainda', 'Clique em "Orçamento pelo catálogo" ou "Orçamento simples" pra montar o primeiro.') : `
      <div class="orcamento-status-resumo">
        ${STATUS_ORCAMENTO.map(s => {
          const qtd = orcamentos.filter(o => (o.status || 'nao_enviado') === s.id).length;
          return qtd > 0 ? `<span class="stamp-badge ${s.classe}">${qtd} · ${s.label}</span>` : '';
        }).join('')}
      </div>

      ${(() => {
        const seguirCom = orcamentos.filter(o => {
          const st = o.status || 'nao_enviado';
          if (st !== 'enviado' && st !== 'aguardando_retorno') return false;
          const dias = daysUntil(o.atualizadoEm || o.criadoEm);
          return dias <= -3;
        });
        if (seguirCom.length === 0) return '';
        return `
          <div class="followup-banner">
            <strong>🔔 ${seguirCom.length} orçamento${seguirCom.length > 1 ? 's' : ''} sem novidade há 3+ dias:</strong>
            ${seguirCom.map(o => `<span class="today-item">${escapeHtml(o.nomeContato)} <button class="btn btn-whatsapp btn-sm" data-followup-orcamento="${o.id}" style="margin-left:6px;">Mandar um oi</button></span>`).join('')}
          </div>
        `;
      })()}

      ${_orcamentoView === 'lista' ? `
      <div class="ledger">
        ${orcamentos.map(o => {
          const status = statusOrcamentoInfo(o.status || 'nao_enviado');
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(o.nomeContato)}</div>
              <div class="ledger-sub">${escapeHtml(o.resumo)} · ${formatDateBR(o.criadoEm)}</div>
            </div>
            <div class="ledger-value">${o.totalUnico > 0 ? formatCurrency(o.totalUnico) : ''}${o.totalUnico > 0 && o.totalMensal > 0 ? ' + ' : ''}${o.totalMensal > 0 ? formatCurrency(o.totalMensal) + '/mês' : ''}</div>
            <select class="input orcamento-status-select ${status.classe}" data-status-orcamento="${o.id}">
              ${STATUS_ORCAMENTO.map(s => `<option value="${s.id}" ${(o.status || 'nao_enviado') === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
            </select>
            <div class="ledger-actions">
              <button class="btn btn-whatsapp btn-sm" data-reenviar-orcamento="${o.id}">Reenviar</button>
              <button class="btn btn-ghost btn-sm" data-editar-orcamento="${o.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-orcamento="${o.id}">Excluir</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      ` : `
      <div class="kanban-board">
        ${STATUS_ORCAMENTO.map(s => {
          const itens = orcamentos.filter(o => (o.status || 'nao_enviado') === s.id);
          return `
          <div class="kanban-column">
            <div class="kanban-column-header ${s.classe}">${s.label} <span>${itens.length}</span></div>
            ${itens.map(o => `
              <div class="kanban-card">
                <div class="ledger-title" style="font-size:13px;">${escapeHtml(o.nomeContato)}</div>
                <div class="ledger-sub">${escapeHtml(o.resumo)}</div>
                <div class="ledger-value" style="font-size:13px; margin:6px 0;">${o.totalUnico > 0 ? formatCurrency(o.totalUnico) : ''}${o.totalUnico > 0 && o.totalMensal > 0 ? ' + ' : ''}${o.totalMensal > 0 ? formatCurrency(o.totalMensal) + '/mês' : ''}</div>
                <select class="input orcamento-status-select ${s.classe}" data-status-orcamento="${o.id}" style="width:100%; max-width:none; margin-bottom:6px;">
                  ${STATUS_ORCAMENTO.map(s2 => `<option value="${s2.id}" ${(o.status || 'nao_enviado') === s2.id ? 'selected' : ''}>${s2.label}</option>`).join('')}
                </select>
                <div class="ledger-actions">
                  <button class="btn btn-whatsapp btn-sm" data-reenviar-orcamento="${o.id}">Reenviar</button>
                  <button class="btn btn-ghost btn-sm" data-editar-orcamento="${o.id}">Editar</button>
                </div>
              </div>
            `).join('')}
          </div>`;
        }).join('')}
      </div>
      `}
    `}
  `;

  qs('#btnGerarOrcamento').onclick = () => { if (servicos.length > 0) openOrcamentoModal(); };
  qs('#btnOrcamentoSimples').onclick = () => openOrcamentoSimplesModal();
  const btnViewLista = qs('#btnViewLista');
  const btnViewFunil = qs('#btnViewFunil');
  if (btnViewLista) btnViewLista.onclick = () => { _orcamentoView = 'lista'; renderServicos(); };
  if (btnViewFunil) btnViewFunil.onclick = () => { _orcamentoView = 'funil'; renderServicos(); };
  qsa('[data-followup-orcamento]').forEach(b => b.onclick = () => {
    const o = getOrcamentos().find(x => x.id === b.dataset.followupOrcamento);
    const settings = getSettings();
    const quemFala = settings.seuNome || '';
    const msg = `👋 Oi, *${o.nomeContato}*! ${quemFala ? 'Aqui é o ' + quemFala + '.' : ''} Passando só pra saber se você já conseguiu dar uma olhada no orçamento que te mandei. Fico à disposição pra qualquer dúvida! 🙂\n\n${rodapeAutomaticoTexto()}`;
    openSendWhatsappModal(`Follow-up — ${o.nomeContato}`, { nome: o.nomeContato, telefone: o.telefoneContato }, msg);
  });
  qsa('[data-status-orcamento]').forEach(sel => sel.onchange = () => {
    updateOrcamentoStatus(sel.dataset.statusOrcamento, sel.value);
    renderServicos();
  });
  qsa('[data-reenviar-orcamento]').forEach(b => b.onclick = () => {
    const o = getOrcamentos().find(x => x.id === b.dataset.reenviarOrcamento);
    openSendWhatsappModal(`Reenviar orçamento — ${o.nomeContato}`, { nome: o.nomeContato, telefone: o.telefoneContato }, o.mensagem, () => {
      updateOrcamentoStatus(o.id, 'enviado');
      renderServicos();
    });
  });
  qsa('[data-editar-orcamento]').forEach(b => b.onclick = () => openOrcamentoSimplesModal(b.dataset.editarOrcamento));
  qsa('[data-del-orcamento]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir este orçamento do histórico?')) {
      saveOrcamentos(getOrcamentos().filter(o => o.id !== b.dataset.delOrcamento));
      renderServicos();
    }
  });
}

async function sincronizarServicosSugeridos() {
  const atuais = getServicos();
  let atualizados = 0;
  const novos = atuais.map(s => {
    const sugestao = SERVICOS_SUGERIDOS.find(x => x.nome === s.nome);
    if (sugestao && (sugestao.precoUnico !== s.precoUnico || sugestao.precoMensal !== s.precoMensal)) {
      atualizados++;
      return { ...s, precoUnico: sugestao.precoUnico, precoMensal: sugestao.precoMensal, descricao: sugestao.descricao };
    }
    return s;
  });
  if (atualizados === 0) { avisar('Todos os serviços já estão com os valores mais recentes do catálogo sugerido.'); return; }
  if (await confirmar(`Isso vai atualizar o valor de ${atualizados} serviço${atualizados > 1 ? 's' : ''} (mesmo nome do catálogo sugerido) pro valor mais recente. Serviços com nome diferente do sugerido não são afetados. Confirma?`)) {
    saveServicos(novos);
    renderServicos();
  }
}

function openServiceModal(id) {
  const editing = id ? getServicos().find(s => s.id === id) : null;
  openModal(`
    <div class="modal-title">${editing ? 'Editar serviço' : 'Novo serviço'}</div>
    <form id="servicoForm">
      <div class="field">
        <label class="field-label">Nome do serviço</label>
        <input class="input" id="svNome" required value="${editing ? escapeHtml(editing.nome) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Descrição (opcional)</label>
        <textarea class="input" id="svDescricao" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Preço único (opcional)</label>
          <input class="input" type="number" min="0" step="0.01" id="svPrecoUnico" placeholder="Deixe em branco se não definiu ainda" value="${editing && editing.precoUnico != null ? editing.precoUnico : ''}">
        </div>
        <div class="field">
          <label class="field-label">Mensalidade (opcional)</label>
          <input class="input" type="number" min="0" step="0.01" id="svPrecoMensal" placeholder="Deixe em branco se não definiu ainda" value="${editing && editing.precoMensal != null ? editing.precoMensal : ''}">
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelServico">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar ao catálogo'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelServico').onclick = closeModal;
  qs('#servicoForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = qs('#svNome').value.trim();
    if (!nome) return;
    const precoUnicoRaw = qs('#svPrecoUnico').value;
    const precoMensalRaw = qs('#svPrecoMensal').value;
    const data = {
      nome,
      descricao: qs('#svDescricao').value.trim(),
      precoUnico: precoUnicoRaw === '' ? null : Number(precoUnicoRaw),
      precoMensal: precoMensalRaw === '' ? null : Number(precoMensalRaw)
    };
    const servicos = getServicos();
    if (editing) {
      const idx = servicos.findIndex(s => s.id === editing.id);
      servicos[idx] = { ...editing, ...data };
    } else {
      servicos.push({ id: uid(), ...data });
    }
    saveServicos(servicos);
    closeModal();
    renderServicos();
  };
}

function buildOrcamentoMessage(nomeContato, itens, plano, observacoes) {
  const settings = getSettings();
  const quemFala = settings.seuNome ? settings.seuNome : '';
  let totalUnico = 0, totalMensal = 0;

  const linhasItens = itens.map(it => {
    let linha = `\n🧾 *${it.nome}*`;
    if (it.precoUnico != null) { linha += `\n   💰 ${formatCurrency(it.precoUnico)} (pagamento único)`; totalUnico += it.precoUnico; }
    if (it.precoMensal != null) { linha += `\n   🔁 ${formatCurrency(it.precoMensal)}/mês`; totalMensal += it.precoMensal; }
    if (it.precoUnico == null && it.precoMensal == null) { linha += `\n   💬 valor a combinar`; }
    return linha;
  }).join('\n');

  let linhaPlano = '';
  if (plano) {
    linhaPlano = `\n\n📋 *Plano de suporte:* ${plano.nome} — ${formatCurrency(plano.valor)}/mês`;
    totalMensal += plano.valor;
  }

  let linhaTotais = '';
  if (totalUnico > 0) {
    const metade = totalUnico / 2;
    linhaTotais += `\n💵 *Valor de contratação:* ${formatCurrency(totalUnico)}`;
    linhaTotais += `\n   • 50% ao iniciar o projeto: ${formatCurrency(metade)}`;
    linhaTotais += `\n   • 50% na entrega final: ${formatCurrency(metade)}`;
  }
  if (totalMensal > 0) linhaTotais += `\n🔁 *Mensalidade total:* ${formatCurrency(totalMensal)}/mês`;

  const linhaObs = observacoes ? `\n\n📝 ${observacoes}` : '';

  const mensagem = `👋 Olá, *${nomeContato}*! ${quemFala ? 'Aqui quem fala é *' + quemFala + '*.' : ''}` +
    `\n\nSegue o orçamento que conversamos:` +
    `${linhasItens}` +
    `${linhaPlano}` +
    `${linhaTotais}` +
    `${linhaObs}` +
    `\n\n💳 Formas de pagamento: Pix, boleto, cartão de crédito, cartão de débito ou dinheiro.` +
    `\n📆 Dá pra antecipar trimestral (2% off), semestral (4% off) ou anual (8% off) também 😉` +
    `\n\n🙏 Qualquer dúvida, é só chamar!` +
    `\n\n${rodapeAutomaticoTexto()}`;

  return { mensagem, totalUnico, totalMensal };
}

function openOrcamentoModal() {
  const clients = getClients();
  const servicos = getServicos();
  openModal(`
    <div class="modal-title">Gerar orçamento</div>
    <form id="orcamentoForm">
      <div class="field">
        <label class="field-label">Preencher com cliente já cadastrado (opcional)</label>
        <select class="input" id="ocClienteExistente">
          <option value="">— novo contato / não cadastrado —</option>
          ${clients.map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nome do contato</label>
          <input class="input" id="ocNome" required>
        </div>
        <div class="field">
          <label class="field-label">WhatsApp</label>
          <input class="input" id="ocTelefone" placeholder="Ex: 55 45 99999-8888" required>
        </div>
      </div>
      <div class="field">
        <label class="field-label">Serviços deste orçamento</label>
        <div class="ledger" style="max-height:220px; overflow-y:auto;">
          ${servicos.map(s => `
            <label class="service-check">
              <input type="checkbox" class="oc-servico" value="${s.id}">
              <span>
                <strong>${escapeHtml(s.nome)}</strong><br>
                <span class="service-check-preco">${s.precoUnico != null ? formatCurrency(s.precoUnico) + ' único' : ''}${s.precoUnico != null && s.precoMensal != null ? ' + ' : ''}${s.precoMensal != null ? formatCurrency(s.precoMensal) + '/mês' : ''}${s.precoUnico == null && s.precoMensal == null ? 'sem preço definido' : ''}</span>
              </span>
            </label>
          `).join('')}
        </div>
      </div>
      <div class="field">
        <label class="field-label">Incluir plano de suporte (opcional)</label>
        <select class="input" id="ocPlano">
          <option value="">— nenhum —</option>
          ${getMensalidades().map(p => `<option value="${p.id}">${p.nome} — ${formatCurrency(p.valor)}/mês</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="ocObs" placeholder="Ex: prazo de entrega, condição especial..." style="min-height:60px; font-family:inherit; font-size:14px;"></textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelOrcamento">Cancelar</button>
        <button type="submit" class="btn btn-primary">Gerar mensagem</button>
      </div>
    </form>
  `);

  qs('#ocClienteExistente').onchange = () => {
    const c = clientById(qs('#ocClienteExistente').value);
    if (c) {
      qs('#ocNome').value = c.nome;
      qs('#ocTelefone').value = c.telefone;
    }
  };

  qs('#btnCancelOrcamento').onclick = closeModal;
  qs('#orcamentoForm').onsubmit = (e) => {
    e.preventDefault();
    const nomeContato = qs('#ocNome').value.trim();
    const telefoneContato = onlyDigits(qs('#ocTelefone').value);
    if (!nomeContato || telefoneContato.length < 10) {
      avisar('Confira o nome e o WhatsApp do contato.');
      return;
    }
    const idsSelecionados = qsa('.oc-servico:checked').map(cb => cb.value);
    const planoId = qs('#ocPlano').value;
    const plano = planoId ? planoById(planoId) : null;
    if (idsSelecionados.length === 0 && !plano) {
      avisar('Selecione pelo menos um serviço ou um plano de suporte.');
      return;
    }
    const itens = idsSelecionados.map(id => servicos.find(s => s.id === id)).filter(Boolean);
    const observacoes = qs('#ocObs').value.trim();

    const { mensagem, totalUnico, totalMensal } = buildOrcamentoMessage(nomeContato, itens, plano, observacoes);

    const resumoPartes = [];
    if (itens.length > 0) resumoPartes.push(`${itens.length} serviço${itens.length > 1 ? 's' : ''}`);
    if (plano) resumoPartes.push(plano.nome);
    const resumo = resumoPartes.join(' · ');

    const novoOrcamento = {
      id: uid(),
      nomeContato,
      telefoneContato,
      itens: itens.map(it => ({ nome: it.nome, precoUnico: it.precoUnico, precoMensal: it.precoMensal })),
      planoId: plano ? plano.id : null,
      planoNome: plano ? plano.nome : null,
      observacoes,
      resumo,
      totalUnico,
      totalMensal,
      mensagem,
      status: 'nao_enviado',
      atualizadoEm: todayISO(),
      criadoEm: todayISO()
    };
    saveOrcamentos([...getOrcamentos(), novoOrcamento]);

    closeModal();
    openSendWhatsappModal(`Enviar orçamento — ${nomeContato}`, { nome: nomeContato, telefone: telefoneContato }, mensagem, () => {
      updateOrcamentoStatus(novoOrcamento.id, 'enviado');
    });
  };
}

function openOrcamentoSimplesModal(editingId) {
  const clients = getClients();
  const editing = editingId ? getOrcamentos().find(o => o.id === editingId) : null;

  openModal(`
    <div class="modal-title">${editing ? 'Editar orçamento' : 'Orçamento simples'}</div>
    <p class="view-desc" style="margin:-10px 0 16px;">${editing ? 'Ajuste os itens, valores ou dados do contato à vontade.' : 'Digite os itens e valores na hora — não usa o catálogo, então não tem risco de somar nada em duplicidade.'}</p>
    <form id="orcamentoSimplesForm">
      ${editing ? '' : `
      <div class="field">
        <label class="field-label">Preencher com cliente já cadastrado (opcional)</label>
        <select class="input" id="ocsClienteExistente">
          <option value="">— novo contato / não cadastrado —</option>
          ${clients.map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      `}
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nome do contato</label>
          <input class="input" id="ocsNome" required value="${editing ? escapeHtml(editing.nomeContato) : ''}">
        </div>
        <div class="field">
          <label class="field-label">WhatsApp</label>
          <input class="input" id="ocsTelefone" placeholder="Ex: 55 45 99999-8888" required value="${editing ? escapeHtml(editing.telefoneContato) : ''}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Itens do orçamento</label>
        <div id="ocsItens"></div>
        <button type="button" class="btn btn-ghost btn-sm" id="btnAddItemOrcamento" style="margin-top:8px;">+ Adicionar item</button>
      </div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="ocsObs" placeholder="Ex: prazo de entrega, condição especial..." style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.observacoes || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelOrcamentoSimples">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar alterações' : 'Gerar mensagem'}</button>
      </div>
    </form>
  `);

  function addItemRow(nome, valor, tipo) {
    const row = document.createElement('div');
    row.className = 'oc-item-row';
    row.innerHTML = `
      <input class="input oc-item-nome" placeholder="Descrição (ex: Landing Page)" value="${nome ? escapeHtml(nome) : ''}">
      <input class="input oc-item-valor" type="number" min="0" step="0.01" placeholder="Valor" value="${valor || ''}">
      <select class="input oc-item-tipo">
        <option value="unico" ${tipo !== 'mensal' ? 'selected' : ''}>Único</option>
        <option value="mensal" ${tipo === 'mensal' ? 'selected' : ''}>Mensal</option>
      </select>
      <button type="button" class="btn btn-danger btn-sm oc-item-remove">×</button>
    `;
    row.querySelector('.oc-item-remove').onclick = () => row.remove();
    qs('#ocsItens').appendChild(row);
  }

  if (editing && editing.itens && editing.itens.length > 0) {
    editing.itens.forEach(it => addItemRow(it.nome, it.precoUnico != null ? it.precoUnico : it.precoMensal, it.precoMensal != null ? 'mensal' : 'unico'));
  } else {
    addItemRow();
  }
  qs('#btnAddItemOrcamento').onclick = () => addItemRow();

  if (!editing) {
    qs('#ocsClienteExistente').onchange = () => {
      const c = clientById(qs('#ocsClienteExistente').value);
      if (c) { qs('#ocsNome').value = c.nome; qs('#ocsTelefone').value = c.telefone; }
    };
  }

  qs('#btnCancelOrcamentoSimples').onclick = closeModal;
  qs('#orcamentoSimplesForm').onsubmit = (e) => {
    e.preventDefault();
    const nomeContato = qs('#ocsNome').value.trim();
    const telefoneContato = onlyDigits(qs('#ocsTelefone').value);
    if (!nomeContato || telefoneContato.length < 10) {
      avisar('Confira o nome e o WhatsApp do contato.');
      return;
    }

    const itens = [];
    qsa('#ocsItens .oc-item-row').forEach(row => {
      const nome = row.querySelector('.oc-item-nome').value.trim();
      const valorRaw = row.querySelector('.oc-item-valor').value;
      const tipo = row.querySelector('.oc-item-tipo').value;
      if (!nome || valorRaw === '') return;
      const valor = Number(valorRaw);
      itens.push({ nome, precoUnico: tipo === 'unico' ? valor : null, precoMensal: tipo === 'mensal' ? valor : null });
    });
    if (itens.length === 0) {
      avisar('Adicione pelo menos um item com descrição e valor.');
      return;
    }

    const observacoes = qs('#ocsObs').value.trim();
    const { mensagem, totalUnico, totalMensal } = buildOrcamentoMessage(nomeContato, itens, null, observacoes);
    const resumo = `${itens.length} ite${itens.length > 1 ? 'ns' : 'm'} (personalizado)`;

    if (editing) {
      const lista = getOrcamentos();
      const idx = lista.findIndex(o => o.id === editing.id);
      lista[idx] = { ...editing, nomeContato, telefoneContato, itens, observacoes, resumo, totalUnico, totalMensal, mensagem };
      saveOrcamentos(lista);
      closeModal();
      renderServicos();
      return;
    }

    const novoOrcamento = {
      id: uid(),
      nomeContato,
      telefoneContato,
      itens,
      planoId: null,
      planoNome: null,
      observacoes,
      resumo,
      totalUnico,
      totalMensal,
      mensagem,
      status: 'nao_enviado',
      atualizadoEm: todayISO(),
      criadoEm: todayISO()
    };
    saveOrcamentos([...getOrcamentos(), novoOrcamento]);

    closeModal();
    openSendWhatsappModal(`Enviar orçamento — ${nomeContato}`, { nome: nomeContato, telefone: telefoneContato }, mensagem, () => {
      updateOrcamentoStatus(novoOrcamento.id, 'enviado');
    });
  };
}
