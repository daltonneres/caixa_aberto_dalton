/* Tela: Agenda */

// ---------- AGENDA / REUNIÕES ----------
// ---------- CALENDÁRIO DA AGENDA (reuniões + vencimentos) ----------
let _agendaMes = null;  // 'AAAA-MM'
let _agendaDia = null;  // 'AAAA-MM-DD'
const MESES_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_SEMANA_CURTO = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

function agendaEventosDoMes(mes) {
  const porDia = {};
  const add = (dia, ev) => { (porDia[dia] = porDia[dia] || []).push(ev); };
  getMeetings().forEach(m => {
    if (m.data && m.data.startsWith(mes) && m.status !== 'cancelada') add(m.data, { tipo: m.status === 'realizada' ? 'reuniao-feita' : 'reuniao' });
  });
  getCharges().forEach(c => {
    if (!c.vencimento || !c.vencimento.startsWith(mes) || c.isenta || !(Number(c.valor) > 0)) return;
    const st = chargeStatus(c);
    add(c.vencimento, { tipo: st === 'pago' ? 'venc-pago' : (st === 'atrasado' ? 'venc-atrasado' : 'venc-pendente') });
  });
  return porDia;
}

function renderAgendaCalendario() {
  const hoje = todayISO();
  if (!_agendaMes) _agendaMes = hoje.slice(0, 7);
  if (!_agendaDia && _agendaMes === hoje.slice(0, 7)) _agendaDia = hoje;
  const [ano, mesNum] = _agendaMes.split('-').map(Number);
  const primeiroDow = new Date(ano, mesNum - 1, 1).getDay();
  const diasNoMes = new Date(ano, mesNum, 0).getDate();
  const porDia = agendaEventosDoMes(_agendaMes);

  const aReceber = getCharges().filter(c => c.vencimento && c.vencimento.startsWith(_agendaMes) && !c.isenta && chargeStatus(c) !== 'pago')
    .reduce((t, c) => t + (Number(c.valor) || 0), 0);

  let celulas = '';
  for (let i = 0; i < primeiroDow; i++) celulas += '<div class="cal-cell cal-vazio"></div>';
  for (let d = 1; d <= diasNoMes; d++) {
    const iso = `${_agendaMes}-${String(d).padStart(2, '0')}`;
    const evs = porDia[iso] || [];
    const dots = evs.slice(0, 5).map(e => `<span class="cal-dot ${e.tipo}"></span>`).join('') + (evs.length > 5 ? `<span class="cal-mais">+${evs.length - 5}</span>` : '');
    celulas += `<button type="button" class="cal-cell${iso === hoje ? ' cal-hoje' : ''}${iso === _agendaDia ? ' cal-sel' : ''}" data-cal-dia="${iso}">
      <span class="cal-num">${d}</span><span class="cal-dots">${dots}</span></button>`;
  }

  return `
    <div class="cal-card">
      <div class="cal-head">
        <button type="button" class="btn btn-ghost btn-sm" id="calPrev" aria-label="Mês anterior">‹</button>
        <div class="cal-titulo">${MESES_PT[mesNum - 1]} de ${ano}</div>
        <button type="button" class="btn btn-ghost btn-sm" id="calNext" aria-label="Próximo mês">›</button>
        <button type="button" class="btn btn-ghost btn-sm" id="calHoje">Hoje</button>
      </div>
      <div class="cal-grid">
        ${DIAS_SEMANA_CURTO.map(n => `<div class="cal-dow">${n}</div>`).join('')}
        ${celulas}
      </div>
      <div class="cal-legenda">
        <span><i class="cal-dot reuniao"></i> Reunião</span>
        <span><i class="cal-dot venc-pendente"></i> Vencimento</span>
        <span><i class="cal-dot venc-atrasado"></i> Atrasado</span>
        <span><i class="cal-dot venc-pago"></i> Pago</span>
        ${aReceber > 0 ? `<span class="cal-total">A receber no mês: <strong>${formatCurrency(aReceber)}</strong></span>` : ''}
      </div>
    </div>
    <div id="agendaDia"></div>
  `;
}

