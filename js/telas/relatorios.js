/* Tela: Relatórios */

let _relFiltro = { modo: 'mes', mes: '', ano: '', carteira: 'todas' };

function carteiraDaCobranca(c) {
  const cli = c.clientId ? clientById(c.clientId) : null;
  return cli && cli.origem === 'orvyn' ? 'orvyn' : 'pessoal';
}
function nomeDaCobranca(c) {
  const cli = c.clientId ? clientById(c.clientId) : null;
  return cli ? cli.nome : (c.avulsoNome || 'Cliente removido');
}
function somaValores(lista) { return lista.reduce((s, c) => s + (Number(c.valor) || 0), 0); }

function renderRelatorios() {
  const mesAtual = mesAtualISO();
  const f = _relFiltro;
  if (!f.mes) f.mes = mesAtual;
  if (!f.ano) f.ano = mesAtual.slice(0, 4);
  const porAno = f.modo === 'ano';
  const periodo = porAno ? f.ano : f.mes;
  const rotulo = porAno ? f.ano : mesAnoLabel(f.mes);
  const anterior = porAno ? String(Number(f.ano) - 1) : mesAnteriorISO(f.mes);
  const noPeriodo = (data, p) => (data || '').slice(0, p.length) === p;

  const charges = getCharges().filter(c => f.carteira === 'todas' || carteiraDaCobranca(c) === f.carteira);
  const pagasTodas = charges.filter(c => c.status === 'pago' && !c.isenta);
  const pagas = pagasTodas.filter(c => noPeriodo(c.dataPagamento, periodo))
    .sort((a, b) => (b.dataPagamento || '').localeCompare(a.dataPagamento || ''));
  const recebido = somaValores(pagas);
  const recebidoAntes = somaValores(pagasTodas.filter(c => noPeriodo(c.dataPagamento, anterior)));
  const variacao = recebidoAntes > 0 ? (recebido - recebidoAntes) / recebidoAntes * 100 : null;
  const abertas = charges.filter(c => chargeStatus(c) !== 'pago' && noPeriodo(c.vencimento, periodo));
  const atrasadas = charges.filter(c => chargeStatus(c) === 'atrasado');

  const meses = porAno
    ? Array.from({ length: 12 }, (_, i) => `${f.ano}-${String(i + 1).padStart(2, '0')}`)
    : ultimosMeses(12, f.mes);
  const porMes = meses.map(m => somaValores(pagasTodas.filter(c => noPeriodo(c.dataPagamento, m))));

  const agrupar = chave => {
    const mapa = new Map();
    pagas.forEach(c => { const k = chave(c); const g = mapa.get(k.id) || { nome: k.nome, valor: 0, qtd: 0 }; g.valor += Number(c.valor) || 0; g.qtd++; mapa.set(k.id, g); });
    return [...mapa.values()].sort((a, b) => b.valor - a.valor);
  };
  const clientes = agrupar(c => ({ id: c.clientId || 'avulso:' + nomeDaCobranca(c), nome: nomeDaCobranca(c) }));
  const formas = agrupar(c => { const n = c.formaPagamentoUsada ? formaPagamentoLabel(c.formaPagamentoUsada) : 'Não informada'; return { id: n, nome: n }; });
  const barras = lista => `<div class="cat-list">${lista.map(g => {
    const pct = recebido > 0 ? Math.round(g.valor / recebido * 100) : 0;
    return `<div class="cat-row"><div class="cat-row-top"><span>${escapeHtml(g.nome)}</span><span class="cat-valor">${formatCurrency(g.valor)} · ${pct}%</span></div><div class="gasto-bar"><div class="gasto-bar-fill neutro" style="width:${pct}%;"></div></div></div>`;
  }).join('')}</div>`;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Relatórios</div>
        <div class="view-desc">Quanto entrou, de quem e como. Valores pela data do pagamento.</div>
      </div>
      <div class="tab-actions nao-imprimir">
        <button class="btn btn-ghost" id="btnImprimir">Imprimir</button>
        <button class="btn btn-ghost" id="btnExportTudo">Exportar tudo</button>
        <button class="btn btn-primary" id="btnExportCSV">Exportar período</button>
      </div>
    </div>

    <div class="rel-filtros nao-imprimir">
      <div class="portfolio-switch" role="group" aria-label="Período do relatório">
        <button type="button" data-rel-modo="mes" class="${porAno ? '' : 'active'}" aria-pressed="${!porAno}">Mês</button>
        <button type="button" data-rel-modo="ano" class="${porAno ? 'active' : ''}" aria-pressed="${porAno}">Ano</button>
      </div>
      <div class="periodo-nav">
        <button class="btn btn-ghost btn-sm" id="relAnt" aria-label="Período anterior">‹</button>
        <div class="periodo-label">${rotulo}</div>
        <button class="btn btn-ghost btn-sm" id="relProx" aria-label="Próximo período" ${periodo >= mesAtual.slice(0, periodo.length) ? 'disabled' : ''}>›</button>
      </div>
      <select class="input filter-select" id="relCarteira" aria-label="Carteira">
        <option value="todas" ${f.carteira === 'todas' ? 'selected' : ''}>Todas as carteiras</option>
        <option value="pessoal" ${f.carteira === 'pessoal' ? 'selected' : ''}>Dalton Neres Developer</option>
        <option value="orvyn" ${f.carteira === 'orvyn' ? 'selected' : ''}>ORVYN</option>
      </select>
    </div>
    <div class="so-impressao">${escapeHtml(rotulo)} · ${{ todas: 'Todas as carteiras', pessoal: 'Dalton Neres Developer', orvyn: 'ORVYN' }[f.carteira]}</div>

    <div class="cards-grid">
      <div class="stat-card">
        <div class="stat-label">Recebido</div>
        <div class="stat-value emerald">${formatCurrency(recebido)}</div>
        <div class="stat-sub">${variacao == null ? 'sem valor no período anterior para comparar' : `${variacao >= 0 ? '▲' : '▼'} ${Math.abs(variacao).toFixed(0)}% em relação a ${porAno ? anterior : mesAnoLabel(anterior).toLowerCase()}`}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pagamentos</div>
        <div class="stat-value">${pagas.length}</div>
        <div class="stat-sub">${pagas.length ? 'média de ' + formatCurrency(recebido / pagas.length) : 'nenhum no período'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Em aberto no período</div>
        <div class="stat-value amber">${formatCurrency(somaValores(abertas))}</div>
        <div class="stat-sub">${abertas.length} cobrança${abertas.length === 1 ? '' : 's'} com vencimento no período</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Atrasado hoje</div>
        <div class="stat-value brick">${formatCurrency(somaValores(atrasadas))}</div>
        <div class="stat-sub">${atrasadas.length} cobrança${atrasadas.length === 1 ? '' : 's'}, de qualquer período</div>
      </div>
    </div>

    <div class="section-title">Recebido por mês</div>
    <div class="painel-bloco">${graficoMensal({ titulo: 'Recebido por mês', meses, destaque: porAno ? '' : f.mes, series: [{ nome: 'Recebido', classe: 'entrada', valores: porMes }] })}</div>

    ${pagas.length ? `
    <div class="rel-colunas">
      <div><div class="section-title">Por cliente</div>${barras(clientes.length > 8 ? [...clientes.slice(0, 7), { nome: `Outros ${clientes.length - 7} clientes`, valor: somaValores(clientes.slice(7)) }] : clientes)}</div>
      <div><div class="section-title">Por forma de pagamento</div>${barras(formas)}</div>
    </div>` : ''}

    <div class="section-title">Recebimentos de ${porAno ? rotulo : rotulo.toLowerCase()} (${pagas.length})</div>
    ${pagas.length === 0 ? emptyState('Nada recebido neste período', 'As cobranças marcadas como pagas aparecem aqui.') : `
      <div class="ledger">
        ${pagas.map(c => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(nomeDaCobranca(c))}</div>
              <div class="ledger-sub">${escapeHtml(c.descricao)} · pago em ${formatDateBR(c.dataPagamento)}${c.formaPagamentoUsada ? ' via ' + formaPagamentoLabel(c.formaPagamentoUsada) : ''}</div>
            </div>
            <div class="ledger-value">${formatCurrency(c.valor)}</div>
          </div>`).join('')}
      </div>
    `}
  `;

  const andar = passo => {
    if (porAno) f.ano = String(Number(f.ano) + passo);
    else f.mes = passo < 0 ? mesAnteriorISO(f.mes) : proximoMesISO(f.mes);
    renderRelatorios();
  };
  qs('#relAnt').onclick = () => andar(-1);
  qs('#relProx').onclick = () => andar(1);
  qsa('[data-rel-modo]').forEach(b => b.onclick = () => { f.modo = b.dataset.relModo; renderRelatorios(); });
  qs('#relCarteira').onchange = e => { f.carteira = e.target.value; renderRelatorios(); };
  qs('#btnImprimir').onclick = () => window.print();
  // o arquivo do período leva os pagamentos dele e o que venceu nele e segue em aberto
  qs('#btnExportCSV').onclick = () => exportarRelatorioCSV([...pagas, ...abertas], periodo);
  qs('#btnExportTudo').onclick = () => exportarRelatorioCSV(charges, 'completo');
}

function exportarRelatorioCSV(charges, sufixo) {
  if (!charges.length) { avisar('Não há cobranças para exportar neste período.'); return; }
  const linhas = [['Cliente', 'Carteira', 'Descrição', 'Valor', 'Status', 'Vencimento', 'Data do pagamento', 'Forma de pagamento']];
  charges.forEach(c => linhas.push([
    nomeDaCobranca(c),
    carteiraDaCobranca(c) === 'orvyn' ? 'ORVYN' : 'Pessoal',
    c.descricao || '',
    (Number(c.valor) || 0).toFixed(2).replace('.', ','),
    c.isenta ? 'isenta' : chargeStatus(c),
    formatDateBR(c.vencimento),
    c.dataPagamento ? formatDateBR(c.dataPagamento) : '',
    c.formaPagamentoUsada ? formaPagamentoLabel(c.formaPagamentoUsada) : ''
  ]));
  // texto começando com = + - @ seria executado como fórmula pelo Excel
  const celula = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+,\d{2}$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const csv = linhas.map(l => l.map(celula).join(';')).join('\r\n');
  baixarArquivo(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }), `relatorio-caixa-aberto-${sufixo}.csv`);
}
