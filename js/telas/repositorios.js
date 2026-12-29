/* Tela: Repositórios */

// ---------- REPOSITÓRIOS DOS CLIENTES + BLOQUEIO POR FALTA DE PAGAMENTO ----------
// Cada cliente pode ter um ou mais repositórios (link). Se o pagamento não foi
// identificado (venceu e já passou das 18h do dia, ou está atrasado), o cliente
// aparece em destaque: dá pra abrir o repositório direto dali, fazer o bloqueio
// e registrar aqui que ele foi bloqueado (e depois liberar, após o pagamento).
let _repoFiltro = { busca: '', filtro: 'todos' };

function normalizarUrlRepo(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try {
    const x = new URL(u);
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch (e) { return ''; }
}

// Cobrança em aberto cujo pagamento "não foi identificado": venceu antes de hoje,
// ou vence hoje e já passou das 18h.
function cobrancaNaoIdentificada(client) {
  const hoje = hojeLocalISO();
  const passou18 = new Date().getHours() >= 18;
  return getCharges()
    .filter(c => c.clientId === client.id && c.status !== 'pago' && !c.isenta && Number(c.valor) > 0 &&
      c.vencimento && (c.vencimento < hoje || (c.vencimento === hoje && passou18)))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] || null;
}

function dataHoraBR(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}h`;
}

function statusRepositorio(client) {
  const bloqueado = !!(client.bloqueio && client.bloqueio.ativo);
  const pend = cobrancaNaoIdentificada(client);
  if (bloqueado && !pend) return { chave: 'liberar', prioridade: 1, bloqueado, pend };
  if (bloqueado) return { chave: 'bloqueado', prioridade: 2, bloqueado, pend };
  if (pend) return { chave: 'atencao', prioridade: 0, bloqueado, pend };
  return { chave: 'ok', prioridade: 3, bloqueado, pend };
}

function renderRepositorios() {
  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Repositórios</div>
        <div class="view-desc">Acesse o repositório de cada cliente e controle o bloqueio quando o pagamento não for identificado</div>
      </div>
      <button class="btn btn-ghost" id="btnRepAddCli">+ Adicionar cliente à tela</button>
    </div>
    <div class="field-row" style="margin-bottom:14px;">
      <div class="field">
        <input class="input" id="repBusca" placeholder="Buscar cliente..." value="${escapeHtml(_repoFiltro.busca)}">
      </div>
      <div class="field">
        <select class="input" id="repFiltro">
          <option value="todos" ${_repoFiltro.filtro === 'todos' ? 'selected' : ''}>Todos os clientes</option>
          <option value="atencao" ${_repoFiltro.filtro === 'atencao' ? 'selected' : ''}>Pagamento não identificado</option>
          <option value="bloqueados" ${_repoFiltro.filtro === 'bloqueados' ? 'selected' : ''}>Bloqueados</option>
        </select>
      </div>
    </div>
    <div id="repLista"></div>
  `;

  function pintar() {
    const busca = _repoFiltro.busca.trim().toLowerCase();
    let lista = getClients()
      .filter(c => !c.repoOculto)
      .map(c => ({ c, st: statusRepositorio(c) }))
      .filter(x => !busca || String(x.c.nome || '').toLowerCase().includes(busca));
    if (_repoFiltro.filtro === 'atencao') lista = lista.filter(x => x.st.chave === 'atencao');
    if (_repoFiltro.filtro === 'bloqueados') lista = lista.filter(x => x.st.bloqueado);
    lista.sort((a, b) => a.st.prioridade - b.st.prioridade || String(a.c.nome).localeCompare(String(b.c.nome)));

    const atencao = getClients().filter(c => !c.repoOculto && statusRepositorio(c).chave === 'atencao').length;
    const aviso = atencao
      ? `<div class="view-desc" style="margin-bottom:12px; color:var(--brick); font-weight:600;">⚠️ ${atencao} cliente${atencao > 1 ? 's' : ''} com pagamento não identificado</div>`
      : '';

    qs('#repLista').innerHTML = aviso + (lista.length === 0
      ? emptyState('Nenhum cliente aqui', 'Nada encontrado com esse filtro.')
      : `<div class="ledger">${lista.map(({ c, st }) => {
        const repos = (c.repositorios || []).filter(r => r && r.url);
        let badge, info = '';
        if (st.chave === 'atencao') {
          badge = '<span class="stamp-badge stamp-atrasado">Pagamento não identificado</span>';
          info = `${escapeHtml(st.pend.descricao || 'Cobrança')} · venceu ${formatDateBR(st.pend.vencimento)} · ${formatCurrency(st.pend.valor)}`;
        } else if (st.chave === 'bloqueado') {
          badge = '<span class="stamp-badge stamp-atrasado">🔒 Bloqueado</span>';
          info = `desde ${dataHoraBR(c.bloqueio.desde)} · pagamento ainda não identificado`;
        } else if (st.chave === 'liberar') {
          badge = '<span class="stamp-badge stamp-pendente">🔒 Bloqueado — pago, liberar</span>';
          info = `bloqueado desde ${dataHoraBR(c.bloqueio.desde)} · pagamento identificado, liberar em até 48h`;
        } else {
          badge = '<span class="stamp-badge stamp-pago">Em dia</span>';
          if (c.bloqueio && c.bloqueio.liberadoEm) info = `liberado em ${dataHoraBR(c.bloqueio.liberadoEm)}`;
        }
        const links = repos.length
          ? repos.map(r => `<a class="btn btn-ghost btn-sm" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(r.nome || 'Repositório')}</a>`).join('')
          : '';
        return `
          <div class="ledger-row" style="flex-wrap:wrap;">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">${info || (repos.length ? '' : 'Nenhum repositório cadastrado')}</div>
            </div>
            ${badge}
            <div class="ledger-actions" style="flex-wrap:wrap;">
              ${links}
              <button class="btn btn-ghost btn-sm" data-repos-edit="${c.id}">${repos.length ? 'Editar links' : '+ Repositório'}</button>
              ${st.bloqueado
                ? `<button class="btn btn-ghost btn-sm" data-repo-avisar="${c.id}:bloqueio">📩 Avisar bloqueio</button><button class="btn btn-primary btn-sm" data-repo-liberar="${c.id}">Liberar</button>`
                : `<button class="btn btn-danger btn-sm" data-repo-bloquear="${c.id}">Marcar bloqueado</button>`}
              ${!st.bloqueado && c.bloqueio && c.bloqueio.liberadoEm ? `<button class="btn btn-ghost btn-sm" data-repo-avisar="${c.id}:liberacao">📩 Avisar liberação</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-repo-ocultar="${c.id}" title="Tira o cliente desta tela (não exclui o cliente)">Remover da tela</button>
            </div>
          </div>`;
      }).join('')}</div>`);

    qsa('[data-repos-edit]').forEach(b => b.onclick = () => openRepositoriosModal(b.dataset.reposEdit, pintar));
    qsa('[data-repo-avisar]').forEach(b => b.onclick = () => { const [id, tipo] = b.dataset.repoAvisar.split(':'); openAvisoSistemaWhatsappModal(id, tipo); });
    qsa('[data-repo-ocultar]').forEach(b => b.onclick = async () => {
      const cli = clientById(b.dataset.repoOcultar);
      if (!await confirmar(`Tirar ${cli.nome} desta tela?\n\nO cliente NÃO é excluído, só deixa de aparecer em Repositórios. Você pode trazer de volta em "+ Adicionar cliente à tela".`)) return;
      saveClients(getClients().map(x => x.id === cli.id ? { ...x, repoOculto: true } : x));
      pintar();
    });
    qsa('[data-repo-bloquear]').forEach(b => b.onclick = async () => {
      const cli = clientById(b.dataset.repoBloquear);
      if (!await confirmar(`Registrar o bloqueio de ${cli.nome}?\n\n(Faça o bloqueio no repositório e confirme aqui para ficar registrado.)`)) return;
      saveClients(getClients().map(x => x.id === cli.id
        ? { ...x, bloqueio: { ativo: true, desde: new Date().toISOString(), liberadoEm: null } } : x));
      pintar();
      openAvisoSistemaWhatsappModal(cli.id, 'bloqueio');
    });
    qsa('[data-repo-liberar]').forEach(b => b.onclick = async () => {
      const cli = clientById(b.dataset.repoLiberar);
      const aindaPend = cobrancaNaoIdentificada(cli);
      if (aindaPend && !await confirmar(`${cli.nome} ainda tem cobrança em aberto sem pagamento identificado. Liberar mesmo assim?`)) return;
      saveClients(getClients().map(x => x.id === cli.id
        ? { ...x, bloqueio: { ...(x.bloqueio || {}), ativo: false, liberadoEm: new Date().toISOString() } } : x));
      pintar();
      openAvisoSistemaWhatsappModal(cli.id, 'liberacao');
    });
  }

  qs('#btnRepAddCli').onclick = () => openAdicionarClientesRepoModal(pintar);
  qs('#repBusca').oninput = (e) => { _repoFiltro.busca = e.target.value; pintar(); };
  qs('#repFiltro').onchange = (e) => { _repoFiltro.filtro = e.target.value; pintar(); };
  pintar();
}

function openAdicionarClientesRepoModal(onSaved) {
  const ocultos = getClients().filter(c => c.repoOculto).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  openModal(`
    <div class="modal-title">Adicionar cliente à tela</div>
    ${ocultos.length === 0
      ? `<div class="view-desc" style="margin-bottom:14px;">Todos os clientes já estão na tela. Para tirar algum, use <b>Remover da tela</b> na linha dele.</div>
         <div class="modal-actions"><button type="button" class="btn btn-ghost" id="btnRepAddFechar">Fechar</button></div>`
      : `<form id="repAddForm">
          <div class="view-desc" style="margin-bottom:10px;">Marque os clientes que devem voltar para a tela de Repositórios.</div>
          <div style="max-height:320px; overflow:auto; margin-bottom:14px;">
            ${ocultos.map(c => `
              <label style="display:flex; align-items:center; gap:8px; padding:6px 0; font-size:14px; cursor:pointer;">
                <input type="checkbox" class="rep-add-chk" value="${c.id}">
                <span>${escapeHtml(c.nome)}</span>
              </label>`).join('')}
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" id="btnRepAddFechar">Cancelar</button>
            <button type="submit" class="btn btn-primary">Adicionar</button>
          </div>
        </form>`}
  `);
  qs('#btnRepAddFechar').onclick = closeModal;
  const form = qs('#repAddForm');
  if (form) form.onsubmit = (e) => {
    e.preventDefault();
    const ids = qsa('.rep-add-chk').filter(x => x.checked).map(x => x.value);
    if (!ids.length) { closeModal(); return; }
    saveClients(getClients().map(x => ids.includes(x.id) ? { ...x, repoOculto: false } : x));
    closeModal();
    if (onSaved) onSaved();
  };
}

function openRepositoriosModal(clientId, onSaved) {
  const cli = clientById(clientId);
  if (!cli) return;
  openModal(`
    <div class="modal-title">Repositórios — ${escapeHtml(cli.nome)}</div>
    <form id="repForm">
      <div id="repRows"></div>
      <button type="button" class="btn btn-ghost btn-sm" id="btnRepAdd" style="margin-bottom:14px;">+ Adicionar outro link</button>
      <div class="view-desc" style="margin-bottom:10px;">Cole o link do repositório (GitHub, painel de hospedagem etc.). Use o ✕ para excluir um link e + Adicionar outro link para incluir mais.</div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnRepCancel">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  `);
  const rows = qs('#repRows');
  function addRow(nome, url) {
    const div = document.createElement('div');
    div.className = 'field-row';
    div.innerHTML = `
      <div class="field"><input class="input rep-nome" placeholder="Nome (ex: Site)" value="${escapeHtml(nome || '')}"></div>
      <div class="field"><input class="input rep-url" placeholder="https://github.com/..." value="${escapeHtml(url || '')}"></div>
      <button type="button" class="btn btn-danger btn-sm rep-del" title="Excluir este link" style="align-self:flex-start;">✕</button>`;
    div.querySelector('.rep-del').onclick = () => div.remove();
    rows.appendChild(div);
  }
  const atuais = (cli.repositorios || []).filter(r => r && r.url);
  (atuais.length ? atuais : [{}]).forEach(r => addRow(r.nome, r.url));
  qs('#btnRepAdd').onclick = () => addRow('', '');
  qs('#btnRepCancel').onclick = closeModal;
  qs('#repForm').onsubmit = (e) => {
    e.preventDefault();
    const lista = [];
    let invalido = false;
    qsa('#repRows .field-row').forEach(row => {
      const nome = row.querySelector('.rep-nome').value.trim();
      const bruto = row.querySelector('.rep-url').value.trim();
      if (!bruto) return;
      const url = normalizarUrlRepo(bruto);
      if (!url) { invalido = true; return; }
      lista.push({ nome: nome || 'Repositório', url });
    });
    if (invalido) { avisar('Um dos links não parece válido. Confira e tente de novo.'); return; }
    saveClients(getClients().map(x => x.id === cli.id ? { ...x, repositorios: lista } : x));
    closeModal();
    if (onSaved) onSaved();
  };
}
