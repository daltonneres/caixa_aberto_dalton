/* Tela: Clientes e detalhe do cliente */

// ---------- CLIENTES ----------
let _clientesAba = 'lista'; // 'lista' | 'evolucao' (clientes-evolucao.js)
let _clientesFiltro = { busca: '', status: 'todos', ordem: 'nome', origem: 'todos' };

function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function iniciaisNome(nome) {
  const p = String(nome || '?').trim().split(/\s+/).filter(Boolean);
  return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

function renderClientes() {
  if (_clientesAba === 'evolucao') { renderClientesEvolucao(); return; }
  const clients = getClients();
  const charges = getCharges();

  const aberto = {};
  const atrasados = new Set();
  charges.forEach(ch => {
    if (!ch.clientId || chargeStatus(ch) === 'pago') return;
    aberto[ch.clientId] = (aberto[ch.clientId] || 0) + Number(ch.valor || 0);
    if (chargeStatus(ch) === 'atrasado') atrasados.add(ch.clientId);
  });
  const nComAberto = clients.filter(c => aberto[c.id] > 0).length;
  const nRecorrentes = clients.filter(c => c.recorrente).length;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Clientes</div>
        <div class="view-desc">Quem você atende e cobra</div>
      </div>
      <button class="btn btn-primary" id="btnNovoCliente">+ Novo cliente</button>
    </div>
    ${abasClientes('lista')}

    ${clients.length === 0 ? emptyState('Nenhum cliente ainda', 'Cadastre o primeiro cliente para começar a lançar cobranças.') : `
      <div class="cards-grid">
        <div class="stat-card">
          <div class="stat-label">Clientes</div>
          <div class="stat-value">${clients.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Em dia</div>
          <div class="stat-value emerald">${clients.length - nComAberto}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Com valor em aberto</div>
          <div class="stat-value brick">${nComAberto}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Mensalidade automática</div>
          <div class="stat-value">${nRecorrentes}</div>
        </div>
      </div>

      <div class="filter-bar">
        <input class="input filter-search" id="cliBusca" type="search" aria-label="Buscar cliente" placeholder="Buscar por nome, telefone, e-mail ou cidade" value="${escapeHtml(_clientesFiltro.busca)}">
        <select class="input filter-select" id="cliStatus">
          <option value="todos" ${_clientesFiltro.status === 'todos' ? 'selected' : ''}>Todos</option>
          <option value="aberto" ${_clientesFiltro.status === 'aberto' ? 'selected' : ''}>Com valor em aberto</option>
          <option value="atrasado" ${_clientesFiltro.status === 'atrasado' ? 'selected' : ''}>Com atraso</option>
          <option value="emdia" ${_clientesFiltro.status === 'emdia' ? 'selected' : ''}>Em dia</option>
          <option value="recorrente" ${_clientesFiltro.status === 'recorrente' ? 'selected' : ''}>Mensalidade automática</option>
          <option value="renovacao" ${_clientesFiltro.status === 'renovacao' ? 'selected' : ''}>Renovação próxima</option>
          ${['ativo', 'pausado', 'aviso', 'cancelado'].map(s => `<option value="${s}" ${_clientesFiltro.status === s ? 'selected' : ''}>${SITUACAO[s].rotulo}</option>`).join('')}
        </select>
        <select class="input filter-select" id="cliOrigem">
          <option value="todos" ${_clientesFiltro.origem === 'todos' ? 'selected' : ''}>Todas as carteiras</option>
          <option value="pessoal" ${_clientesFiltro.origem === 'pessoal' ? 'selected' : ''}>Dalton Neres Developer</option>
          <option value="orvyn" ${_clientesFiltro.origem === 'orvyn' ? 'selected' : ''}>ORVYN</option>
        </select>
        <select class="input filter-select" id="cliOrdem">
          <option value="nome" ${_clientesFiltro.ordem === 'nome' ? 'selected' : ''}>Ordem: nome (A–Z)</option>
          <option value="aberto" ${_clientesFiltro.ordem === 'aberto' ? 'selected' : ''}>Ordem: maior valor em aberto</option>
        </select>
      </div>

      <div id="clientesLista"></div>
    `}
  `;

  qs('#btnNovoCliente').onclick = () => openClientModal();
  ligarAbasClientes();
  if (clients.length === 0) return;

  function pintarLista() {
    const termo = semAcento(_clientesFiltro.busca.trim());
    let lista = clients.filter(c => {
      if (_clientesFiltro.origem === 'orvyn' && c.origem !== 'orvyn') return false;
      if (_clientesFiltro.origem === 'pessoal' && c.origem === 'orvyn') return false;
      if (termo) {
        const alvo = semAcento([c.nome, c.telefone, c.email, c.cidade, c.plano].join(' '));
        if (!alvo.includes(termo)) return false;
      }
      const v = aberto[c.id] || 0;
      switch (_clientesFiltro.status) {
        case 'aberto': return v > 0;
        case 'atrasado': return atrasados.has(c.id);
        case 'emdia': return v === 0;
        case 'recorrente': return !!c.recorrente;
        case 'renovacao': return !!renovacaoProxima(c);
        case 'ativo': case 'pausado': case 'aviso': case 'cancelado': return situacaoCliente(c) === _clientesFiltro.status;
        default: return true;
      }
    });
    lista = lista.slice().sort((a, b) => _clientesFiltro.ordem === 'aberto'
      ? ((aberto[b.id] || 0) - (aberto[a.id] || 0)) || a.nome.localeCompare(b.nome, 'pt-BR')
      : a.nome.localeCompare(b.nome, 'pt-BR'));

    qs('#clientesLista').innerHTML = lista.length === 0
      ? emptyState('Nenhum cliente encontrado', 'Tente outra busca ou mude o filtro.')
      : `
      <div class="ledger">
        ${lista.map(c => {
          const v = aberto[c.id] || 0;
          const situacao = situacaoCliente(c), renova = renovacaoProxima(c);
          const contato = [c.telefone, c.email, c.cidade].filter(Boolean).map(escapeHtml).join(' · ') || 'sem contato';
          return `
          <div class="ledger-row client-row client-row-click" data-row-client="${c.id}">
            <div class="client-avatar">${escapeHtml(iniciaisNome(c.nome))}</div>
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}${c.origem === 'orvyn' ? ' <span class="orvyn-client-tag">ORVYN</span>' : ''}${c.plano ? ` <span class="avulso-tag">${escapeHtml(c.plano)}</span>` : ''}</div>
              <div class="ledger-sub">${contato}</div>
            </div>
            <div class="client-status">
              ${situacao !== 'ativo' ? seloSituacao(c) : ''}
              ${renova ? `<span class="stamp-badge stamp-pendente">renovação ${textoRenovacao(renova)}</span>` : ''}
              ${c.recorrente ? `<span class="stamp-badge stamp-pausado">mensal · dia ${diaVencimentoValido(c.diaVencimento)}</span>` : ''}
              ${v > 0
                ? `<span class="stamp-badge ${atrasados.has(c.id) ? 'stamp-atrasado' : 'stamp-pendente'}">${formatCurrency(v)} em aberto</span>`
                : situacao === 'cancelado' ? '' : `<span class="stamp-badge stamp-pago">Em dia</span>`}
            </div>
            <div class="ledger-actions">
              <button class="btn btn-primary btn-sm" data-view-client="${c.id}">Ver</button>
              <button class="btn btn-ghost btn-sm" data-edit-client="${c.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-client="${c.id}">Excluir</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="view-desc" style="margin-top:10px;">${lista.length} de ${clients.length} cliente${clients.length > 1 ? 's' : ''}</div>
    `;

    qsa('[data-view-client]').forEach(b => b.onclick = (e) => { e.stopPropagation(); renderClienteDetalhe(b.dataset.viewClient); });
    qsa('[data-edit-client]').forEach(b => b.onclick = (e) => { e.stopPropagation(); openClientModal(b.dataset.editClient); });
    qsa('[data-del-client]').forEach(b => b.onclick = async (e) => {
      e.stopPropagation();
      const id = b.dataset.delClient;
      const temCobranca = getCharges().some(ch => ch.clientId === id);
      const msg = temCobranca
        ? 'Este cliente tem cobranças lançadas. Excluir o cliente também vai apagar as cobranças dele.\n\nSe ele só saiu, use "Cancelar contrato" no cadastro: o histórico e os gráficos são mantidos. Excluir mesmo assim?'
        : 'Excluir este cliente?';
      if (await confirmar(msg)) {
        const removido = clientById(id);
        const cobrancas = getCharges().filter(ch => ch.clientId === id);
        saveClients(getClients().filter(c => c.id !== id));
        saveCharges(getCharges().filter(ch => ch.clientId !== id));
        atualizarTela();
        if (removido) avisarExclusao(`${removido.nome}: cliente excluído.`, () => {
          saveClients([...getClients(), removido]);
          saveCharges([...getCharges(), ...cobrancas]);
        });
      }
    });
    qsa('[data-row-client]').forEach(row => row.onclick = () => renderClienteDetalhe(row.dataset.rowClient));
  }

  qs('#cliBusca').oninput = (e) => { _clientesFiltro.busca = e.target.value; pintarLista(); };
  qs('#cliStatus').onchange = (e) => { _clientesFiltro.status = e.target.value; pintarLista(); };
  qs('#cliOrigem').onchange = (e) => { _clientesFiltro.origem = e.target.value; pintarLista(); };
  qs('#cliOrdem').onchange = (e) => { _clientesFiltro.ordem = e.target.value; pintarLista(); };
  pintarLista();
}

function openClientModal(id, onSaved) {
  const editing = id ? clientById(id) : null;
  const outrosClientes = getClients().filter(c => !editing || c.id !== editing.id);

  openModal(`
    <div class="modal-title">${editing ? 'Editar cliente' : 'Novo cliente'}</div>
    <form id="clientForm">
      <div class="field"><label class="field-label">Carteira / origem</label><select class="input" id="cOrigem"><option value="pessoal" ${editing?.origem !== 'orvyn' ? 'selected' : ''}>Dalton Neres Developer</option><option value="orvyn" ${editing?.origem === 'orvyn' ? 'selected' : ''}>ORVYN</option></select><div class="view-desc" style="margin-top:5px;">Clientes, projetos e contratos ficam nesta carteira. O Studio acompanha o financeiro dos clientes ORVYN.</div></div>
      <div class="field">
        <label class="field-label">Nome</label>
        <input class="input" id="cNome" required value="${editing ? escapeHtml(editing.nome) : ''}">
      </div>
      <div class="field">
        <label class="field-label">WhatsApp (com DDD e código do país)</label>
        <input class="input" id="cTelefone" placeholder="Ex: 55 45 99999-8888" required value="${editing ? escapeHtml(editing.telefone) : ''}">
      </div>
      <div class="field">
        <label class="field-label">E-mail (opcional)</label>
        <input class="input" type="email" id="cEmail" value="${editing ? escapeHtml(editing.email || '') : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Tipo</label>
          <select class="input" id="cTipo">
            <option value="pf" ${editing && editing.tipo === 'pf' ? 'selected' : ''}>Pessoa física</option>
            <option value="pj" ${editing && editing.tipo === 'pj' ? 'selected' : ''}>Pessoa jurídica</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">CPF / CNPJ (opcional)</label>
          <input class="input" id="cDocumento" placeholder="Só números" value="${editing ? escapeHtml(formatDocumento(editing.documento || '')) : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Cidade / UF (opcional)</label>
          <input class="input" id="cCidade" placeholder="Ex: Curitiba/PR" value="${editing ? escapeHtml(editing.cidade || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Cliente desde</label>
          <input class="input" type="date" id="cDesde" value="${editing ? (editing.clienteDesde || '') : todayISO()}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Endereço (opcional)</label>
        <input class="input" id="cEndereco" placeholder="Rua, número, bairro" value="${editing ? escapeHtml(editing.endereco || '') : ''}">
      </div>
      <div class="field">
        <label class="field-label">Pasta de documentos (link, opcional)</label>
        <input class="input" type="url" id="cPasta" placeholder="Ex: link do Google Drive, Dropbox..." value="${editing ? escapeHtml(editing.pastaDocumentos || '') : ''}">
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field-label">Data de nascimento (opcional)</label>
          <input class="input" type="date" id="cNascimento" value="${editing ? (editing.dataNascimento || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Contato de emergência — nome (opcional)</label>
          <input class="input" id="cEmergenciaNome" value="${editing ? escapeHtml(editing.emergenciaNome || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Contato de emergência — parentesco ou relação (opcional)</label>
          <input class="input" id="cEmergenciaParentesco" value="${editing ? escapeHtml(editing.emergenciaParentesco || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Contato de emergência — telefone (opcional)</label>
          <input class="input" id="cEmergenciaTelefone" placeholder="Com DDD" value="${editing ? escapeHtml(editing.emergenciaTelefone || '') : ''}">
        </div>
      </div>

      <div class="field">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer;">
          <input type="checkbox" id="cUsaSistema" ${editing ? (clienteUsaSistema(editing) ? 'checked' : '') : ''}>
          <span>🖥️ Cliente usa sistema (se não pagar, o sistema é bloqueado)</span>
        </label>
        <div class="view-desc" style="margin-top:4px;">Só quem usa sistema recebe o aviso de bloqueio na mensagem de cobrança.</div>
      </div>
      <div class="field">
        <label class="field-label">Plano contratado</label>
        <select class="input" id="cPlanoId">
          <option value="">— nenhum —</option>
          ${getMensalidades().map(p => `<option value="${p.id}" ${editing && editing.planoId === p.id ? 'selected' : ''}>${p.nome} — ${formatCurrency(p.valor)}/mês</option>`).join('')}
          <option value="personalizado" ${editing && editing.planoId === 'personalizado' ? 'selected' : ''}>Personalizado</option>
        </select>
      </div>
      <div class="field-row" id="cPlanoPersonalizadoRow" style="${editing && editing.planoId === 'personalizado' ? '' : 'display:none;'}">
        <div class="field">
          <label class="field-label">Nome do plano personalizado</label>
          <input class="input" id="cPlanoPersonalizado" value="${editing && editing.planoId === 'personalizado' ? escapeHtml(editing.plano || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor do plano (R$/mês)</label>
          <input class="input" type="number" min="0" step="0.01" id="cValorPlano" value="${editing && editing.valorPlano != null ? editing.valorPlano : ''}">
        </div>
      </div>

      <div class="field">
        <label class="field-label">Cobrança</label>
        <select class="input" id="cTipoCobranca">
          <option value="unitaria" ${editing && editing.cobrancaDividida ? '' : 'selected'}>Unitária (um só responsável)</option>
          <option value="dividida" ${editing && editing.cobrancaDividida ? 'selected' : ''}>Dividida (duas pessoas dividem o valor)</option>
        </select>
      </div>
      <div id="cDivisaoRow" style="${editing && editing.cobrancaDividida ? '' : 'display:none;'}">
        <div class="field-row">
          <div class="field">
            <label class="field-label">Nome da 1ª pessoa</label>
            <input class="input" id="cDivNome1" value="${editing && editing.divisao ? escapeHtml(editing.divisao.nome1 || '') : ''}">
          </div>
          <div class="field">
            <label class="field-label">Parte da 1ª (%)</label>
            <input class="input" type="number" min="1" max="99" step="0.01" id="cDivPct1" value="${editing && editing.divisao && editing.divisao.pct1 != null ? editing.divisao.pct1 : 50}">
          </div>
        </div>
        <div class="field">
          <label class="field-label">Nome da 2ª pessoa (fica com o restante)</label>
          <input class="input" id="cDivNome2" value="${editing && editing.divisao ? escapeHtml(editing.divisao.nome2 || '') : ''}">
          <div class="view-desc" style="margin-top:4px;">A mensagem sai igual, só com a parte de cada uma discriminada abaixo do valor.</div>
        </div>
      </div>

      <div class="field">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer;">
          <input type="checkbox" id="cRecorrente" ${editing && editing.recorrente ? 'checked' : ''} ${editing && situacaoCliente(editing) !== 'ativo' ? 'disabled' : ''}>
          <span>🔁 Lançar a mensalidade automaticamente todo mês</span>
        </label>
        ${editing && situacaoCliente(editing) !== 'ativo' ? `<div class="view-desc" style="margin-top:4px;">Cliente ${SITUACAO[situacaoCliente(editing)].rotulo.toLowerCase()}. Para mudar a cobrança automática, use os botões de situação no cadastro dele.</div>` : ''}
      </div>
      <div class="field-row" id="cRecorrenciaRow" style="${editing && editing.recorrente ? '' : 'display:none;'}">
        <div class="field">
          <label class="field-label">Dia do vencimento (1 a 28)</label>
          <input class="input" type="number" min="1" max="28" id="cDiaVenc" value="${editing && editing.diaVencimento ? editing.diaVencimento : 5}">
        </div>
        <div class="field">
          <label class="field-label">Começar a lançar em</label>
          <input class="input" type="month" id="cRecInicio" value="${editing && editing.recorrenciaInicio ? editing.recorrenciaInicio : todayISO().slice(0, 7)}">
        </div>
      </div>

      <div class="field" id="cFormaRecRow" style="${editing && editing.recorrente ? '' : 'display:none;'}">
        <label class="field-label">Como este cliente paga a mensalidade</label>
        <select class="input" id="cFormaRec">
          <option value="pix" ${formaRecorrenciaDoCliente(editing) === 'pix' ? 'selected' : ''}>Pix (chave principal)</option>
          <option value="boleto" ${formaRecorrenciaDoCliente(editing) === 'boleto' ? 'selected' : ''}>Boleto (eu gero e anexo a cada mês)</option>
          <option value="cartao" ${formaRecorrenciaDoCliente(editing) === 'cartao' ? 'selected' : ''}>Cartão (link de pagamento a cada mês)</option>
        </select>
        <div class="view-desc" style="margin-top:4px;">Boleto e cartão: a mensalidade é lançada sozinha, mas fica marcada como "falta boleto/link" até você anexar. Aí a mensagem sai com os dados certos.</div>
      </div>

      <div class="field">
        <label class="field-label">Indicado por (opcional)</label>
        <select class="input" id="cIndicadoPor">
          <option value="">— ninguém / indicação externa —</option>
          ${outrosClientes.map(c => `<option value="${c.id}" ${editing && editing.indicadoPor === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-label">Ou nome de quem indicou (se não for um cliente cadastrado)</label>
        <input class="input" id="cIndicadoPorTexto" placeholder="Ex: indicação de um amigo" value="${editing ? escapeHtml(editing.indicadoPorTexto || '') : ''}">
      </div>

      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="cObs" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.obs || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelClient">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="clientSubmit">${editing ? 'Salvar' : 'Cadastrar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelClient').onclick = closeModal;

  qs('#cTelefone').addEventListener('input', e => { e.target.value = formatTelefoneBR(e.target.value); });
  qs('#cEmergenciaTelefone').addEventListener('input', e => { e.target.value = formatTelefoneBR(e.target.value); });
  qs('#cDocumento').addEventListener('input', e => { e.target.value = formatDocumento(onlyDigits(e.target.value).slice(0, 14)); });
  qs('#cTipo').onchange = () => {
    const tipo = qs('#cTipo').value;
    const doc = qs('#cDocumento');
    doc.placeholder = tipo === 'pj' ? '00.000.000/0000-00' : '000.000.000-00';
    doc.value = formatDocumento(onlyDigits(doc.value).slice(0, tipo === 'pj' ? 14 : 11));
  };
  qs('#cTipo').dispatchEvent(new Event('change'));

  qs('#cPlanoId').onchange = () => {
    const id = qs('#cPlanoId').value;
    qs('#cPlanoPersonalizadoRow').style.display = id === 'personalizado' ? '' : 'none';
    const plano = planoById(id);
    if (plano) qs('#cValorPlano').value = plano.valor;
  };
  const atualizarRecVisivel = () => {
    const rec = qs('#cRecorrente').checked;
    qs('#cRecorrenciaRow').style.display = rec ? '' : 'none';
    qs('#cFormaRecRow').style.display = rec ? '' : 'none';
  };
  qs('#cRecorrente').onchange = atualizarRecVisivel;
  qs('#cTipoCobranca').onchange = () => {
    qs('#cDivisaoRow').style.display = qs('#cTipoCobranca').value === 'dividida' ? '' : 'none';
  };
  qs('#cFormaRec').onchange = atualizarRecVisivel;
  qs('#clientForm').onsubmit = (e) => {
    e.preventDefault();

    const nome = qs('#cNome').value.trim();
    if (nome.length < 2) {
      avisar('Digite o nome completo do cliente.');
      return;
    }

    const telefoneDigits = onlyDigits(qs('#cTelefone').value);
    if (telefoneDigits.length !== 10 && telefoneDigits.length !== 11) {
      avisar('Confira o telefone: informe DDD + número (ex.: (45) 99999-8888).');
      return;
    }

    const emailVal = qs('#cEmail').value.trim();
    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      avisar('Esse e-mail não parece válido. Confira ou deixe em branco.');
      return;
    }

    const documentoDigits = onlyDigits(qs('#cDocumento').value);
    const tipoCliente = qs('#cTipo').value;
    if (documentoDigits && !documentoValido(documentoDigits, tipoCliente)) {
      avisar(tipoCliente === 'pj' ? 'Informe um CNPJ válido.' : 'Informe um CPF válido.');
      return;
    }

    let pastaDocumentos = qs('#cPasta').value.trim();
    if (pastaDocumentos && !/^https?:\/\//i.test(pastaDocumentos)) {
      pastaDocumentos = 'https://' + pastaDocumentos;
    }

    const planoId = qs('#cPlanoId').value;
    let planoNome = '';
    if (planoId === 'personalizado') {
      planoNome = qs('#cPlanoPersonalizado').value.trim();
      if (!planoNome) {
        avisar('Digite o nome do plano personalizado.');
        return;
      }
    } else if (planoId) {
      planoNome = planoById(planoId).nome;
    }

    const valorPlanoRaw = qs('#cValorPlano').value;
    if (valorPlanoRaw !== '' && Number(valorPlanoRaw) < 0) {
      avisar('O valor do plano não pode ser negativo.');
      return;
    }

    const recorrente = qs('#cRecorrente').checked;
    if (recorrente && !(Number(valorPlanoRaw) > 0)) {
      avisar('Pra lançar a mensalidade todo mês, informe o valor do plano (R$/mês).');
      return;
    }

    const indicadoPor = qs('#cIndicadoPor').value;
    if (editing && indicadoPor === editing.id) {
      avisar('Um cliente não pode ser indicado por ele mesmo.');
      return;
    }

    const divididaCli = qs('#cTipoCobranca').value === 'dividida';
    const divNome1 = qs('#cDivNome1').value.trim();
    const divNome2 = qs('#cDivNome2').value.trim();
    const divPct1 = Number(qs('#cDivPct1').value);
    if (divididaCli) {
      if (!divNome1 || !divNome2) { avisar('Informe o nome das duas pessoas que dividem a cobrança.'); return; }
      if (!(divPct1 > 0 && divPct1 < 100)) { avisar('A parte da 1ª pessoa deve ficar entre 0% e 100%.'); return; }
    }

    const clients = getClients();
    const extra = {
      origem: qs('#cOrigem').value === 'orvyn' ? 'orvyn' : 'pessoal',
      tipo: tipoCliente,
      documento: documentoDigits,
      cidade: qs('#cCidade').value.trim(),
      endereco: qs('#cEndereco').value.trim(),
      pastaDocumentos,
      dataNascimento: qs('#cNascimento').value || null,
      emergenciaNome: qs('#cEmergenciaNome').value.trim(),
      emergenciaParentesco: qs('#cEmergenciaParentesco').value.trim(),
      emergenciaTelefone: onlyDigits(qs('#cEmergenciaTelefone').value) || null,
      clienteDesde: qs('#cDesde').value || null,
      planoId: planoId || null,
      plano: planoNome,
      valorPlano: valorPlanoRaw === '' ? null : Number(valorPlanoRaw),
      indicadoPor: indicadoPor || null,
      indicadoPorTexto: qs('#cIndicadoPorTexto').value.trim(),
      recorrente,
      diaVencimento: diaVencimentoValido(qs('#cDiaVenc').value),
      recorrenciaInicio: qs('#cRecInicio').value || todayISO().slice(0, 7),
      usaSistema: qs('#cUsaSistema').checked,
      formaPagamentoRecorrente: qs('#cFormaRec').value,
      cobrancaDividida: divididaCli,
      divisao: divididaCli ? { nome1: divNome1, nome2: divNome2, pct1: divPct1 } : null
    };
    if (editing) {
      const idx = clients.findIndex(c => c.id === editing.id);
      clients[idx] = { ...editing, nome, telefone: telefoneDigits, email: emailVal, obs: qs('#cObs').value.trim(), ...extra };
    } else {
      clients.push({ id: uid(), nome, telefone: telefoneDigits, email: emailVal, obs: qs('#cObs').value.trim(), projetos: [], ...extra });
    }
    saveClients(clients);
    closeModal();
    if (onSaved) onSaved(); else renderClientes();
  };
}

// ---------- DETALHE DO CLIENTE (dados + projetos + cobranças + reuniões) ----------
function renderClienteDetalhe(clientId) {
  const client = clientById(clientId);
  if (!client) { navigate('clientes'); return; }
  currentDetailClientId = clientId;
  applyDashboardValuesVisibility(false);
  if (!client.projetos) client.projetos = [];

  const charges = getCharges().filter(c => c.clientId === clientId).sort((a, b) => b.vencimento.localeCompare(a.vencimento));
  const meetings = getMeetings().filter(m => m.clientId === clientId).sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));

  const statusLabel = { andamento: 'Em andamento', concluido: 'Concluído', pausado: 'Pausado' };
  const statusClass = { andamento: 'stamp-pendente', concluido: 'stamp-pago', pausado: 'stamp-pausado' };

  const settings = getSettings();
  const indicadorNome = client.indicadoPor
    ? (clientById(client.indicadoPor) ? clientById(client.indicadoPor).nome : 'Cliente removido')
    : (client.indicadoPorTexto || '—');
  const indicados = getClients().filter(c => c.indicadoPor === client.id);
  const descontoPorIndicacao = Number(settings.valorDescontoIndicacao) || 0;
  const descontoTotal = indicados.length * descontoPorIndicacao;

  qs('#main').innerHTML = `
    <button class="btn btn-ghost btn-sm" id="btnVoltarClientes" style="margin-bottom:18px;">← Voltar para clientes</button>

    <div class="view-header">
      <div>
        <div class="view-title">${escapeHtml(client.nome)}</div>
        <div class="view-desc">
          ${escapeHtml(client.telefone)} ${client.email ? '· ' + escapeHtml(client.email) : ''}
          ${client.tipo ? '· ' + (client.tipo === 'pj' ? 'Pessoa jurídica' : 'Pessoa física') : ''}
          ${client.documento ? '· ' + escapeHtml(formatDocumento(client.documento)) : ''}
        </div>
        <div class="view-desc">
          ${client.cidade ? escapeHtml(client.cidade) : ''}${client.endereco ? (client.cidade ? ' · ' : '') + escapeHtml(client.endereco) : ''}
          ${client.clienteDesde ? (client.cidade || client.endereco ? ' · ' : '') + 'Cliente desde ' + formatDateBR(client.clienteDesde) : ''}
        </div>
        <div class="view-desc">
          ${client.dataNascimento ? '🎂 ' + formatDataAniversario(client.dataNascimento) : ''}
          ${client.emergenciaNome ? (client.dataNascimento ? ' · ' : '') + '🆘 ' + escapeHtml(client.emergenciaNome) + (client.emergenciaParentesco ? ', ' + escapeHtml(client.emergenciaParentesco) : '') + (client.emergenciaTelefone ? ' (' + escapeHtml(client.emergenciaTelefone) + ')' : '') : ''}
        </div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${client.pastaDocumentos ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(client.pastaDocumentos)}" target="_blank" rel="noopener">📁 Pasta de documentos</a>` : ''}
        ${client.dataNascimento ? `<button class="btn btn-whatsapp btn-sm" id="btnFelicitar">🎉 Enviar felicitações</button>` : ''}
        <button class="btn btn-ghost btn-sm" id="btnEditarNoDetalhe">Editar dados</button>
        <button class="btn btn-primary btn-sm" id="btnNovaReuniaoDetalhe">+ Reunião</button>
      </div>
    </div>

    ${client.obs ? `<p class="view-desc" style="margin:-14px 0 22px;">${escapeHtml(client.obs)}</p>` : ''}

    ${blocoCicloCliente(client, charges)}

    <div class="section-title">Plano e indicações</div>
    <div class="cards-grid cards-grid-3" style="margin-bottom:16px;">
      <div class="stat-card">
        <div class="stat-label">Plano</div>
        <div class="stat-value" style="font-size:16px;">${client.plano ? escapeHtml(client.plano) : '—'}</div>
        ${client.valorPlano != null ? `<div class="view-desc" style="margin-top:4px;">${formatCurrency(client.valorPlano)}/mês</div>` : ''}
        ${client.cobrancaDividida && client.divisao ? `<div class="view-desc" style="margin-top:4px;">👥 Cobrança dividida: ${escapeHtml(client.divisao.nome1)} (${client.divisao.pct1}%) e ${escapeHtml(client.divisao.nome2)} (${Math.round((100 - client.divisao.pct1) * 100) / 100}%)</div>` : ''}
        ${client.recorrente ? `<div class="view-desc" style="margin-top:4px;">🔁 Lançamento automático, vence dia ${diaVencimentoValido(client.diaVencimento)} · paga via ${{ pix: 'Pix', boleto: 'boleto', cartao: 'cartão' }[formaRecorrenciaDoCliente(client)]}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">Indicado por</div>
        <div class="stat-value" style="font-size:16px;">${escapeHtml(indicadorNome)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Indicações feitas</div>
        <div class="stat-value emerald" style="font-size:16px;">${indicados.length}</div>
        ${descontoTotal > 0 ? `<div class="view-desc" style="margin-top:4px;">${formatCurrency(descontoTotal)} em desconto acumulado</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">Mensalidades isentas</div>
        <div class="stat-value emerald" style="font-size:16px;">${Number(client.isencoesDisponiveis) || 0} disponível(is)</div>
        <div class="view-desc" style="margin-top:4px;">${Number(client.isencoesGanhas) || 0} ganha(s) · ${Number(client.isencoesUsadas) || 0} usada(s)</div>
      </div>
    </div>
    ${indicados.length > 0 ? `
      <div class="ledger" style="margin-bottom:30px;">
        ${indicados.map(c => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">indicado(a) por ${escapeHtml(client.nome)}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver</button>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${client.valorPlano ? `
      <div class="section-title">Pagamento antecipado (com desconto)</div>
      <div class="ledger" style="margin-bottom:30px;">
        ${DESCONTOS_PERIODICIDADE.map(d => {
          const calc = calcularAntecipado(client.valorPlano, d.meses, d.desconto);
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${d.label} (${d.meses} meses) — ${(d.desconto * 100).toFixed(0)}% de desconto</div>
              <div class="ledger-sub">De ${formatCurrency(calc.semDesconto)} por ${formatCurrency(calc.comDesconto)} · economia de ${formatCurrency(calc.economia)}</div>
            </div>
            <div class="ledger-value">${formatCurrency(calc.comDesconto)}</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-lancar-antecipado="${d.meses}">Lançar cobrança</button>
            </div>
          </div>`;
        }).join('')}
      </div>
    ` : ''}

    <div class="section-title" style="display:flex; align-items:center; justify-content:space-between;">
      <span>O que está sendo desenvolvido</span>
      <button class="btn btn-ghost btn-sm" id="btnNovoProjeto">+ Projeto</button>
    </div>
    ${client.projetos.length === 0 ? emptyState('Nada cadastrado ainda', 'Registre o que você está desenvolvendo ou já entregou para este cliente.') : `
      <div class="ledger" style="margin-bottom:30px;">
        ${client.projetos.slice().reverse().map(p => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(p.titulo)}</div>
              ${p.descricao ? `<div class="ledger-sub">${escapeHtml(p.descricao)}</div>` : ''}
            </div>
            <span class="stamp-badge ${statusClass[p.status]}">${statusLabel[p.status]}</span>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-proj="${p.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-proj="${p.id}">Excluir</button>
            </div>
          </div>
        `).join('')}
      </div>
    `}

    <div class="section-title">Cobranças deste cliente</div>
    <div style="margin-bottom:30px;">
      ${charges.length === 0 ? emptyState('Nenhuma cobrança', 'Ainda não há cobranças lançadas para este cliente.') : renderChargesComPagas(charges, { compact: false })}
    </div>

    <div class="section-title">Reuniões com este cliente</div>
    ${meetings.length === 0 ? emptyState('Nenhuma reunião', 'Agende a primeira reunião com este cliente.') : `
      <div class="ledger">
        ${meetings.map(m => renderMeetingRow(m)).join('')}
      </div>
    `}
  `;

  qs('#btnVoltarClientes').onclick = () => navigate('clientes');
  qs('#btnEditarNoDetalhe').onclick = () => openClientModal(client.id, () => renderClienteDetalhe(client.id));
  const btnFelicitar = qs('#btnFelicitar');
  if (btnFelicitar) btnFelicitar.onclick = () => openSendWhatsappModal(`Enviar felicitações — ${client.nome}`, client, buildBirthdayMessage(client));
  qs('#btnNovoProjeto').onclick = () => openProjectModal(client.id);
  qs('#btnNovaReuniaoDetalhe').onclick = () => openMeetingModal(null, client.id, () => renderClienteDetalhe(client.id));
  qsa('[data-lancar-antecipado]').forEach(b => b.onclick = () => {
    const meses = Number(b.dataset.lancarAntecipado);
    const d = DESCONTOS_PERIODICIDADE.find(x => x.meses === meses);
    const calc = calcularAntecipado(client.valorPlano, d.meses, d.desconto);
    openChargeModal({
      clientId: client.id,
      descricao: `${d.label} (${d.meses} meses) — ${client.plano || 'plano'} com ${(d.desconto * 100).toFixed(0)}% de desconto`,
      tipo: 'mensalidade',
      valor: calc.comDesconto
    }, () => renderClienteDetalhe(client.id));
  });
  qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
  qsa('[data-edit-proj]').forEach(b => b.onclick = () => openProjectModal(client.id, b.dataset.editProj));
  qsa('[data-del-proj]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir este projeto?')) {
      const c = clientById(client.id);
      c.projetos = c.projetos.filter(p => p.id !== b.dataset.delProj);
      const clients = getClients();
      saveClients(clients.map(x => x.id === c.id ? c : x));
      renderClienteDetalhe(client.id);
    }
  });
  ligarCicloCliente(client);
  bindChargeActions();
  bindMeetingActions(() => renderClienteDetalhe(client.id));
}

function openProjectModal(clientId, projectId) {
  const client = clientById(clientId);
  const editing = projectId ? client.projetos.find(p => p.id === projectId) : null;

  openModal(`
    <div class="modal-title">${editing ? 'Editar projeto' : 'Novo projeto'}</div>
    <form id="projForm">
      <div class="field">
        <label class="field-label">Título</label>
        <input class="input" id="pTitulo" placeholder="Ex: Site institucional" required value="${editing ? escapeHtml(editing.titulo) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Descrição (opcional)</label>
        <textarea class="input" id="pDescricao" style="min-height:70px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="field">
        <label class="field-label">Status</label>
        <select class="input" id="pStatus">
          <option value="andamento" ${editing && editing.status === 'andamento' ? 'selected' : ''}>Em andamento</option>
          <option value="concluido" ${editing && editing.status === 'concluido' ? 'selected' : ''}>Concluído</option>
          <option value="pausado" ${editing && editing.status === 'pausado' ? 'selected' : ''}>Pausado</option>
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelProj">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelProj').onclick = closeModal;
  qs('#projForm').onsubmit = (e) => {
    e.preventDefault();
    const titulo = qs('#pTitulo').value.trim();
    if (!titulo) return;
    if (!client.projetos) client.projetos = [];
    if (editing) {
      Object.assign(editing, { titulo, descricao: qs('#pDescricao').value.trim(), status: qs('#pStatus').value });
    } else {
      client.projetos.push({ id: uid(), titulo, descricao: qs('#pDescricao').value.trim(), status: qs('#pStatus').value });
    }
    saveClients(getClients().map(c => c.id === client.id ? client : c));
    closeModal();
    renderClienteDetalhe(client.id);
  };
}
