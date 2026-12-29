/* Tela: Tickets */

// ---------- TICKETS (solicitações dos clientes) ----------
// Fluxo: Aberto (prazo de 7 dias úteis) → Em andamento → Concluído (mostra o tempo gasto).
// A cada etapa abre a mensagem pronta pro cliente (você só clica em enviar no WhatsApp).
// Merge/descrição técnica ficam só na visão interna — não vão pro cliente.
const TICKET_PRIORIDADES = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };
const TICKET_PRIORIDADE_STAMP = { baixa: 'stamp-pausado', media: 'stamp-pendente', alta: 'stamp-atrasado', urgente: 'stamp-atrasado' };
const TICKET_STATUS = { aberto: 'Aberto', em_andamento: 'Em andamento', concluido: 'Concluído' };
const TICKET_STATUS_STAMP = { aberto: 'stamp-pausado', em_andamento: 'stamp-pendente', concluido: 'stamp-pago' };
const TICKET_TIPOS = { bug: '🐞 Bug', manutencao: '🔧 Manutenção', melhoria: '✨ Melhoria' };
const TICKET_TIPOS_TEXTO = { bug: 'Bug', manutencao: 'Manutenção', melhoria: 'Melhoria' };
const ticketTipo = t => TICKET_TIPOS[t.tipo] ? t.tipo : 'manutencao';
let _ticketAba = 'tickets'; // tickets | documentacao
let _ticketTipoFiltro = 'todos';
const TICKET_PRAZO_DIAS_UTEIS = 7; // sábados e domingos não contam (feriados não são considerados)
let _ticketFiltro = 'ativos'; // ativos | aberto | em_andamento | concluido | todos

function addDiasUteis(inicio, n) {
  const d = new Date(inicio);
  let contados = 0;
  while (contados < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) contados++;
  }
  d.setHours(23, 59, 0, 0);
  return d;
}
function ticketProximoNumero() {
  const max = getTickets().reduce((m, t) => Math.max(m, parseInt(String(t.numero).replace(/\D/g, ''), 10) || 0), 0);
  return 'TCK-' + String(max + 1).padStart(4, '0');
}
function formatarDuracao(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  const partes = [];
  if (d) partes.push(`${d} dia${d > 1 ? 's' : ''}`);
  if (h) partes.push(`${h} h`);
  if (m && !d) partes.push(`${m} min`);
  return partes.join(' ') || '1 min';
}
// tempo gasto = do início do atendimento até a conclusão (se nunca foi iniciado, conta da abertura)
function ticketTempoGastoMs(t) {
  if (!t.concluidoEm) return null;
  if (t.tempoManualMs != null && Number(t.tempoManualMs) > 0) return Number(t.tempoManualMs); // ajuste manual
  return new Date(t.concluidoEm) - new Date(t.iniciadoEm || t.abertoEm);
}
// tempo calculado sozinho (ignora o ajuste manual) — usado de referência no formulário
function ticketTempoAutoMs(t) {
  return (t.concluidoEm ? new Date(t.concluidoEm) : new Date()) - new Date(t.iniciadoEm || t.abertoEm);
}
function diasUteisEntre(inicio, fim) {
  const d = new Date(inicio); d.setHours(0, 0, 0, 0);
  const f = new Date(fim); f.setHours(0, 0, 0, 0);
  let n = 0;
  while (d < f) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n++; }
  return n;
}
function primeiroNome(nome) {
  const p = String(nome || '').trim().split(/\s+/)[0] || '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}
function ticketAtrasado(t) { return t.status !== 'concluido' && t.prazoEm && new Date(t.prazoEm) < new Date(); }
function ticketDataISO(iso) { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

function ticketMensagemCliente(t, evento) {
  const cliTk = getClients().find(c => c.id === t.clienteId);
  const trat = cliTk && primeiroNome(cliTk.nome) ? `Prezado(a) *${primeiroNome(cliTk.nome)}*` : 'Prezado cliente';
  const cab = {
    aberto: `${trat}, recebemos a sua solicitação e abrimos o ticket *${t.numero}*. 📩`,
    em_andamento: `${trat}, o ticket *${t.numero}* entrou em *andamento*. 🛠️ Nossa equipe já começou a trabalhar na sua solicitação.`,
    concluido: `${trat}, o ticket *${t.numero}* foi *concluído*. ✅`
  }[evento];
  let msg = `${cab}\n\n📌 *Assunto:* ${t.titulo}\n🏷️ *Tipo:* ${TICKET_TIPOS_TEXTO[ticketTipo(t)]}`;
  if (evento === 'aberto') msg += `\n⚡ *Prioridade:* ${TICKET_PRIORIDADES[t.prioridade] || ''}`;
  if (evento !== 'concluido') msg += `\n📅 *Prazo para conclusão:* até ${formatDateBR(ticketDataISO(t.prazoEm))} ${(() => { const du = diasUteisEntre(t.abertoEm, t.prazoEm); return du > 0 ? ` (até ${du} ${du === 1 ? 'dia útil' : 'dias úteis'})` : ''; })()}`;
  if (evento === 'concluido') msg += `\n⏱️ *Tempo gasto:* ${formatarDuracao(ticketTempoGastoMs(t))}`;
  if (evento === 'concluido' && ticketTipo(t) === 'melhoria') msg += `\n\n📄 Segue em anexo o relatório com os ajustes realizados, para a sua ciência. Acesse o arquivo acima para ver os detalhes.`;
  msg += evento === 'concluido'
    ? `\n\nSe precisar de algo mais, é só abrir uma nova solicitação. 🙏`
    : `\n\nAvisaremos você a cada atualização. 🙏`;
  return `${msg}\n\n${rodapeAutomaticoTexto()}`;
}
function ticketNotificar(ticketId, evento) {
  const t = getTickets().find(x => x.id === ticketId);
  if (!t) return;
  const cli = clientById(t.clienteId);
  if (!cli) { avisar('Cliente do ticket não encontrado.'); return; }
  const comRelatorio = evento === 'concluido' && ticketTipo(t) === 'melhoria';
  openSendWhatsappModal(`Avisar cliente — ${t.numero}`, { nome: cli.nome, telefone: cli.telefone || '' }, ticketMensagemCliente(t, evento), () => {
    saveTickets(getTickets().map(x => x.id !== ticketId ? x : { ...x, avisos: [...(x.avisos || []), { evento, em: new Date().toISOString() }] }));
    if (currentView === 'tickets') renderTickets();
  }, comRelatorio ? { pdf: () => gerarRelatorioMelhoriaPDF(ticketId) } : undefined);
}

function ticketIniciar(id) {
  const agora = new Date().toISOString();
  saveTickets(getTickets().map(t => t.id !== id ? t : { ...t, status: 'em_andamento', iniciadoEm: t.iniciadoEm || agora }));
  renderTickets();
  ticketNotificar(id, 'em_andamento');
}


// ---------- PDF: relatório de melhoria (ciência do cliente) ----------
function formatarDocumentoBR(d) {
  const n = String(d || '').replace(/\D/g, '');
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return String(d || '');
}
async function gerarRelatorioMelhoriaPDF(ticketId) {
  const t = getTickets().find(x => x.id === ticketId);
  if (!t) throw new Error('Ticket não encontrado.');
  const cli = clientById(t.clienteId) || { nome: 'Cliente' };
  const { doc, page, f, cor, W, H, M, yInicio, rodape, texto, orvyn, rodapeTexto } = await pdfCriarBase(`Relatório de melhoria — ${t.numero}`, 'RELATÓRIO DE MELHORIA', { marca: marcaPdfDoCliente(cli) });
  const largura = W - 2 * M;
  let pg = page, y = yInicio - 34;
  const T = (txt, x, yy, size, font, color) => pg.drawText(pdfSeguro(txt), { x, y: yy, size, font, color });
  const rodapeExtra = (p) => {
    p.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.6, color: cor.linha });
    p.drawText(pdfSeguro(rodapeTexto), { x: M, y: 54, size: 8.5, font: f.reg, color: cor.suave });
    if (orvyn) { const sl = pdfSeguro(ORVYN_SLOGAN); p.drawText(sl, { x: W - M - f.bold.widthOfTextAtSize(sl, 8.5), y: 42, size: 8.5, font: f.bold, color: cor.azul }); }
  };
  const garantir = (altura) => {
    if (y - altura < 90) { pg = doc.addPage([W, H]); rodapeExtra(pg); y = H - M; }
  };
  const bloco = (titulo, corpo) => {
    const linhas = pdfQuebrar(corpo || '—', f.reg, 11, largura);
    garantir(40);
    T(titulo, M, y, 8, f.bold, cor.suave); y -= 15;
    linhas.forEach(l => { garantir(16); T(l, M, y, 11, f.reg, cor.tinta); y -= 15.5; });
    y -= 12;
  };

  T('Melhoria realizada', M, y, 24, f.bold, cor.tinta); y -= 20;
  T(`${t.numero} · ${t.titulo}`, M, y, 11, f.reg, cor.suave); y -= 22;

  // dados do cliente
  const linhasCli = [
    ['CLIENTE', cli.nome], ['CPF/CNPJ', formatarDocumentoBR(cli.documento) || '—'],
    ['E-MAIL', cli.email || '—'], ['CIDADE', cli.cidade || '—']
  ];
  const altCard = 110;
  pg.drawRectangle({ x: M, y: y - altCard, width: largura, height: altCard, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.8 });
  linhasCli.forEach(([rot, val], i) => {
    const x = M + 16 + (i % 2) * (largura * 0.5), yy = y - 22 - Math.floor(i / 2) * 46;
    T(rot, x, yy, 8, f.bold, cor.suave);
    T(pdfQuebrar(val, f.reg, 11.5, largura * 0.5 - 24)[0] || '', x, yy - 15, 11.5, f.reg, cor.tinta);
  });
  y -= altCard + 22;

  // datas e responsáveis
  const gasto = ticketTempoGastoMs(t);
  const datas = [
    ['SOLICITADO EM', dataHoraBR(t.abertoEm)],
    ['INÍCIO DO ATENDIMENTO', t.iniciadoEm ? dataHoraBR(t.iniciadoEm) : '—'],
    ['CONCLUÍDO EM', t.concluidoEm ? dataHoraBR(t.concluidoEm) : '—'],
    ['TEMPO GASTO', gasto != null ? formatarDuracao(gasto) : '—']
  ];
  datas.forEach(([rot, val], i) => {
    const x = M + (i % 2) * (largura * 0.5), yy = y - Math.floor(i / 2) * 40;
    T(rot, x, yy, 8, f.bold, cor.suave); T(val, x, yy - 15, 11.5, f.reg, cor.tinta);
  });
  y -= 80;
  T('RESPONSÁVEL TÉCNICO', M, y, 8, f.bold, cor.suave); T(t.responsavelTecnico || '—', M, y - 15, 11.5, f.reg, cor.tinta);
  T('DESENVOLVIMENTO', M + largura * 0.5, y, 8, f.bold, cor.suave); T(t.responsavelDev || '—', M + largura * 0.5, y - 15, 11.5, f.reg, cor.tinta);
  y -= 46;

  pg.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.6, color: cor.linha });
  y -= 14;
  bloco('SOLICITAÇÃO', t.descricao || t.titulo);
  bloco('AJUSTES REALIZADOS', t.resumoCliente);
  garantir(40);
  T('Este relatório registra, para a sua ciência, os ajustes realizados na sua solicitação.', M, y, 9.5, f.reg, cor.suave);

  rodape();
  const bytes = await doc.save();
  return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: `melhoria-${t.numero}-${nomeArquivoSeguro(cli.nome)}.pdf` };
}

