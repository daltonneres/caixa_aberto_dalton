/* Tela: Painel */

// Pendências que pedem ação, da mais urgente pra menos. "sub" já vem como HTML seguro.
function itensDeAtencao() {
  const itens = [];
  const dinheiro = v => `<span class="dashboard-money-value">${formatCurrency(v)}</span>`;
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const abertas = getCharges().filter(c => chargeStatus(c) !== 'pago');

  const atrasadas = abertas.filter(c => chargeStatus(c) === 'atrasado').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  if (atrasadas.length) {
    const dias = -daysUntil(atrasadas[0].vencimento);
    itens.push({ nivel: 'alto', titulo: plural(atrasadas.length, 'cobrança atrasada', 'cobranças atrasadas'),
      sub: `${dinheiro(somaValores(atrasadas))} · a mais antiga há ${plural(dias, 'dia', 'dias')}`, abrir: () => abrirCobrancas({ status: 'atrasado' }) });
  }
  const tkAtrasados = getTickets().filter(ticketAtrasado);
  if (tkAtrasados.length) itens.push({ nivel: 'alto', titulo: plural(tkAtrasados.length, 'ticket fora do prazo', 'tickets fora do prazo'),
    sub: escapeHtml(tkAtrasados.slice(0, 2).map(t => t.titulo).join(', ')), abrir: () => { _ticketAba = 'tickets'; _ticketFiltro = 'ativos'; _ticketTipoFiltro = 'todos'; navigate('tickets'); } });
  itens.push(...atencaoDoCiclo());
  const vencendo = abertas.filter(c => { const d = daysUntil(c.vencimento); return d >= 0 && d <= 3; });
  if (vencendo.length) itens.push({ nivel: 'medio', titulo: plural(vencendo.length, 'cobrança vence', 'cobranças vencem') + ' em até 3 dias',
    sub: dinheiro(somaValores(vencendo)), abrir: () => abrirCobrancas({ status: 'pendente' }) });
  const semDados = abertas.filter(c => chargeFaltaDados(c).length);
  if (semDados.length) itens.push({ nivel: 'medio', titulo: plural(semDados.length, 'cobrança sem boleto ou link', 'cobranças sem boleto ou link'),
    sub: 'Anexe antes de enviar ao cliente', abrir: () => abrirCobrancas({ status: 'faltando' }) });
  const orc = getOrcamentos().filter(o => ['enviado', 'aguardando_retorno'].includes(o.status) && daysUntil(o.atualizadoEm || o.criadoEm) <= -3);
  if (orc.length) itens.push({ nivel: 'medio', titulo: plural(orc.length, 'orçamento sem resposta', 'orçamentos sem resposta'),
    sub: 'Sem novidade há 3 dias ou mais', abrir: () => { _propostasTab = 'orcamentos'; navigate('propostas'); } });
  const neg = getNegociacoes();
  const comissoes = neg.filter(n => !n.contratacaoPaga).reduce((s, n) => s + comissaoContratacao(n), 0) +
    neg.filter(n => Number(n.valorMensalidade) > 0 && !mensalidadeEstaPagaEsteMes(n)).reduce((s, n) => s + comissaoMensal(n), 0);
  if (comissoes > 0) itens.push({ nivel: 'baixo', titulo: 'Comissões de parceria a pagar', sub: `${dinheiro(comissoes)} entre contratação e mensalidades do mês`, abrir: () => navigate('negociacoes') });
  const dias = diasDesdeBackup();
  if (getClients().length && (dias == null || dias > 30)) itens.push({ nivel: 'baixo', titulo: 'Hora de baixar um backup',
    sub: dias == null ? 'Nenhum backup feito neste aparelho' : `O último deste aparelho foi há ${dias} dias`, abrir: () => { _configAba = 'dados'; navigate('config'); } });
  const ordem = { alto: 0, medio: 1, baixo: 2 };
  return itens.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}