function renderAgendaDia() {
  const box = qs('#agendaDia');
  if (!box) return;
  if (!_agendaDia) { box.innerHTML = ''; return; }
  const [a, m, d] = _agendaDia.split('-').map(Number);
  const titulo = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const reunioes = getMeetings().filter(x => x.data === _agendaDia)
    .sort((x, y) => (x.hora || '').localeCompare(y.hora || ''));
  const cobrancas = getCharges().filter(c => c.vencimento === _agendaDia && !c.isenta);
  box.innerHTML = `
    <div class="cal-dia-head">
      <div class="section-title" style="margin:0; text-transform:capitalize;">${titulo}</div>
      <button type="button" class="btn btn-ghost btn-sm" id="calNovaReuniao">+ Reunião neste dia</button>
    </div>
    ${reunioes.length === 0 && cobrancas.length === 0 ? '<div class="view-desc" style="margin-bottom:26px;">Nada marcado para este dia.</div>' : ''}
    ${reunioes.length ? `<div class="field-label" style="margin:8px 0 6px;">Reuniões</div><div class="ledger" style="margin-bottom:18px;">${reunioes.map(x => renderMeetingRow(x)).join('')}</div>` : ''}
    ${cobrancas.length ? `<div class="field-label" style="margin:8px 0 6px;">Vencimentos</div><div style="margin-bottom:26px;">${renderChargeLedger(cobrancas, { compact: true })}</div>` : ''}
  `;
  // o modal de nova reunião abre com a data de hoje; aqui já vem com o dia selecionado
  const btn = qs('#calNovaReuniao');
  btn.onclick = () => {
    openMeetingModal(null, null, () => renderAgenda());
    const campo = qs('#mData');
    if (campo) campo.value = _agendaDia;
  };
  bindMeetingActions(() => renderAgenda());
  bindChargeActions();
}

function bindAgendaCalendario() {
  const mudaMes = (delta) => {
    let [a, m] = _agendaMes.split('-').map(Number);
    m += delta;
    if (m < 1) { m = 12; a--; }
    if (m > 12) { m = 1; a++; }
    _agendaMes = `${a}-${String(m).padStart(2, '0')}`;
    _agendaDia = null;
    renderAgenda();
  };
  qs('#calPrev').onclick = () => mudaMes(-1);
  qs('#calNext').onclick = () => mudaMes(1);
  qs('#calHoje').onclick = () => { _agendaMes = todayISO().slice(0, 7); _agendaDia = todayISO(); renderAgenda(); };
  qsa('[data-cal-dia]').forEach(b => b.onclick = () => {
    _agendaDia = _agendaDia === b.dataset.calDia ? null : b.dataset.calDia;
    renderAgenda();
  });
  renderAgendaDia();
}