function renderTickets() {
  if (_ticketAba === 'documentacao') { renderTicketsDocumentacao(); return; }
  const todos = getTickets().slice().sort((a, b) => new Date(b.abertoEm) - new Date(a.abertoEm));
  const abertos = todos.filter(t => t.status === 'aberto').length;
  const andamento = todos.filter(t => t.status === 'em_andamento').length;
  const atrasados = todos.filter(ticketAtrasado).length;
  const mes = mesAtualISO();
  const concluidosMes = todos.filter(t => t.status === 'concluido' && String(t.concluidoEm || '').startsWith(mes));
  const mediaMs = concluidosMes.length ? concluidosMes.reduce((s, t) => s + ticketTempoGastoMs(t), 0) / concluidosMes.length : null;

  const filtros = { ativos: 'Em aberto', aberto: 'Abertos', em_andamento: 'Em andamento', concluido: 'Concluídos', todos: 'Todos' };
  const lista = todos.filter(t => (_ticketFiltro === 'todos' ? true : _ticketFiltro === 'ativos' ? t.status !== 'concluido' : t.status === _ticketFiltro) && (_ticketTipoFiltro === 'todos' || ticketTipo(t) === _ticketTipoFiltro));

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Tickets</div>
        <div class="view-desc">O que os clientes solicitam e o que estamos fazendo — prazo de ${TICKET_PRAZO_DIAS_UTEIS} dias úteis e aviso ao cliente em cada etapa</div>
      </div>
      <button class="btn btn-primary" id="btnNovoTicket">+ Novo ticket</button>
    </div>

    ${ticketAbasHtml()}

    <div class="cards-grid">
      <div class="stat-card"><div class="stat-label">Abertos</div><div class="stat-value">${abertos}</div></div>
      <div class="stat-card"><div class="stat-label">Em andamento</div><div class="stat-value">${andamento}</div></div>
      <div class="stat-card"><div class="stat-label">Fora do prazo</div><div class="stat-value ${atrasados ? 'brick' : ''}">${atrasados}</div></div>
      <div class="stat-card"><div class="stat-label">Concluídos no mês${mediaMs != null ? ' · média ' + formatarDuracao(mediaMs) : ''}</div><div class="stat-value">${concluidosMes.length}</div></div>
    </div>

    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:8px;">
      <select class="input" id="tkFiltroTipo" style="max-width:200px;">
        <option value="todos">Todos os tipos</option>
        ${Object.entries(TICKET_TIPOS).map(([k, v]) => `<option value="${k}" ${_ticketTipoFiltro === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </div>
    <div class="tabs" role="tablist">
      ${Object.entries(filtros).map(([k, v]) => `<button class="tab-btn ${_ticketFiltro === k ? 'active' : ''}" data-ticket-filtro="${k}" role="tab">${v}</button>`).join('')}
    </div>

    ${lista.length === 0 ? emptyState(todos.length ? 'Nada neste filtro' : 'Nenhum ticket ainda', todos.length ? 'Troque o filtro acima para ver os outros tickets.' : 'Clique em "+ Novo ticket" para registrar a primeira solicitação de um cliente.') : `
    <div class="ledger">
      ${lista.map(t => {
        const cli = clientById(t.clienteId);
        const atras = ticketAtrasado(t);
        const gasto = ticketTempoGastoMs(t);
        const avisou = ev => (t.avisos || []).some(a => a.evento === ev);
        return `
        <div class="ledger-row ticket-row">
          <div class="ledger-main">
            <div class="ledger-title"><span class="ticket-num">${escapeHtml(t.numero)}</span> ${escapeHtml(t.titulo)} <span class="avulso-tag">${TICKET_TIPOS[ticketTipo(t)]}</span></div>
            <div class="ledger-sub">${escapeHtml(cli ? cli.nome : 'Cliente removido')} · aberto em ${dataHoraBR(t.abertoEm)} · prazo ${formatDateBR(ticketDataISO(t.prazoEm))}${atras ? ' <b style="color:var(--brick);">(fora do prazo)</b>' : ''}${gasto != null ? ' · ⏱️ ' + formatarDuracao(gasto) : ''}</div>
            <div class="ledger-sub">Técnico: ${escapeHtml(t.responsavelTecnico || '—')} · Desenvolvimento: ${escapeHtml(t.responsavelDev || '—')}</div>
            <details class="ticket-details">
              <summary>Detalhes internos</summary>
              <div class="ticket-detail-body">
                <div><b>Descrição:</b> ${escapeHtml(t.descricao || '—')}</div>
                <div><b>Merge / entrega:</b> ${escapeHtml(t.merge || '—')}</div>
                <div><b>O que foi feito:</b> ${escapeHtml(t.resumoTecnico || '—')}</div>
                ${ticketTipo(t) === 'melhoria' ? `<div><b>Texto para o cliente (relatório):</b> ${escapeHtml(t.resumoCliente || '—')}</div>` : ''}
                <div class="ledger-sub" style="margin-top:6px;">
                  Aberto ${dataHoraBR(t.abertoEm)}${t.iniciadoEm ? ' · iniciado ' + dataHoraBR(t.iniciadoEm) : ''}${t.concluidoEm ? ' · concluído ' + dataHoraBR(t.concluidoEm) : ''}
                  ${(t.avisos || []).length ? '<br>Avisos ao cliente: ' + t.avisos.map(a => `${TICKET_STATUS[a.evento]} (${dataHoraBR(a.em)})`).join(', ') : ''}
                </div>
              </div>
            </details>
          </div>
          <span class="stamp-badge ${TICKET_PRIORIDADE_STAMP[t.prioridade] || 'stamp-pausado'}">${TICKET_PRIORIDADES[t.prioridade] || ''}</span>
          <span class="stamp-badge ${TICKET_STATUS_STAMP[t.status]}">${TICKET_STATUS[t.status]}</span>
          <div class="ledger-actions" style="flex-wrap:wrap;">
            ${t.status === 'aberto' ? `<button class="btn btn-primary btn-sm" data-ticket-iniciar="${t.id}">▶ Iniciar</button>` : ''}
            ${t.status !== 'concluido' ? `<button class="btn btn-ghost btn-sm" data-ticket-concluir="${t.id}">✓ Concluir</button>` : ''}
            ${cli ? `<button class="btn btn-whatsapp btn-sm" data-ticket-avisar="${t.id}" title="${t.status === 'concluido' ? 'Abre a mensagem de conclusão (com o PDF, se for melhoria) para enviar de novo' : 'Avisar o cliente sobre a situação atual'}">${t.status === 'concluido' ? (avisou('concluido') ? '↻ Reenviar conclusão' : '📤 Enviar conclusão') : (avisou(t.status) ? '✓ Avisado' : 'Avisar')}</button>` : ''}
            <button class="btn btn-ghost btn-sm" data-ticket-edit="${t.id}">Editar</button>
            <button class="btn btn-danger btn-sm" data-ticket-del="${t.id}">Excluir</button>
          </div>
        </div>`;
      }).join('')}
    </div>`}
  `;

  qs('#btnNovoTicket').onclick = () => openTicketModal();
  ticketAbasBind();
  qs('#tkFiltroTipo').onchange = (e) => { _ticketTipoFiltro = e.target.value; renderTickets(); };
  qsa('[data-ticket-relatorio]').forEach(b => b.onclick = () => {
    const t = getTickets().find(x => x.id === b.dataset.ticketRelatorio);
    const cli = clientById(t.clienteId);
    if (!cli) { avisar('Cliente do ticket não encontrado.'); return; }
    openSendWhatsappModal(`Relatório de melhoria — ${t.numero}`, { nome: cli.nome, telefone: cli.telefone || '' }, ticketMensagemCliente(t, 'concluido'), null, { pdf: () => gerarRelatorioMelhoriaPDF(t.id) });
  });
  qsa('[data-ticket-filtro]').forEach(b => b.onclick = () => { _ticketFiltro = b.dataset.ticketFiltro; renderTickets(); });
  qsa('[data-ticket-iniciar]').forEach(b => b.onclick = () => ticketIniciar(b.dataset.ticketIniciar));
  qsa('[data-ticket-concluir]').forEach(b => b.onclick = () => openTicketModal(b.dataset.ticketConcluir, { concluir: true }));
  qsa('[data-ticket-avisar]').forEach(b => b.onclick = () => ticketNotificar(b.dataset.ticketAvisar, getTickets().find(x => x.id === b.dataset.ticketAvisar).status));
  qsa('[data-ticket-edit]').forEach(b => b.onclick = () => openTicketModal(b.dataset.ticketEdit));
  qsa('[data-ticket-del]').forEach(b => b.onclick = async () => {
    if (!await confirmar('Excluir este ticket?')) return;
    const removido = getTickets().find(t => t.id === b.dataset.ticketDel);
    saveTickets(getTickets().filter(t => t.id !== b.dataset.ticketDel));
    atualizarTela();
    if (removido) avisarExclusao(`${removido.numero} excluído.`, () => saveTickets([...getTickets(), removido]));
  });
}


function ticketAbasHtml() {
  const nDocs = getTickets().filter(ticketTemDocumentacao).length;
  return `<div class="tabs" role="tablist" style="margin-bottom:14px;">
    <button class="tab-btn ${_ticketAba === 'tickets' ? 'active' : ''}" data-ticket-aba="tickets" role="tab">Tickets</button>
    <button class="tab-btn ${_ticketAba === 'documentacao' ? 'active' : ''}" data-ticket-aba="documentacao" role="tab">Documentação <span class="tab-count">${nDocs}</span></button>
  </div>`;
}
function ticketAbasBind() {
  qsa('[data-ticket-aba]').forEach(b => b.onclick = () => { _ticketAba = b.dataset.ticketAba; renderTickets(); });
}
// entra na documentação todo ticket concluído ou que já tenha algo documentado
function ticketTemDocumentacao(t) {
  return t.status === 'concluido' || !!(t.docCausa || t.docArquivos || t.docObservacoes || t.resumoTecnico || t.merge);
}

// Base de conhecimento: o que foi desenvolvido em cada ticket, pra consultar em casos futuros.
function renderTicketsDocumentacao() {
  const itens = getTickets().filter(ticketTemDocumentacao).sort((a, b) => new Date(b.concluidoEm || b.abertoEm) - new Date(a.concluidoEm || a.abertoEm));
  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Tickets</div>
        <div class="view-desc">Documentação do que foi desenvolvido — pesquise por cliente, problema, arquivo ou solução antes de repetir o trabalho</div>
      </div>
    </div>
    ${ticketAbasHtml()}
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
      <input class="input" id="docBusca" placeholder="Buscar na documentação…" style="flex:1; min-width:220px;">
      <select class="input" id="docTipo" style="max-width:200px;">
        <option value="todos">Todos os tipos</option>
        ${Object.entries(TICKET_TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select>
    </div>
    ${itens.length === 0 ? emptyState('Nada documentado ainda', 'Quando você concluir um ticket (ou preencher a documentação técnica nele), ele aparece aqui para consulta.') : `
    <div class="ledger" id="docLista">
      ${itens.map(t => {
        const cli = clientById(t.clienteId);
        const campos = [
          ['Descrição da solicitação', t.descricao], ['Causa / contexto', t.docCausa], ['O que foi feito', t.resumoTecnico],
          ['Arquivos / módulos afetados', t.docArquivos], ['Merge / entrega', t.merge], ['Cuidados para o futuro', t.docObservacoes]
        ];
        const busca = [t.numero, t.titulo, cli && cli.nome, TICKET_TIPOS_TEXTO[ticketTipo(t)], ...campos.map(c => c[1])].join(' ').toLowerCase();
        return `
        <div class="ledger-row ticket-row doc-item" data-tipo="${ticketTipo(t)}" data-busca="${escapeHtml(busca)}">
          <div class="ledger-main">
            <div class="ledger-title"><span class="ticket-num">${escapeHtml(t.numero)}</span> ${escapeHtml(t.titulo)} <span class="avulso-tag">${TICKET_TIPOS[ticketTipo(t)]}</span></div>
            <div class="ledger-sub">${escapeHtml(cli ? cli.nome : 'Cliente removido')} · ${t.concluidoEm ? 'concluído em ' + dataHoraBR(t.concluidoEm) : TICKET_STATUS[t.status]}${ticketTempoGastoMs(t) != null ? ' · ⏱️ ' + formatarDuracao(ticketTempoGastoMs(t)) : ''} · Dev: ${escapeHtml(t.responsavelDev || '—')}</div>
            <details class="ticket-details" open>
              <summary>Documentação</summary>
              <div class="ticket-detail-body">
                ${campos.map(([rot, val]) => `<div><b>${rot}:</b> ${escapeHtml(val || '—')}</div>`).join('')}
              </div>
            </details>
          </div>
          <div class="ledger-actions" style="flex-wrap:wrap;">${cli && t.status === 'concluido' ? `<button class="btn btn-whatsapp btn-sm" data-ticket-avisar="${t.id}" title="Abre a mensagem de conclusão (com o PDF, se for melhoria) para enviar de novo">${(t.avisos || []).some(a => a.evento === 'concluido') ? '↻ Reenviar conclusão' : '📤 Enviar conclusão'}</button>` : ''}<button class="btn btn-ghost btn-sm" data-ticket-edit="${t.id}">Editar</button></div>
        </div>`;
      }).join('')}
    </div>
    <div class="empty-state hidden" id="docVazio"><div class="empty-title">Nenhum resultado</div></div>`}
  `;
  ticketAbasBind();
  qsa('[data-ticket-edit]').forEach(b => b.onclick = () => openTicketModal(b.dataset.ticketEdit));
  qsa('[data-ticket-avisar]').forEach(b => b.onclick = () => ticketNotificar(b.dataset.ticketAvisar, 'concluido'));
  const filtrar = () => {
    const termo = (qs('#docBusca').value || '').trim().toLowerCase(), tipo = qs('#docTipo').value;
    let visiveis = 0;
    qsa('.doc-item').forEach(el => {
      const ok = (tipo === 'todos' || el.dataset.tipo === tipo) && (!termo || el.dataset.busca.includes(termo));
      el.style.display = ok ? '' : 'none';
      if (ok) visiveis++;
    });
    const v = qs('#docVazio'); if (v) v.classList.toggle('hidden', visiveis > 0);
  };
  if (qs('#docBusca')) { qs('#docBusca').addEventListener('input', filtrar); qs('#docTipo').onchange = filtrar; }
}

// ---------- RESUMO RÁPIDO → TICKET (interpretador por regras, sem IA/servidor) ----------
// Lê um texto solto (ou com linhas "Cliente: ...", "Assunto: ...") e devolve os
// campos do ticket que conseguiu deduzir. Tudo é conferido por você antes de salvar.
const TK_PALAVRAS_TIPO = {
  bug: ['erro', 'bug', 'bugado', 'nao funciona', 'nao esta funcionando', 'nao ta funcionando', 'parou de funcionar', 'parou', 'quebrou', 'quebrado', 'travando', 'trava', 'travou', 'falha', 'falhando', 'nao abre', 'nao carrega', 'nao aparece', 'nao consegue', 'nao consigo', 'fora do ar', 'problema', 'bugou', 'sumiu', 'nao envia', 'nao salva'],
  melhoria: ['adicionar', 'adiciona', 'incluir', 'inclui', 'novo ', 'nova ', 'melhorar', 'melhoria', 'criar', 'implementar', 'funcionalidade', 'gostaria', 'queria', 'quero', 'seria bom', 'seria legal', 'sugestao', 'integrar', 'integracao', 'nova pagina', 'novo botao', 'novo campo'],
  manutencao: ['atualizar', 'atualizacao', 'trocar', 'alterar', 'mudar', 'ajustar', 'ajuste', 'renovar', 'dominio', 'hospedagem', 'backup', 'migrar', 'manutencao', 'remover', 'tirar', 'substituir', 'corrigir texto', 'trocar foto', 'trocar imagem', 'certificado', 'ssl']
};
const TK_PALAVRAS_PRIORIDADE = {
  urgente: ['urgente', 'urgencia', 'emergencia', 'critico', 'imediato', 'imediatamente', 'fora do ar', 'parou tudo', 'agora mesmo', 'o mais rapido possivel', 'nao consigo vender', 'nao consegue vender', 'perdendo venda', 'perdendo vendas'],
  alta: ['importante', 'prioridade', 'prioritario', 'o quanto antes', 'quanto antes', 'rapido', 'amanha', 'hoje', 'prejudicando', 'reclamando', 'reclamacao', 'cliente reclamou'],
  baixa: ['sem pressa', 'quando puder', 'quando der', 'baixa prioridade', 'sem urgencia', 'nao e urgente', 'nao tem urgencia', 'com calma', 'sem correria']
};

function ticketInterpretarResumo(texto) {
  const res = { avisos: [] };
  const original = String(texto || '').trim();
  if (!original) return res;

  // 1) linhas rotuladas ("Cliente: Maria", "Assunto: ...")
  const ROTULOS = {
    cliente: 'cliente', assunto: 'titulo', titulo: 'titulo', tipo: 'tipo', prioridade: 'prioridade',
    descricao: 'descricao', causa: 'docCausa', contexto: 'docCausa', arquivos: 'docArquivos', modulos: 'docArquivos',
    cuidados: 'docObservacoes', observacao: 'docObservacoes', observacoes: 'docObservacoes', obs: 'docObservacoes',
    feito: 'resumoTecnico', resumo: 'resumoTecnico', merge: 'merge', pr: 'merge', link: 'merge',
    'tecnico': 'responsavelTecnico', 'responsavel': 'responsavelTecnico', dev: 'responsavelDev', desenvolvedor: 'responsavelDev'
  };
  const rot = {};
  const livres = [];
  original.split(/\r?\n/).forEach(linha => {
    const m = linha.match(/^\s*([A-Za-zÀ-ÿ ]{2,20})\s*[:\-–]\s*(.+)$/);
    const chave = m ? ROTULOS[semAcento(m[1]).trim()] : null;
    if (chave) rot[chave] = (rot[chave] ? rot[chave] + '\n' : '') + m[2].trim();
    else if (linha.trim()) livres.push(linha.trim());
  });
  const corpo = livres.join('\n');
  const tudo = original;
  const t = ' ' + semAcento(tkNormalizarTexto(tudo)).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ') + ' '; // abreviações ("add", "n funciona") já por extenso

  // 2) cliente: rótulo ou melhor correspondência de nome na lista
  const STOP = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'ltda', 'me', 'epp', 'eireli', 'the', 'cia', 'sa', 'loja', 'casa', 'studio']);
  const alvoCliente = semAcento(rot.cliente || tudo).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ');
  const alvoPalavras = new Set(alvoCliente.split(' ').filter(Boolean));
  let melhor = null, melhorScore = 0, empate = false;
  getClients().forEach(c => {
    const nomeN = semAcento(c.nome).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!nomeN) return;
    let score = 0;
    if ((' ' + alvoCliente + ' ').includes(' ' + nomeN + ' ')) score = 100 + nomeN.length; // nome completo
    else {
      const ps = nomeN.split(' ').filter(w => w.length >= 3 && !STOP.has(w));
      score = ps.filter(w => alvoPalavras.has(w)).length;
    }
    if (score > melhorScore) { melhor = c; melhorScore = score; empate = false; }
    else if (score === melhorScore && score > 0) empate = true;
  });
  if (melhor && !empate) res.clienteId = melhor.id;
  else if (melhor && empate) res.avisos.push('Mais de um cliente combina com o texto — escolha o cliente manualmente.');
  else res.avisos.push('Não achei o cliente no texto — escolha manualmente.');

  // 3) tipo
  const achadas = (lista) => lista.filter(w => t.includes(' ' + w.trim() + ' ')).map(w => w.trim()); // palavra inteira, sem pegar pedaços
  const conta = (lista) => achadas(lista).length;
  const tiposValidos = Object.keys(TICKET_TIPOS);
  const tipoRot = rot.tipo ? tiposValidos.find(k => semAcento(rot.tipo).startsWith(semAcento(TICKET_TIPOS_TEXTO[k]).slice(0, 4))) : null;
  if (tipoRot) res.tipo = tipoRot;
  else {
    const sc = { bug: conta(TK_PALAVRAS_TIPO.bug), melhoria: conta(TK_PALAVRAS_TIPO.melhoria), manutencao: conta(TK_PALAVRAS_TIPO.manutencao) };
    const max = Math.max(sc.bug, sc.melhoria, sc.manutencao);
    res.tipo = max === 0 ? 'manutencao' : (sc.bug === max ? 'bug' : sc.melhoria === max ? 'melhoria' : 'manutencao');
    if (max === 0) res.avisos.push('Não ficou claro o tipo — deixei como Manutenção, confira.');
    else res.motivoTipo = 'texto fala em "' + achadas(TK_PALAVRAS_TIPO[res.tipo]).slice(0, 2).join('", "') + '"';
  }

  // 4) prioridade (negações como "sem pressa" / "não é urgente" vêm antes)
  const prioRot = rot.prioridade ? Object.keys(TICKET_PRIORIDADES).find(k => semAcento(rot.prioridade).startsWith(semAcento(TICKET_PRIORIDADES[k]).slice(0, 4))) : null;
  const motivoPrio = (k) => { res.prioridade = k; res.motivoPrioridade = 'texto fala em "' + achadas(TK_PALAVRAS_PRIORIDADE[k])[0] + '"'; };
  if (prioRot) { res.prioridade = prioRot; res.motivoPrioridade = 'informada no texto'; }
  else if (conta(TK_PALAVRAS_PRIORIDADE.baixa) > 0) motivoPrio('baixa');
  else if (conta(TK_PALAVRAS_PRIORIDADE.urgente) > 0) motivoPrio('urgente');
  else if (conta(TK_PALAVRAS_PRIORIDADE.alta) > 0) motivoPrio('alta');
  else { res.prioridade = res.tipo === 'bug' ? 'alta' : 'media'; res.motivoPrioridade = res.tipo === 'bug' ? 'padrão para bug' : 'padrão'; }

  // 5) assunto e descrição — redigidos (sem nome do cliente, sem "falou que", sem "tá urgente", abreviações escritas por extenso)
  const cliRes = res.clienteId ? getClients().find(c => c.id === res.clienteId) : null;
  const textoBase = (rot.descricao || corpo || (Object.keys(rot).length ? '' : tudo)).replace(/https?:\/\/\S+/g, ' ').trim();
  const frases = tkFrasesLimpas(textoBase, cliRes);
  res.titulo = rot.titulo ? tkAjustarTitulo(tkNormalizarTexto(rot.titulo)) : tkAjustarTitulo(frases[0] || '');
  res.onde = tkDetectarOnde(tkNormalizarTexto(tudo));
  res.descricao = tkMontarDescricao(frases, res.tipo, res.onde);

  // 6) documentação técnica: o que veio com rótulo é usado como está; o resto é sugerido conforme o tipo
  ['docCausa', 'docObservacoes', 'resumoTecnico', 'responsavelTecnico', 'responsavelDev'].forEach(k => { if (rot[k]) res[k] = rot[k]; });
  const arquivos = rot.docArquivos || tkExtrairArquivos(tudo);
  if (arquivos) res.docArquivos = arquivos;
  const link = rot.merge || (tudo.match(/https?:\/\/(?:www\.)?(?:github|gitlab|bitbucket)\.com\/\S+/i) || [])[0];
  if (link) res.merge = link;
  const sug = tkDocsSugeridos({ tipo: res.tipo, titulo: res.titulo, frases, onde: res.onde });
  if (!res.docCausa) res.docCausa = sug.docCausa;
  if (!res.docObservacoes) res.docObservacoes = sug.docObservacoes;
  res.motivoTipo = tipoRot ? 'informado no texto' : res.motivoTipo;
  return res;
}

// ---------- redação automática do ticket ----------
// Abreviações e gírias comuns de WhatsApp → escrita por extenso (só palavra inteira).
const TK_ABREVIACOES = [
  ['tá', 'está'], ['ta', 'está'], ['tô', 'estou'], ['tb', 'também'], ['tbm', 'também'], ['vc', 'você'], ['vcs', 'vocês'],
  ['q', 'que'], ['pq', 'porque'], ['pra', 'para'], ['pro', 'para o'], ['pros', 'para os'], ['n', 'não'], ['nao', 'não'], ['ñ', 'não'],
  ['msm', 'mesmo'], ['td', 'tudo'], ['tds', 'todos'], ['hj', 'hoje'], ['qdo', 'quando'], ['qnd', 'quando'], ['cel', 'celular'],
  ['msg', 'mensagem'], ['add', 'adicionar'], ['pc', 'computador'], ['vlw', ''], ['obg', ''], ['pfv', ''], ['pf', ''], ['por favor', ''], ['né', ''],
  ['tipo assim', ''], ['sabe', '']
];
const TK_LOCAIS = [
  ['celular', 'celular'], ['iphone', 'iPhone'], ['android', 'Android'], ['tablet', 'tablet'], ['computador', 'computador'],
  ['notebook', 'computador'], ['pc', 'computador'], ['aplicativo', 'aplicativo'], ['app', 'aplicativo'], ['site', 'site'],
  ['loja virtual', 'loja virtual'], ['checkout', 'checkout'], ['carrinho', 'carrinho'], ['painel', 'painel administrativo'],
  ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['email', 'e-mail'], ['e mail', 'e-mail'], ['google', 'Google']
];
const TK_CONECTORES = new Set(['da', 'de', 'do', 'das', 'dos', 'na', 'no', 'nas', 'nos', 'a', 'o', 'e', 'que', 'com', 'para', 'em', 'um', 'uma', 'os', 'as', 'cliente', 'loja', 'casa', 'studio', 'empresa']);

function tkTrocarPalavra(s, de, para) {
  const esc = de.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return s.replace(new RegExp(`(^|[^\\p{L}\\d])${esc}(?=$|[^\\p{L}\\d])`, 'giu'), (m, ini) => ini + para);
}
function tkNormalizarTexto(s) {
  let r = ' ' + String(s || '') + ' ';
  TK_ABREVIACOES.forEach(([de, para]) => { r = tkTrocarPalavra(r, de, para); });
  return r.replace(/\b(k{3,}|rs+|ha(ha)+)\b/gi, '').replace(/\s+([,.!?])/g, '$1').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim();
}
function tkCapitalizar(s) { s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

// Limpa uma frase: tira saudação, "Fulano falou que", nome do cliente, urgência e conectores soltos.
function tkLimparFrase(frase, cliente) {
  let s = tkNormalizarTexto(frase);
  for (let i = 0; i < 2; i++) s = s.replace(/^(oi|olá|ola|bom dia|boa tarde|boa noite|e aí|tudo bem|tudo bom)[,!.\s]*/i, '');
  const prefixo = String.raw`^((o|a)\s+)?(cliente\s+)?(?:\S+\s+){0,6}?`;
  s = s.replace(new RegExp(prefixo + String.raw`(falou|disse|avisou|informou|relatou|reclamou|comentou|explicou|mandou mensagem dizendo|mandou dizendo|está dizendo|esta dizendo)\s+(que|de)\s+`, 'i'), '')
    .replace(new RegExp(prefixo + String.raw`(pediu|pede|solicitou|está pedindo|esta pedindo)\s+(para|que|de)?\s*`, 'i'), '')
    .replace(new RegExp(prefixo + String.raw`(quer|queria|precisa|precisaria|gostaria|deseja)\s+(de\s+|que\s+)?`, 'i'), '');
  s = s.replace(/[,;]?\s*(e|é|está|esta)?\s*(muito\s+|bem\s+)?(urgente|urgência|urgencia)\b[,.!]*/gi, '')
    .replace(/[,;]?\s*(com urgência|o mais rápido possível|o quanto antes|assim que possível|assim que der|para ontem|sem pressa|quando puder|quando der|com calma)\b[,.!]*/gi, '');
  if (cliente) {
    const STOPN = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'ltda', 'me', 'epp', 'eireli', 'cia', 'sa']);
    const tokens = new Set(semAcento(cliente.nome).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOPN.has(w)));
    const saida = [];
    let removeu = false;
    s.split(/\s+/).forEach(w => {
      const base = semAcento(w).replace(/[^a-z0-9]/g, '');
      if (tokens.has(base) || (removeu && ['ltda', 'me', 'epp', 'eireli', 'sa'].includes(base))) {
        while (saida.length && TK_CONECTORES.has(semAcento(saida[saida.length - 1]).replace(/[^a-z]/g, ''))) saida.pop();
        if (/[,.!?]$/.test(w) && saida.length) saida[saida.length - 1] += w.slice(-1);
        removeu = true;
      } else { saida.push(w); removeu = false; }
    });
    s = saida.join(' ');
  }
  return s.replace(/^[\s,;:.\-–]+/, '')
    .replace(/^(e|aí|ai|então|entao|que|daí|dai)\s+/i, '')
    .replace(/[,\s]+(obrigad[oa]|valeu|grat[oa]|abraços?|att)[!.]*$/i, '')
    .replace(/\s{2,}/g, ' ').replace(/[\s,;:\-–]+$/, '').trim();
}
// Quebra o relato em frases já limpas (descarta saudações e "obrigado").
function tkFrasesLimpas(texto, cliente) {
  return String(texto || '').split(/\n+|(?<=[.!?])\s+/)
    .map(f => tkLimparFrase(f.replace(/[.!?]+$/, ''), cliente))
    .filter(f => f.length >= 4 && !/^(obrigad[oa]|valeu|abraço|att|atenciosamente|grato|grata)\b/i.test(f))
    .map(tkCapitalizar);
}
// Título curto e direto: sem artigo no começo, até ~70 caracteres, cortado em lugar que faz sentido (sem "…").
function tkAjustarTitulo(frase) {
  let s = String(frase || '').replace(/^(o|a|os|as|um|uma)\s+/i, '').trim();
  if (s.length > 60) {
    const corte = s.search(/,\s|\s(porque|pois|já que|mas|só que|e também|então)\s/i);
    if (corte >= 15) s = s.slice(0, corte);
  }
  if (s.length > 70) s = s.slice(0, 71).replace(/\s+\S*$/, '');
  for (let i = 0; i < 3; i++) s = s.replace(/[\s,;:]+(de|da|do|e|que|no|na|com|para|em|o|a|os|as|um|uma|mas|porque)$/i, '').replace(/[\s,;:.]+$/, '');
  return tkCapitalizar(s);
}
function tkDetectarOnde(texto) {
  const t = ' ' + semAcento(texto).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  return Array.from(new Set(TK_LOCAIS.filter(([w]) => t.includes(' ' + w + ' ')).map(([, rot]) => rot)));
}
function tkExtrairArquivos(texto) {
  return Array.from(new Set(String(texto || '').match(/[\w./-]+\.(?:js|css|html|php|py|json|jsx|tsx|ts|vue|md|sql)\b/gi) || [])).join(', ');
}
function tkListaTexto(itens) { return itens.length <= 1 ? (itens[0] || '') : itens.slice(0, -1).join(', ') + ' e ' + itens[itens.length - 1]; }
// Descrição (vai também no PDF da melhoria): o relato reescrito + onde acontece, em linguagem simples.
function tkMontarDescricao(frases, tipo, onde) {
  if (!frases.length) return '';
  return frases.map(f => /[.!?]$/.test(f) ? f : f + '.').join(' ');
}
// Documentação interna sugerida conforme o tipo — nada é inventado: a causa fica marcada como "a confirmar".
const TK_CAUSA_PENDENTE = 'Causa ainda não confirmada — atualizar após a análise.';
function tkDocsSugeridos({ tipo, titulo, frases, onde }) {
  const extra = (frases || []).slice(1).map(f => /[.!?]$/.test(f) ? f : f + '.').join(' ');
  const ondeTxt = onde && onde.length ? tkListaTexto(onde) : '';
  const tit = String(titulo || '').replace(/[.!?]+$/, '');
  if (tipo === 'bug') return {
    docCausa: `Sintoma relatado pelo cliente: ${tit}.${extra ? ' Detalhes: ' + extra : ''}\n${TK_CAUSA_PENDENTE}`,
    docObservacoes: `Depois de corrigir, testar ${ondeTxt ? 'em: ' + ondeTxt + ' —' : 'no mesmo cenário relatado'} e conferir as outras telas que usam o mesmo recurso, para o problema não voltar.`
  };
  if (tipo === 'melhoria') return {
    docCausa: `Pedido de melhoria do cliente: ${tit}.${extra ? ' Contexto: ' + extra : ''}`,
    docObservacoes: 'Validar com o cliente antes de publicar e descrever o ajuste no texto "Ajustes realizados" (vai no PDF do relatório).'
  };
  return {
    docCausa: `Manutenção solicitada pelo cliente: ${tit}.${extra ? ' Detalhes: ' + extra : ''}`,
    docObservacoes: `Fazer backup antes de alterar e conferir${ondeTxt ? ' (' + ondeTxt + ')' : ' o site'} funcionando normalmente depois da mudança.`
  };
}
// Na edição/conclusão: completa só os campos de documentação que estão vazios, com base no que já foi preenchido.
function ticketCompletarDocumentacaoNoForm() {
  const v = id => (qs(id) ? qs(id).value.trim() : '');
  const tipo = v('#tkTipo'), titulo = v('#tkTitulo'), descricao = v('#tkDescricao'), feito = v('#tkResumo');
  const frases = tkFrasesLimpas(descricao, null);
  const onde = tkDetectarOnde(titulo + ' ' + descricao);
  const sug = tkDocsSugeridos({ tipo, titulo, frases, onde });
  const preenchidos = [], avisos = [];
  const set = (id, val, nome) => { if (qs(id) && !v(id) && val) { qs(id).value = val; preenchidos.push(nome); } };
  set('#tkDocCausa', sug.docCausa, 'causa');
  set('#tkDocArquivos', tkExtrairArquivos([feito, v('#tkMerge'), descricao].join(' ')), 'arquivos');
  set('#tkDocObs', sug.docObservacoes, 'cuidados');
  // texto do PDF do cliente: o detalhe técnico só entra se não tiver nome de arquivo/link (isso é interno)
  const feitoCliente = feito && !tkExtrairArquivos(feito) && !/https?:\/\//i.test(feito) ? ' ' + tkCapitalizar(tkNormalizarTexto(feito)).replace(/([^.!?])$/, '$1.') : '';
  if (tipo === 'melhoria' && feito) set('#tkResumoCliente', `Realizamos o ajuste solicitado: ${titulo.replace(/[.!?]+$/, '')}.${feitoCliente}`, 'texto para o cliente');
  if (v('#tkDocCausa').includes(TK_CAUSA_PENDENTE)) avisos.push('a causa ainda está como "não confirmada" — escreva a causa real');
  if (!feito) avisos.push('"O que foi feito" está vazio');
  if (!v('#tkDocArquivos')) avisos.push('informe os arquivos/módulos alterados');
  return { preenchidos, avisos };
}

function ticketAplicarResumoNoForm(r) {
  const set = (id, v) => { if (v !== undefined && v !== null && v !== '') qs(id).value = v; };
  set('#tkCliente', r.clienteId);
  if (r.tipo) { qs('#tkTipo').value = r.tipo; qs('#tkTipo').dispatchEvent(new Event('change')); }
  set('#tkPrioridade', r.prioridade);
  set('#tkTitulo', r.titulo);
  set('#tkDescricao', r.descricao);
  set('#tkResumo', r.resumoTecnico);
  set('#tkDocCausa', r.docCausa);
  set('#tkDocArquivos', r.docArquivos);
  set('#tkDocObs', r.docObservacoes);
  set('#tkMerge', r.merge);
  set('#tkTecnico', r.responsavelTecnico);
  set('#tkDev', r.responsavelDev);
}

function openTicketModal(id, opts) {
  opts = opts || {};
  const editing = id ? getTickets().find(t => t.id === id) : null;
  const clients = getClients();
  if (!clients.length) { avisar('Cadastre um cliente primeiro para abrir um ticket.'); return; }
  const s = getSettings();
  const nomes = Array.from(new Set([
    s.seuNome, 'Dalton',
    ...getColaboradores().map(c => c.apelido),
    ...getNegociacoes().map(n => n.colaboradora),
    ...getTickets().flatMap(t => [t.responsavelTecnico, t.responsavelDev])
  ].filter(Boolean)));
  const statusInicial = opts.concluir ? 'concluido' : (editing ? editing.status : 'aberto');
  const numero = editing ? editing.numero : ticketProximoNumero();
  const prazoISO = ticketDataISO(editing ? editing.prazoEm : addDiasUteis(new Date(), TICKET_PRAZO_DIAS_UTEIS).toISOString());
  const tempoManualMin = editing && editing.tempoManualMs > 0 ? Math.round(editing.tempoManualMs / 60000) : null;
  const tempoManualH = tempoManualMin != null ? Math.floor(tempoManualMin / 60) : '';
  const tempoManualM = tempoManualMin != null ? tempoManualMin % 60 : '';

  openModal(`
    <div class="modal-title">${opts.concluir ? 'Concluir ' + escapeHtml(numero) : editing ? 'Editar ' + escapeHtml(numero) : 'Novo ticket'}</div>
    <form id="ticketForm">
      ${editing ? '' : `
      <div class="field" style="background:var(--paper-2, rgba(5,89,245,.06)); border:1px dashed var(--line, #9bb); border-radius:8px; padding:12px;">
        <label class="field-label">⚡ Resumo rápido (opcional) — escreva do seu jeito que eu preencho o formulário</label>
        <textarea class="input" id="tkResumoRapido" style="min-height:70px; font-family:inherit; font-size:14px;" placeholder="Ex.: A Maria da Padaria Sol falou que o botão de pagar não funciona no celular, tá urgente  (Ctrl+Enter preenche)"></textarea>
        <div style="display:flex; gap:8px; align-items:center; margin-top:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-sm" id="btnPreencherResumo">Preencher automaticamente</button>
          <span class="view-desc" id="tkResumoRapidoMsg" style="margin:0;"></span>
        </div>
      </div>`}
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nº do ticket</label>
          <input class="input" value="${escapeHtml(numero)}" readonly>
        </div>
        <div class="field">
          <label class="field-label">Aberto em (automático)</label>
          <input class="input" value="${dataHoraBR(editing ? editing.abertoEm : new Date().toISOString())}" readonly>
        </div>
      </div>
      <div class="field">
        <label class="field-label">Cliente</label>
        <select class="input" id="tkCliente" required>
          ${clients.map(c => `<option value="${c.id}" ${editing && editing.clienteId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Tipo</label>
          <select class="input" id="tkTipo">
            ${Object.entries(TICKET_TIPOS).map(([k, v]) => `<option value="${k}" ${(editing ? ticketTipo(editing) : 'bug') === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label">Prioridade</label>
          <select class="input" id="tkPrioridade">
            ${Object.entries(TICKET_PRIORIDADES).map(([k, v]) => `<option value="${k}" ${(editing ? editing.prioridade : 'media') === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
        ${editing ? `<div class="field">
          <label class="field-label">Status do andamento</label>
          <select class="input" id="tkStatus">
            ${Object.entries(TICKET_STATUS).map(([k, v]) => `<option value="${k}" ${statusInicial === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>` : ''}
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Prazo para conclusão (o cliente vê)</label>
          <input type="date" class="input" id="tkPrazo" required value="${prazoISO}">
        </div>
        ${editing ? `<div class="field">
          <label class="field-label">Tempo gasto — ajuste manual</label>
          <div style="display:flex; gap:6px; align-items:center;">
            <input type="number" min="0" class="input" id="tkTempoH" value="${tempoManualH}" placeholder="0" style="width:45%;"> <span>h</span>
            <input type="number" min="0" max="59" class="input" id="tkTempoM" value="${tempoManualM}" placeholder="0" style="width:45%;"> <span>min</span>
          </div>
          <div class="view-desc" style="margin:4px 0 0;">Vazio = automático (${formatarDuracao(ticketTempoAutoMs(editing))}${editing.concluidoEm ? '' : ' até agora'}). Só vale depois de concluído.</div>
        </div>` : ''}
      </div>
      <div class="field">
        <label class="field-label">Assunto (o cliente vê este título)</label>
        <input class="input" id="tkTitulo" required value="${editing ? escapeHtml(editing.titulo) : ''}" placeholder="Ex.: Ajustar o formulário de contato">
      </div>
      <div class="field">
        <label class="field-label">Descrição da solicitação</label>
        <textarea class="input" id="tkDescricao" style="min-height:80px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Responsável técnico</label>
          <input class="input" id="tkTecnico" list="tkNomes" value="${escapeHtml(editing ? editing.responsavelTecnico || '' : (s.seuNome || ''))}">
        </div>
        <div class="field">
          <label class="field-label">Responsável pelo desenvolvimento</label>
          <input class="input" id="tkDev" list="tkNomes" value="${escapeHtml(editing ? editing.responsavelDev || '' : '')}">
        </div>
        <datalist id="tkNomes">${nomes.map(n => `<option value="${escapeHtml(n)}">`).join('')}</datalist>
      </div>
      <div class="field">
        <label class="field-label">Merge / entrega (link do pull request, branch ou commit — interno)</label>
        <input class="input" id="tkMerge" value="${editing ? escapeHtml(editing.merge || '') : ''}" placeholder="Opcional até concluir">
      </div>
      <div class="field">
        <label class="field-label">O que foi feito (interno — o cliente não vê)</label>
        <textarea class="input" id="tkResumo" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.resumoTecnico || '') : ''}</textarea>
      </div>
      <div class="field hidden" id="tkResumoClienteField">
        <label class="field-label">Ajustes realizados — texto para o cliente (vai no PDF da melhoria; obrigatório para concluir)</label>
        <textarea class="input" id="tkResumoCliente" style="min-height:80px; font-family:inherit; font-size:14px;" placeholder="Explique em linguagem simples o que mudou, para o cliente ter ciência.">${editing ? escapeHtml(editing.resumoCliente || '') : ''}</textarea>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin:6px 0 10px;">
        <div class="section-title" style="margin:0; font-size:15px;">Documentação técnica (interna — fica na aba Documentação)</div>
        ${editing ? `<button type="button" class="btn btn-ghost btn-sm" id="btnCompletarDoc" title="Preenche só os campos de documentação que estão vazios, com base no assunto, descrição e no que foi feito">✨ Completar documentação</button>` : ''}
      </div>
      ${editing ? `<div class="view-desc" id="tkCompletarMsg" style="margin:-4px 0 10px;"></div>` : ''}
      <div class="field">
        <label class="field-label">Causa / contexto do problema</label>
        <textarea class="input" id="tkDocCausa" style="min-height:56px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.docCausa || '') : ''}</textarea>
      </div>
      <div class="field">
        <label class="field-label">Arquivos / módulos afetados</label>
        <textarea class="input" id="tkDocArquivos" style="min-height:48px; font-family:inherit; font-size:14px;" placeholder="Ex.: app.js (gerarCobrancaPDF), style.css">${editing ? escapeHtml(editing.docArquivos || '') : ''}</textarea>
      </div>
      <div class="field">
        <label class="field-label">Cuidados para o futuro</label>
        <textarea class="input" id="tkDocObs" style="min-height:48px; font-family:inherit; font-size:14px;" placeholder="O que olhar se isso voltar a acontecer">${editing ? escapeHtml(editing.docObservacoes || '') : ''}</textarea>
      </div>
      ${editing ? '' : `<p class="view-desc" style="margin:0 0 12px;">Ao salvar, abre a mensagem pronta para avisar o cliente, com prazo de até ${TICKET_PRAZO_DIAS_UTEIS} dias úteis.</p>`}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelTicket">Cancelar</button>
        <button type="submit" class="btn btn-primary">${opts.concluir ? 'Concluir ticket' : editing ? 'Salvar' : 'Abrir ticket'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelTicket').onclick = closeModal;
  const syncTipo = () => qs('#tkResumoClienteField').classList.toggle('hidden', qs('#tkTipo').value !== 'melhoria');
  qs('#tkTipo').addEventListener('change', syncTipo);
  syncTipo();
  if (!editing) {
    qs('#btnPreencherResumo').onclick = () => {
      const txt = qs('#tkResumoRapido').value;
      const msg = qs('#tkResumoRapidoMsg');
      if (!txt.trim()) { msg.textContent = 'Escreva um resumo primeiro.'; return; }
      const r = ticketInterpretarResumo(txt);
      ticketAplicarResumoNoForm(r);
      const cli = r.clienteId ? getClients().find(c => c.id === r.clienteId) : null;
      const partes = [];
      if (cli) partes.push('cliente: ' + cli.nome);
      partes.push('tipo: ' + TICKET_TIPOS_TEXTO[r.tipo] + (r.motivoTipo ? ` (${r.motivoTipo})` : ''));
      partes.push('prioridade: ' + TICKET_PRIORIDADES[r.prioridade] + (r.motivoPrioridade ? ` (${r.motivoPrioridade})` : ''));
      if (r.onde && r.onde.length) partes.push('onde: ' + tkListaTexto(r.onde));
      msg.textContent = 'Preenchido → ' + partes.join(' · ') + '. Título, descrição e documentação foram redigidos — confira antes de abrir.' + (r.avisos.length ? ' ⚠️ ' + r.avisos.join(' ') : '');
    };
    qs('#tkResumoRapido').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); qs('#btnPreencherResumo').click(); } });
  } else {
    qs('#btnCompletarDoc').onclick = () => {
      const { preenchidos, avisos } = ticketCompletarDocumentacaoNoForm();
      qs('#tkCompletarMsg').textContent = (preenchidos.length ? 'Preenchido: ' + preenchidos.join(', ') + '.' : 'Nenhum campo vazio para completar.') + (avisos.length ? ' ⚠️ Falta: ' + avisos.join('; ') + '.' : ' ✓ Documentação completa.');
    };
  }
  qs('#ticketForm').onsubmit = (e) => {
    e.preventDefault();
    const agora = new Date();
    const dados = {
      clienteId: qs('#tkCliente').value,
      tipo: qs('#tkTipo').value,
      prioridade: qs('#tkPrioridade').value,
      titulo: qs('#tkTitulo').value.trim(),
      descricao: qs('#tkDescricao').value.trim(),
      responsavelTecnico: qs('#tkTecnico').value.trim(),
      responsavelDev: qs('#tkDev').value.trim(),
      merge: qs('#tkMerge').value.trim(),
      resumoTecnico: qs('#tkResumo').value.trim(),
      resumoCliente: qs('#tkResumoCliente').value.trim(),
      docCausa: qs('#tkDocCausa').value.trim(),
      docArquivos: qs('#tkDocArquivos').value.trim(),
      docObservacoes: qs('#tkDocObs').value.trim(),
      prazoEm: qs('#tkPrazo').value ? new Date(qs('#tkPrazo').value + 'T23:59:00').toISOString() : (editing ? editing.prazoEm : addDiasUteis(agora, TICKET_PRAZO_DIAS_UTEIS).toISOString()),
      tempoManualMs: editing ? ((((parseInt(qs('#tkTempoH').value, 10) || 0) * 60) + (parseInt(qs('#tkTempoM').value, 10) || 0)) * 60000 || null) : null
    };
    if (!dados.titulo) return;
    const statusFinal = editing ? qs('#tkStatus').value : 'aberto';
    if (dados.tipo === 'melhoria' && statusFinal === 'concluido' && !dados.resumoCliente) {
      avisar('Para concluir uma melhoria, preencha o texto "Ajustes realizados" — ele vai no PDF que o cliente recebe.');
      return;
    }
    const lista = getTickets().slice();
    let ticket, evento = null;
    if (!editing) {
      ticket = { id: uid(), numero, abertoEm: agora.toISOString(), prazoEm: addDiasUteis(agora, TICKET_PRAZO_DIAS_UTEIS).toISOString(), status: 'aberto', avisos: [], ...dados };
      lista.push(ticket);
      evento = 'aberto';
    } else {
      const novoStatus = qs('#tkStatus').value;
      ticket = { ...editing, ...dados };
      if (novoStatus !== editing.status) {
        ticket.status = novoStatus;
        if (novoStatus === 'em_andamento' && !ticket.iniciadoEm) ticket.iniciadoEm = agora.toISOString();
        if (novoStatus === 'concluido') ticket.concluidoEm = ticket.concluidoEm || agora.toISOString();
        else ticket.concluidoEm = null; // reabrir limpa a conclusão
        if (novoStatus !== 'aberto') evento = novoStatus;
      }
      lista[lista.findIndex(t => t.id === editing.id)] = ticket;
    }
    saveTickets(lista);
    closeModal();
    if (evento === 'concluido') { _ticketAba = 'tickets'; _ticketFiltro = 'concluido'; } // não some da tela depois de concluir
    renderTickets();
    if (evento) ticketNotificar(ticket.id, evento);
  };
}