// ---------- DASHBOARD ----------
function renderDashboard() {
  const clients = getClients();
  const charges = getCharges();
  const meetings = getMeetings();
  const settings = getSettings();

  const mesAtual = todayISO().slice(0, 7);
  // "A receber" e a lista de cobranças em aberto contam só o que vence NESTE mês.
  // Atrasos de meses anteriores continuam visíveis no card "Atrasado".
  const abertasMes = charges.filter(c => chargeStatus(c) !== 'pago' && (c.vencimento || '').slice(0, 7) === mesAtual);
  const aReceber = abertasMes.reduce((sum, c) => sum + Number(c.valor), 0);
  const atrasado = charges.filter(c => chargeStatus(c) === 'atrasado')
    .reduce((sum, c) => sum + Number(c.valor), 0);
  const recebidoMes = charges.filter(c => c.status === 'pago' && (c.dataPagamento || '').slice(0, 7) === mesAtual)
    .reduce((sum, c) => sum + Number(c.valor), 0);

  const pendentes = abertasMes
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .slice(0, 8);

  const reunioesHoje = meetings.filter(m => m.data === todayISO() && m.status === 'agendada')
    .sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  const proximasReunioes = meetings.filter(m => m.status === 'agendada' && m.data >= todayISO())
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))
    .slice(0, 5);

  const aniversariantesHoje = clients.filter(c => daysUntilBirthday(c.dataNascimento) === 0);
  const contratosHoje = clients
    .map(c => ({ c, info: aniversarioContrato(c.clienteDesde) }))
    .filter(x => x.info && x.info.dias === 0);

  const nomeUsuario = getNomeSaudacao() ? `, ${escapeHtml(getNomeSaudacao())}` : '';
  const proximaReuniao = proximasReunioes[0] || null;

  const abertas = charges.filter(c => chargeStatus(c) !== 'pago');
  const nAtrasadas = abertas.filter(c => chargeStatus(c) === 'atrasado').length;
  const recorrenteMes = clients.filter(c => c.recorrente).reduce((s, c) => s + (Number(c.valorPlano) || 0), 0);
  const nRecorrentes = clients.filter(c => c.recorrente).length;
  const atencao = itensDeAtencao();
  const mesesGrafico = ultimosMeses(6, mesAtual);

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">${getGreeting()}${nomeUsuario}</div>
        <div class="view-desc">${formatDateLongPT()}</div>
      </div>
      <div class="tab-actions">
        <button class="btn btn-ghost btn-sm dashboard-privacy-toggle" id="toggleDashboardValues" type="button" aria-label="${_dashboardValuesHidden ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}" aria-pressed="${_dashboardValuesHidden}" title="${_dashboardValuesHidden ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}"><svg class="ico" aria-hidden="true"><use href="#i-${_dashboardValuesHidden ? 'olhooff' : 'olho'}"/></svg></button>
        <button class="btn btn-primary btn-sm" id="qaCobranca">+ Cobrança</button>
        <button class="btn btn-ghost btn-sm" id="qaCliente">+ Cliente</button>
        <button class="btn btn-ghost btn-sm" id="qaReuniao">+ Reunião</button>
        <button class="btn btn-ghost btn-sm" id="qaOrcamento">+ Orçamento</button>
      </div>
    </div>

    ${aniversariantesHoje.length > 0 ? `
      <div class="today-banner birthday-banner">
        <strong>🎂 Aniversário hoje:</strong>
        ${aniversariantesHoje.map(c => `<span class="today-item"><a href="#" data-view-client="${c.id}">${escapeHtml(c.nome)}</a></span>`).join('')}
      </div>
    ` : ''}

    ${contratosHoje.length > 0 ? `
      <div class="today-banner contract-banner">
        <strong>🎉 Aniversário de contrato hoje:</strong>
        ${contratosHoje.map(x => `<span class="today-item"><a href="#" data-view-client="${x.c.id}">${escapeHtml(x.c.nome)} — ${x.info.anos} ano${x.info.anos > 1 ? 's' : ''}</a></span>`).join('')}
      </div>
    ` : ''}

    ${reunioesHoje.length > 0 ? `
      <div class="today-banner">
        <strong>Você tem ${reunioesHoje.length} ${reunioesHoje.length > 1 ? 'reuniões' : 'reunião'} hoje:</strong>
        ${reunioesHoje.map(m => {
          const cli = m.clientId ? clientById(m.clientId) : null;
          return `<span class="today-item">${m.hora ? m.hora + ' — ' : ''}${escapeHtml(m.titulo)}${cli ? ' (' + escapeHtml(cli.nome) + ')' : ''}</span>`;
        }).join('')}
      </div>
    ` : (proximaReuniao ? `
      <div class="countdown-banner">
        <div class="countdown-number">${daysUntil(proximaReuniao.data)}</div>
        <div class="countdown-text">
          <strong>${meetingCountdownLabel(proximaReuniao.data)}</strong> para sua próxima reunião
          <div class="countdown-sub">${escapeHtml(proximaReuniao.titulo)}${proximaReuniao.clientId && clientById(proximaReuniao.clientId) ? ' · ' + escapeHtml(clientById(proximaReuniao.clientId).nome) : ''} — ${formatDateBR(proximaReuniao.data)}${proximaReuniao.hora ? ' às ' + proximaReuniao.hora : ''}</div>
        </div>
      </div>
    ` : '')}

    <div class="cards-grid">
      <div class="stat-card stat-link" data-go="cobrancas">
        <div class="stat-label">A receber</div>
        <div class="stat-value dashboard-money-value">${formatCurrency(aReceber)}</div>
        <div class="stat-sub">${abertasMes.length} cobrança${abertasMes.length === 1 ? '' : 's'} em aberto · ${mesAnoLabel(mesAtual)}</div>
      </div>
      <div class="stat-card stat-link" data-go="cobrancas">
        <div class="stat-label">Recebido no mês</div>
        <div class="stat-value emerald dashboard-money-value">${formatCurrency(recebidoMes)}</div>
        <div class="stat-sub">${mesAnoLabel(mesAtual)}</div>
      </div>
      <div class="stat-card stat-link" data-go-atrasadas="1">
        <div class="stat-label">Atrasado</div>
        <div class="stat-value brick dashboard-money-value">${formatCurrency(atrasado)}</div>
        <div class="stat-sub">${nAtrasadas === 0 ? 'nada atrasado' : nAtrasadas + ' cobrança' + (nAtrasadas === 1 ? '' : 's')}</div>
      </div>
      <div class="stat-card stat-link" data-go="clientes">
        <div class="stat-label">Recorrente / mês</div>
        <div class="stat-value dashboard-money-value">${formatCurrency(recorrenteMes)}</div>
        <div class="stat-sub">${nRecorrentes} de ${clients.length} cliente${clients.length === 1 ? '' : 's'}</div>
      </div>
    </div>

    <div class="dashboard-split">
      <div>
        <div class="section-title section-title-row"><span>Entradas e saídas</span><a href="#" class="section-link" data-go="saidas">ver saídas →</a></div>
        <div class="painel-bloco dashboard-grafico">
          <p class="painel-nota">Últimos 6 meses da carteira pessoal, sem a ORVYN</p>
          ${graficoMensal({ titulo: 'Entradas e saídas dos últimos 6 meses', meses: mesesGrafico, destaque: mesAtual, series: [
            { nome: 'Entradas', classe: 'entrada', valores: mesesGrafico.map(totalRecebidoPeriodo) },
            { nome: 'Saídas', classe: 'saida', valores: mesesGrafico.map(m => getSaidas().filter(s => (s.data || '').slice(0, 7) === m).reduce((t, s) => t + (Number(s.valor) || 0), 0)) }
          ] })}
        </div>
        <div class="painel-bloco dashboard-grafico-oculto">Valores ocultos. Use o botão do olho para mostrar.</div>
      </div>
      <div>
        <div class="section-title">Precisa de atenção</div>
        ${atencao.length === 0 ? `<div class="painel-bloco atencao-vazio">Tudo em dia. Nada pendente por aqui.</div>` : `
          <div class="ledger atencao">
            ${atencao.map((a, i) => `
              <button type="button" class="atencao-item" data-atencao="${i}">
                <i class="atencao-cor atencao-${a.nivel}"></i>
                <span><strong>${escapeHtml(a.titulo)}</strong><small>${a.sub}</small></span>
                <b aria-hidden="true">→</b>
              </button>`).join('')}
          </div>`}
      </div>
    </div>

    <div class="dashboard-split">
      <div>
        <div class="section-title section-title-row"><span>Cobranças em aberto · ${mesAnoLabel(mesAtual)}</span><a href="#" class="section-link" data-go="cobrancas">ver todas →</a></div>
        ${renderChargeLedger(pendentes, { compact: true })}
      </div>
      <div>
        <div class="section-title section-title-row"><span>Próximas reuniões</span><a href="#" class="section-link" data-go="agenda">abrir agenda →</a></div>
        ${proximasReunioes.length === 0 ? emptyState('Nada marcado', 'Sua agenda está livre por enquanto.') : `
          <div class="ledger">
            ${proximasReunioes.map(m => {
              const cli = m.clientId ? clientById(m.clientId) : null;
              return `
              <div class="ledger-row">
                <div class="ledger-main">
                  <div class="ledger-title">${escapeHtml(m.titulo)}</div>
                  <div class="ledger-sub">${formatDateBR(m.data)}${m.hora ? ' às ' + m.hora : ''}${cli ? ' · ' + escapeHtml(cli.nome) : ''}</div>
                </div>
                <span class="stamp-badge ${m.data === todayISO() ? 'stamp-pendente' : 'stamp-pausado'}">${meetingCountdownLabel(m.data)}</span>
              </div>`;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;

  applyDashboardValuesVisibility(_dashboardValuesHidden);
  bindChargeActions();
  qsa('[data-view-client]').forEach(a => a.onclick = (e) => { e.preventDefault(); abrirCliente(a.dataset.viewClient); });
  qsa('[data-atencao]').forEach(b => b.onclick = () => atencao[Number(b.dataset.atencao)].abrir());
  qsa('[data-go]').forEach(el => el.onclick = (e) => { e.preventDefault(); navigate(el.dataset.go); });
  qs('[data-go-atrasadas]').onclick = () => abrirCobrancas({ status: 'atrasado' });
  // cartões clicáveis também pelo teclado
  qsa('.stat-link').forEach(el => {
    el.tabIndex = 0; el.setAttribute('role', 'link');
    el.onkeydown = e => { if (e.key === 'Enter') el.click(); };
  });
  qs('#qaCobranca').onclick = () => openChargeModal();
  qs('#qaCliente').onclick = () => openClientModal();
  qs('#qaReuniao').onclick = () => openMeetingModal(null, null, () => renderDashboard());
  qs('#qaOrcamento').onclick = () => { _propostasTab = 'orcamentos'; navigate('propostas'); };
  qs('#toggleDashboardValues').onclick = () => {
    _dashboardValuesHidden = !_dashboardValuesHidden;
    localStorage.setItem('ca_hide_dashboard_values', String(_dashboardValuesHidden));
    applyDashboardValuesVisibility(_dashboardValuesHidden);
    const button = qs('#toggleDashboardValues');
    const label = _dashboardValuesHidden ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros';
    qs('use', button).setAttribute('href', _dashboardValuesHidden ? '#i-olhooff' : '#i-olho');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(_dashboardValuesHidden));
  };
}