function renderAgenda() {
  const meetings = getMeetings().sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
  const hoje = todayISO();
  const futuras = meetings.filter(m => m.data >= hoje && m.status === 'agendada');
  const passadas = meetings.filter(m => m.data < hoje || m.status !== 'agendada')
    .sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Agenda</div>
        <div class="view-desc">Reuniões e vencimentos de cobranças no calendário</div>
      </div>
      <button class="btn btn-primary" id="btnNovaReuniao">+ Nova reunião</button>
    </div>

    ${renderAgendaCalendario()}

    <div class="section-title">Próximas</div>
    ${futuras.length === 0 ? emptyState('Nada agendado', 'Clique em "Nova reunião" para marcar um compromisso.') : `
      <div class="ledger" style="margin-bottom:30px;">${futuras.map(m => renderMeetingRow(m)).join('')}</div>
    `}

    ${passadas.length > 0 ? `
      <div class="section-title">Histórico</div>
      <div class="ledger">${passadas.map(m => renderMeetingRow(m)).join('')}</div>
    ` : ''}
  `;

  qs('#btnNovaReuniao').onclick = () => openMeetingModal(null, null, () => renderAgenda());
  bindAgendaCalendario();
  bindMeetingActions(() => renderAgenda());
}

function renderMeetingRow(m) {
  const client = m.clientId ? clientById(m.clientId) : null;
  const statusClass = { agendada: 'stamp-pendente', realizada: 'stamp-pago', cancelada: 'stamp-pausado' }[m.status] || 'stamp-pendente';
  const statusLabel = { agendada: 'Agendada', realizada: 'Realizada', cancelada: 'Cancelada' }[m.status] || 'Agendada';
  const contagem = m.status === 'agendada' ? meetingCountdownLabel(m.data) : null;
  return `
    <div class="ledger-row">
      <div class="ledger-main">
        <div class="ledger-title">${escapeHtml(m.titulo)}</div>
        <div class="ledger-sub">${formatDateBR(m.data)}${m.hora ? ' às ' + m.hora : ''}${client ? ' · ' + escapeHtml(client.nome) : ''}${m.local ? ' · ' + escapeHtml(m.local) : ''}</div>
      </div>
      ${contagem ? `<span class="stamp-badge stamp-pausado">${contagem}</span>` : ''}
      <span class="stamp-badge ${statusClass}">${statusLabel}</span>
      <div class="ledger-actions">
        ${m.status === 'agendada' ? `
          <button class="btn btn-ghost btn-sm" data-edit-meeting="${m.id}">Editar</button>
          ${client ? `<button class="btn btn-whatsapp btn-sm" data-remind-meeting="${m.id}">Lembrete</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-done-meeting="${m.id}">Realizada</button>
          <button class="btn btn-ghost btn-sm" data-cancel-meeting="${m.id}">Cancelar</button>
        ` : ''}
        <button class="btn btn-danger btn-sm" data-del-meeting="${m.id}">Excluir</button>
      </div>
    </div>
  `;
}

function bindMeetingActions(afterChange) {
  qsa('[data-edit-meeting]').forEach(b => b.onclick = () => openMeetingModal(b.dataset.editMeeting, null, afterChange));
  qsa('[data-remind-meeting]').forEach(b => b.onclick = () => openMeetingWhatsappModal(b.dataset.remindMeeting));
  qsa('[data-done-meeting]').forEach(b => b.onclick = () => {
    const meetings = getMeetings();
    const idx = meetings.findIndex(m => m.id === b.dataset.doneMeeting);
    meetings[idx].status = 'realizada';
    saveMeetings(meetings);
    afterChange();
  });
  qsa('[data-cancel-meeting]').forEach(b => b.onclick = () => {
    const meetings = getMeetings();
    const idx = meetings.findIndex(m => m.id === b.dataset.cancelMeeting);
    meetings[idx].status = 'cancelada';
    saveMeetings(meetings);
    afterChange();
  });
  qsa('[data-del-meeting]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir esta reunião?')) {
      saveMeetings(getMeetings().filter(m => m.id !== b.dataset.delMeeting));
      afterChange();
    }
  });
}

function openMeetingModal(meetingId, presetClientId, onSaved) {
  const clients = getClients();
  const editing = meetingId ? getMeetings().find(m => m.id === meetingId) : null;
  const selectedClient = editing ? editing.clientId : presetClientId;

  openModal(`
    <div class="modal-title">${editing ? 'Editar reunião' : 'Nova reunião'}</div>
    <form id="meetingForm">
      <div class="field">
        <label class="field-label">Título / assunto</label>
        <input class="input" id="mTitulo" placeholder="Ex: Alinhamento do projeto" required value="${editing ? escapeHtml(editing.titulo) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Cliente (opcional)</label>
        <select class="input" id="mCliente">
          <option value="">— nenhum —</option>
          ${clients.map(c => `<option value="${c.id}" ${selectedClient === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Data</label>
          <input class="input" type="date" id="mData" required value="${editing ? editing.data : todayISO()}">
        </div>
        <div class="field">
          <label class="field-label">Hora</label>
          <input class="input" type="time" id="mHora" value="${editing ? (editing.hora || '') : ''}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Local / link (opcional)</label>
        <input class="input" id="mLocal" placeholder="Ex: Google Meet, escritório..." value="${editing ? escapeHtml(editing.local || '') : ''}">
      </div>
      <div class="field">
        <label class="field-label">Notas (opcional)</label>
        <textarea class="input" id="mNotas" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.notas || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelMeeting">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Agendar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelMeeting').onclick = closeModal;
  qs('#meetingForm').onsubmit = (e) => {
    e.preventDefault();
    const meetings = getMeetings();
    const data = {
      titulo: qs('#mTitulo').value.trim(),
      clientId: qs('#mCliente').value || null,
      data: qs('#mData').value,
      hora: qs('#mHora').value,
      local: qs('#mLocal').value.trim(),
      notas: qs('#mNotas').value.trim()
    };
    if (editing) {
      const idx = meetings.findIndex(m => m.id === editing.id);
      meetings[idx] = { ...editing, ...data };
    } else {
      meetings.push({ id: uid(), status: 'agendada', ...data });
    }
    saveMeetings(meetings);
    closeModal();
    if (onSaved) onSaved(); else atualizarTela();
  };
}
