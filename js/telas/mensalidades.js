/* Aba: Mensalidades (dentro de Serviços) */

// ---------- MENSALIDADES (planos de suporte) ----------
function renderBlocosRecorrenciaEIndicacao() {
  const clients = getClients();
  const recorrentes = clients.filter(c => c.recorrente);
  const mesHoje = todayISO().slice(0, 7);
  const totalMensal = recorrentes.reduce((sum, c) => sum + (Number(c.valorPlano) || 0), 0);

  const blocoRec = `
    <div class="section-title">🔁 Mensalidades recorrentes (${recorrentes.length})</div>
    <p class="view-desc" style="margin-bottom:12px;">
      Clientes com lançamento automático: a cobrança do mês aparece sozinha em <b>Cobranças</b>.
      ${recorrentes.length ? `Total previsto por mês: <b>${formatCurrency(totalMensal)}</b>.` : 'Pra ativar, edite o cliente e marque "Lançar a mensalidade automaticamente todo mês".'}
    </p>
    ${recorrentes.length === 0 ? '' : `
      <div class="ledger" style="margin-bottom:30px;">
        ${recorrentes.map(c => {
          const cobMes = getCharges().find(ch => ch.id === `rec-${c.id}-${mesHoje}`);
          const st = cobMes ? (cobMes.isenta ? 'Isenta' : { pago: 'Paga', pendente: 'Pendente', atrasado: 'Atrasada' }[chargeStatus(cobMes)]) : '—';
          const cls = cobMes ? (cobMes.isenta ? 'stamp-pago' : { pago: 'stamp-pago', pendente: 'stamp-pendente', atrasado: 'stamp-atrasado' }[chargeStatus(cobMes)]) : 'stamp-pausado';
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">${escapeHtml(c.plano || 'plano')} · vence todo dia ${diaVencimentoValido(c.diaVencimento)}${(Number(c.isencoesDisponiveis) || 0) > 0 ? ` · 🎁 ${c.isencoesDisponiveis} isenta(s) disponível(is)` : ''}</div>
            </div>
            <span class="stamp-badge ${cls}">${competenciaLabel(mesHoje)}: ${st}</span>
            <div class="ledger-value">${formatCurrency(c.valorPlano)}</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver</button>
              <button class="btn btn-ghost btn-sm" data-pausar-recorrencia="${c.id}">Pausar</button>
            </div>
          </div>`;
        }).join('')}
      </div>`}`;

  const indicados = clients.filter(c => c.indicadoPor && clientById(c.indicadoPor));
  const blocoInd = `
    <div class="section-title">🎁 Indicações</div>
    <p class="view-desc" style="margin-bottom:14px;">As indicações agora têm uma tela própria, onde você cadastra em qual mês cada cliente ganha a mensalidade isenta e gera a mensagem de aviso.</p>
    <button class="btn btn-primary" data-go-indicacoes>Abrir a tela de Indicações</button>`;

  return { rec: blocoRec, ind: blocoInd, nRec: recorrentes.length, nInd: indicados.length };
}

// Mantida por compatibilidade: abre a aba Mensalidades dentro da tela única.
function renderMensalidades() {
  _servicosTab = 'mensalidades';
  renderServicos();
}

function renderTabMensalidades() {
  const mensalidades = getMensalidades();
  const blocos = renderBlocosRecorrenciaEIndicacao();

  qs('#tabContent').innerHTML = `
    <div class="subtabs">
      <button class="subtab-btn ${_mensSubtab === 'planos' ? 'active' : ''}" data-subtab="planos">Planos <span class="tab-count">${mensalidades.length}</span></button>
      <button class="subtab-btn ${_mensSubtab === 'recorrentes' ? 'active' : ''}" data-subtab="recorrentes">🔁 Recorrentes <span class="tab-count">${blocos.nRec}</span></button>
      <button class="subtab-btn ${_mensSubtab === 'indicacoes' ? 'active' : ''}" data-subtab="indicacoes">🎁 Indicações <span class="tab-count">${blocos.nInd}</span></button>
    </div>

    ${_mensSubtab === 'recorrentes' ? blocos.rec : _mensSubtab === 'indicacoes' ? blocos.ind : `
    <div class="tab-toolbar">
      <div class="view-desc" style="margin:0;">Planos de suporte recorrentes — usados no cadastro de cliente e nos orçamentos</div>
      <div class="tab-actions">
        ${mensalidades.length > 0 ? `<button class="btn btn-ghost" id="btnSyncMensalidades">🔄 Atualizar valores</button>` : ''}
        <button class="btn btn-primary" id="btnNovaMensalidade">+ Novo plano</button>
      </div>
    </div>

    ${mensalidades.length > 0 ? `<div class="section-title">Planos de mensalidade</div>` : ``}
    ${mensalidades.length === 0 ? `
      <div class="section-title">Planos sugeridos</div>
      <p class="view-desc" style="margin-bottom:14px;">
        Comecei com os planos da sua proposta atual. Pode adicionar, editar valores
        e nomes à vontade — tudo daqui pra frente é totalmente seu.
      </p>
      <div class="ledger" style="margin-bottom:20px;">
        ${MENSALIDADES_SUGERIDAS.map((p, i) => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(p.nome)}</div>
              ${p.descricao ? `<div class="ledger-sub">${escapeHtml(p.descricao)}</div>` : ''}
            </div>
            <div class="ledger-value">${formatCurrency(p.valor)}/mês</div>
            <div class="ledger-actions">
              <button class="btn btn-primary btn-sm" data-add-mensalidade-sugerida="${i}">+ Adicionar</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-ghost btn-sm" id="btnAddTodasMensalidades" style="margin-bottom:30px;">+ Adicionar todos de uma vez</button>
    ` : `
      <div class="ledger">
        ${mensalidades.map(p => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(p.nome)}</div>
              ${p.descricao ? `<div class="ledger-sub">${escapeHtml(p.descricao)}</div>` : ''}
            </div>
            <div class="ledger-value">${formatCurrency(p.valor)}/mês</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-mensalidade="${p.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-mensalidade="${p.id}">Excluir</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-ghost btn-sm" style="margin-top:14px;" id="btnAddSugeridasExtra">+ Ver planos sugeridos que faltam</button>
    `}

    `}
  `;

  qsa('.subtab-btn').forEach(b => b.onclick = () => { _mensSubtab = b.dataset.subtab; renderServicos(); });
  const btnNovaMensalidade = qs('#btnNovaMensalidade');
  if (btnNovaMensalidade) btnNovaMensalidade.onclick = () => openMensalidadeModal();
  qsa('[data-go-indicacoes]').forEach(b => b.onclick = () => navigate('indicacoes'));
  qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
  qsa('[data-pausar-recorrencia]').forEach(b => b.onclick = () => openPausaModal(b.dataset.pausarRecorrencia));
  const btnSyncMensalidades = qs('#btnSyncMensalidades');
  if (btnSyncMensalidades) btnSyncMensalidades.onclick = () => sincronizarMensalidadesSugeridas();
  qsa('[data-add-mensalidade-sugerida]').forEach(b => b.onclick = () => {
    const p = MENSALIDADES_SUGERIDAS[Number(b.dataset.addMensalidadeSugerida)];
    saveMensalidades([...getMensalidades(), { ...p }]);
    renderMensalidades();
  });
  const btnTodas = qs('#btnAddTodasMensalidades');
  if (btnTodas) btnTodas.onclick = () => {
    saveMensalidades([...getMensalidades(), ...MENSALIDADES_SUGERIDAS.map(p => ({ ...p }))]);
    renderMensalidades();
  };
  const btnExtra = qs('#btnAddSugeridasExtra');
  if (btnExtra) btnExtra.onclick = () => {
    const idsAtuais = mensalidades.map(p => p.id);
    const faltando = MENSALIDADES_SUGERIDAS.filter(p => !idsAtuais.includes(p.id));
    if (faltando.length === 0) { avisar('Todos os planos sugeridos já estão no seu catálogo.'); return; }
    saveMensalidades([...getMensalidades(), ...faltando.map(p => ({ ...p }))]);
    renderMensalidades();
  };
  qsa('[data-edit-mensalidade]').forEach(b => b.onclick = () => openMensalidadeModal(b.dataset.editMensalidade));
  qsa('[data-del-mensalidade]').forEach(b => b.onclick = async () => {
    const emUso = getClients().filter(c => c.planoId === b.dataset.delMensalidade).length;
    const msg = emUso > 0
      ? `${emUso} cliente${emUso > 1 ? 's estão' : ' está'} usando esse plano. Excluir aqui não muda o que já foi salvo no cadastro deles, mas o plano some da lista de opções. Confirma?`
      : 'Excluir este plano?';
    if (await confirmar(msg)) {
      saveMensalidades(getMensalidades().filter(p => p.id !== b.dataset.delMensalidade));
      renderMensalidades();
    }
  });
}

async function sincronizarMensalidadesSugeridas() {
  const atuais = getMensalidades();
  let atualizados = 0;
  const novos = atuais.map(p => {
    const sugestao = MENSALIDADES_SUGERIDAS.find(x => x.id === p.id);
    if (sugestao && (sugestao.valor !== p.valor || sugestao.nome !== p.nome)) {
      atualizados++;
      return { ...p, nome: sugestao.nome, valor: sugestao.valor, descricao: sugestao.descricao };
    }
    return p;
  });
  if (atualizados === 0) { avisar('Todos os planos já estão com os valores mais recentes do catálogo sugerido.'); return; }
  if (await confirmar(`Isso vai atualizar ${atualizados} plano${atualizados > 1 ? 's' : ''} pro valor mais recente do catálogo sugerido. Planos criados por você (fora da sugestão) não são afetados. Confirma?`)) {
    saveMensalidades(novos);
    renderMensalidades();
  }
}

function openMensalidadeModal(id) {
  const editing = id ? getMensalidades().find(p => p.id === id) : null;
  openModal(`
    <div class="modal-title">${editing ? 'Editar plano' : 'Novo plano'}</div>
    <form id="mensalidadeForm">
      <div class="field">
        <label class="field-label">Nome do plano</label>
        <input class="input" id="mnNome" required value="${editing ? escapeHtml(editing.nome) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Valor mensal (R$)</label>
        <input class="input" type="number" min="0" step="0.01" id="mnValor" required value="${editing ? editing.valor : ''}">
      </div>
      <div class="field">
        <label class="field-label">Descrição (opcional)</label>
        <textarea class="input" id="mnDescricao" style="min-height:70px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelMensalidade">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelMensalidade').onclick = closeModal;
  qs('#mensalidadeForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = qs('#mnNome').value.trim();
    const valor = Number(qs('#mnValor').value);
    if (!nome || valor < 0) return;
    const data = { nome, valor, descricao: qs('#mnDescricao').value.trim() };
    const mensalidades = getMensalidades();
    if (editing) {
      const idx = mensalidades.findIndex(p => p.id === editing.id);
      mensalidades[idx] = { ...editing, ...data };
    } else {
      mensalidades.push({ id: uid(), ...data });
    }
    saveMensalidades(mensalidades);
    closeModal();
    renderMensalidades();
  };
}
