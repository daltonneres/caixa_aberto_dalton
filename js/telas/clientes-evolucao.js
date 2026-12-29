/* Tela: Clientes > Evolução (entradas, pausas, cancelamentos e pontualidade) */
let _evolucaoMeses = 12;

function abasClientes(ativa) {
  return `<div class="portfolio-switch" aria-label="Visão de clientes">
    <button type="button" data-clientes-aba="lista" class="${ativa === 'lista' ? 'active' : ''}">Lista</button>
    <button type="button" data-clientes-aba="evolucao" class="${ativa === 'evolucao' ? 'active' : ''}">Evolução</button>
  </div>`;
}
function ligarAbasClientes() {
  qsa('[data-clientes-aba]').forEach(b => b.onclick = () => { _clientesAba = b.dataset.clientesAba; navigate('clientes'); });
}

function renderClientesEvolucao() {
  const origem = _clientesFiltro.origem;
  const clientes = getClients().filter(c => origem === 'todos' || (origem === 'orvyn') === (c.origem === 'orvyn'));
  const ids = new Set(clientes.map(c => c.id));
  const hoje = todayISO(), mesHoje = mesAtualISO();
  const meses = ultimosMeses(_evolucaoMeses, mesHoje);
  const noPeriodo = d => !!d && d.slice(0, 7) >= meses[0] && d <= hoje;
  const charges = getCharges().filter(ch => ids.has(ch.clientId) && (ch.vencimento || '').slice(0, 7) >= meses[0]);

  const eventos = clientes.flatMap(c => historicoDe(c).map(h => ({ c, h })));
  const entradas = clientes.map(c => entradaDoCliente(c));
  const semData = entradas.filter(d => !d).length;
  const cancelados = eventos.filter(({ h }) => h.tipo === 'cancelamento' && !h.revertidoEm && h.fim < hoje);
  const pausas = eventos.filter(({ h }) => h.tipo === 'pausa');
  const porMes = (lista, data) => meses.map(m => lista.filter(x => (data(x) || '').startsWith(m)).length);
  const fimDoMes = m => m === mesHoje ? hoje : somarDias(proximoMesISO(m) + '-01', -1);
  const ativosMes = meses.map(m => clientes.filter((c, i) => situacaoNoDia(c, fimDoMes(m), entradas[i]) === 'ativo').length);

  const conta = s => clientes.filter(c => situacaoCliente(c) === s).length;
  const geral = resumoPagamentos(charges);
  const pgMes = meses.map(m => resumoPagamentos(charges.filter(ch => ch.vencimento.startsWith(m))));
  const nCanc = cancelados.filter(x => noPeriodo(x.h.fim)).length;
  const nPausas = pausas.filter(x => noPeriodo(x.h.desde)).length;
  const numero = v => String(v);

  const porCliente = clientes.map(c => ({ c, r: resumoPagamentos(charges.filter(ch => ch.clientId === c.id)) }))
    .sort((a, b) => (a.r.pct ?? 101) - (b.r.pct ?? 101) || a.c.nome.localeCompare(b.c.nome, 'pt-BR'));
  const recentes = eventos.filter(({ h }) => noPeriodo(dataDoRegistro(h)) || dataDoRegistro(h) > hoje)
    .sort((a, b) => dataDoRegistro(b.h).localeCompare(dataDoRegistro(a.h))).slice(0, 15);

  qs('#main').innerHTML = `
    <div class="view-header"><div><div class="view-title">Clientes</div><div class="view-desc">Entradas, pausas, cancelamentos e pagamentos</div></div></div>
    ${abasClientes('evolucao')}
    ${clientes.length === 0 && origem === 'todos' ? emptyState('Nenhum cliente ainda', 'Cadastre clientes para acompanhar a evolução.') : `
    <div class="rel-filtros">
      <select class="input filter-select" id="evoOrigem" aria-label="Carteira">
        ${[['todos', 'Todas as carteiras'], ['pessoal', 'Dalton Neres Developer'], ['orvyn', 'ORVYN']].map(([v, t]) => `<option value="${v}" ${origem === v ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
      <select class="input filter-select" id="evoMeses" aria-label="Período">
        ${[6, 12].map(n => `<option value="${n}" ${n === _evolucaoMeses ? 'selected' : ''}>Últimos ${n} meses</option>`).join('')}
      </select>
    </div>
    <div class="cards-grid">
      <div class="stat-card"><div class="stat-label">Ativos hoje</div><div class="stat-value emerald">${conta('ativo') + conta('aviso')}</div><div class="stat-sub">${conta('aviso') ? conta('aviso') + ' em aviso prévio' : `de ${clientes.length} no cadastro`}</div></div>
      <div class="stat-card"><div class="stat-label">Pausados hoje</div><div class="stat-value">${conta('pausado')}</div><div class="stat-sub">${plTexto(nPausas, 'pausa', 'pausas')} no período</div></div>
      <div class="stat-card"><div class="stat-label">Cancelamentos</div><div class="stat-value ${nCanc ? 'brick' : ''}">${nCanc}</div><div class="stat-sub">nos últimos ${_evolucaoMeses} meses</div></div>
      <div class="stat-card"><div class="stat-label">Pagos no prazo</div><div class="stat-value">${geral.pct == null ? '—' : geral.pct + '%'}</div><div class="stat-sub">${geral.total ? `${geral.noPrazo} de ${geral.total} cobranças vencidas` : 'nenhuma cobrança vencida'}</div></div>
    </div>

    <div class="dashboard-split evo-split">
      <div>
        <div class="section-title">Movimentação</div>
        <div class="painel-bloco">${graficoMensal({ titulo: 'Clientes novos, pausas e cancelamentos por mês', meses, destaque: mesHoje, inteiro: true, formato: numero, series: [
          { nome: 'Novos', classe: 'entrada', valores: porMes(entradas, d => d) },
          { nome: 'Pausas', classe: 'pausa', valores: porMes(pausas, x => x.h.desde) },
          { nome: 'Cancelamentos', classe: 'saida', valores: porMes(cancelados, x => x.h.fim) }
        ] })}</div>
      </div>
      <div>
        <div class="section-title">Clientes ativos no fim de cada mês</div>
        <div class="painel-bloco">${graficoMensal({ titulo: 'Clientes ativos no fim de cada mês', meses, destaque: mesHoje, inteiro: true, formato: numero, series: [{ nome: 'Ativos', classe: 'entrada', valores: ativosMes }] })}</div>
      </div>
    </div>
    <p class="painel-nota">Pausas e cancelamentos contam a partir de quando são registrados aqui; clientes excluídos não aparecem.${semData ? ` ${plTexto(semData, 'cliente sem data de entrada conta', 'clientes sem data de entrada contam')} como ativo em todos os meses.` : ''}</p>

    <div class="section-title">Cobranças pagas no prazo</div>
    <div class="painel-bloco">
      <p class="painel-nota">Pelo mês do vencimento. Vencida e não paga conta como atraso; isentas ficam de fora.</p>
      ${graficoMensal({ titulo: 'Cobranças pagas no prazo e com atraso por mês', meses, destaque: mesHoje, inteiro: true, formato: numero, series: [
        { nome: 'No prazo', classe: 'entrada', valores: pgMes.map(r => r.noPrazo) },
        { nome: 'Com atraso', classe: 'saida', valores: pgMes.map(r => r.atraso) }
      ], extra: { nome: '% no prazo', valor: i => pgMes[i].pct == null ? '—' : pgMes[i].pct + '%' } })}
    </div>

    <div class="section-title">Por cliente</div>
    <div class="painel-bloco tabela-rolavel"><table class="tabela">
      <thead><tr><th>Cliente</th><th>Situação</th><th>No prazo</th><th>Atraso médio</th><th>Recebido</th><th>Em aberto</th></tr></thead>
      <tbody>${porCliente.map(({ c, r }) => `<tr>
        <td><a href="#" data-view-client="${c.id}">${escapeHtml(c.nome)}</a></td><td>${seloSituacao(c)}</td>
        <td>${r.pct == null ? '—' : `${r.pct}% <small>(${r.noPrazo} de ${r.total})</small>`}</td><td>${r.atraso ? plTexto(r.mediaAtraso, 'dia', 'dias') : '—'}</td>
        <td>${formatCurrency(r.recebido)}</td><td>${formatCurrency(r.aberto)}</td></tr>`).join('')}</tbody>
    </table></div>

    <div class="section-title">Histórico do período</div>
    ${recentes.length ? `<div class="ledger">${recentes.map(({ c, h }) => linhaHistorico(c, h, true)).join('')}</div>` : emptyState('Nada registrado ainda', 'Pausas, cancelamentos e renovações aparecem aqui. Registre pelo cadastro do cliente.')}
    `}`;

  ligarAbasClientes();
  qsa('[data-view-client]').forEach(a => a.onclick = e => { e.preventDefault(); abrirCliente(a.dataset.viewClient); });
  if (!qs('#evoOrigem')) return;
  qs('#evoOrigem').onchange = e => { _clientesFiltro.origem = e.target.value; renderClientesEvolucao(); };
  qs('#evoMeses').onchange = e => { _evolucaoMeses = Number(e.target.value); renderClientesEvolucao(); };
}
