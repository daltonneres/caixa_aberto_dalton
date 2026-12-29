/* Tela: Indicações */

// ---------- INDICAÇÕES: isenção programada por mês ----------
function isencaoProgramadaDoMes(c, mes) {
  return (c.isencoesProgramadas || []).find(p => p.mes === mes && !p.aplicadaEm) || null;
}

// Cadastra "este cliente ganha a mensalidade isenta no mês X".
// Se a cobrança desse mês ainda não existe, o gerador automático lança já como isenta.
// Se já existe e está em aberto, troca agora por isenta (valor zero).
async function programarIsencao({ clientId, mes, indicado, usarSaldo }) {
  const cli = clientById(clientId);
  if (!cli) return false;
  if ((cli.isencoesProgramadas || []).some(p => p.mes === mes)) {
    avisar(`${cli.nome} já tem uma isenção cadastrada para ${recMesExtenso(mes)}.`);
    return false;
  }
  const cob = recCobrancaDoMes(cli.id, mes);
  let aplicadaEm = null;
  if (cob) {
    if (cob.isenta) {
      aplicadaEm = todayISO();
    } else if (cob.status === 'pago') {
      avisar(`A mensalidade de ${recMesExtenso(mes)} de ${cli.nome} já foi paga (${formatCurrency(cob.valor)}), então não dá pra isentar esse mês. Escolha outro mês.`);
      return false;
    } else {
      if (!await confirmar(`A mensalidade de ${recMesExtenso(mes)} de ${cli.nome} já foi lançada (${formatCurrency(cob.valor)}). Trocar agora por uma mensalidade isenta (valor zero)?`)) return false;
      saveCharges(getCharges().map(c => c.id !== cob.id ? c : {
        ...c, valorOriginal: Number(c.valor), valor: 0, status: 'pago', dataPagamento: todayISO(), isenta: true, formasPagamento: [],
        descricao: String(c.descricao || '') + ' (isenta por indicação)'
      }));
      aplicadaEm = todayISO();
    }
  }
  const saldo = Number(cli.isencoesDisponiveis) || 0;
  const gasta = !!usarSaldo && saldo > 0;
  saveClients(getClients().map(c => c.id !== cli.id ? c : {
    ...c,
    isencoesProgramadas: [...(c.isencoesProgramadas || []), {
      id: 'isp-' + Date.now().toString(36), mes, indicado: indicado || '', criadoEm: todayISO(), aplicadaEm, usouSaldo: gasta
    }],
    ...(gasta ? { isencoesDisponiveis: saldo - 1 } : { isencoesGanhas: (Number(c.isencoesGanhas) || 0) + 1 }),
    ...(aplicadaEm ? { isencoesUsadas: (Number(c.isencoesUsadas) || 0) + 1 } : {})
  }));
  return true;
}

async function cancelarIsencaoProgramada(clientId, progId) {
  const cli = clientById(clientId);
  const p = cli && (cli.isencoesProgramadas || []).find(x => x.id === progId);
  if (!p) return;
  const cob = p.aplicadaEm ? recCobrancaDoMes(cli.id, p.mes) : null;
  const reverter = !!(cob && cob.isenta);
  const msg = reverter
    ? `A mensalidade de ${recMesExtenso(p.mes)} de ${cli.nome} já foi lançada como isenta. Cancelar vai voltá-la para cobrança normal de ${formatCurrency(cob.valorOriginal || cli.valorPlano)}. Continuar?`
    : `Cancelar a isenção de ${recMesExtenso(p.mes)} de ${cli.nome}? A mensalidade desse mês será cobrada normalmente.`;
  if (!await confirmar(msg)) return;
  if (reverter) {
    const settings = getSettings();
    saveCharges(getCharges().map(c => {
      if (c.id !== cob.id) return c;
      const { valorOriginal, ...rest } = c;
      return {
        ...rest, valor: Number(valorOriginal) || Number(cli.valorPlano) || 0, status: 'pendente', dataPagamento: null, isenta: false,
        descricao: String(c.descricao || '').replace(/ \(isenta[^)]*\)$/, ''), formasPagamento: formasDaRecorrencia(cli, settings)
      };
    }));
  }
  saveClients(getClients().map(c => c.id !== cli.id ? c : {
    ...c,
    isencoesProgramadas: (c.isencoesProgramadas || []).filter(x => x.id !== progId),
    ...(!p.aplicadaEm && p.usouSaldo ? { isencoesDisponiveis: (Number(c.isencoesDisponiveis) || 0) + 1 } : {}),
    ...(p.aplicadaEm ? { isencoesUsadas: Math.max(0, (Number(c.isencoesUsadas) || 0) - 1) } : {})
  }));
  renderIndicacoes();
}

function openIsencaoProgramadaModal(pre) {
  pre = pre || {};
  const recs = getClients().filter(c => c.recorrente).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  if (!recs.length) { avisar('Nenhum cliente com mensalidade automática. Edite um cliente e marque "Lançar a mensalidade automaticamente todo mês".'); return; }
  const mesPadrao = pre.mes || proximoMesISO(todayISO().slice(0, 7));
  const nomes = getClients().map(c => c.nome);
  openModal(`
    <div class="modal-title">🎁 Cadastrar mensalidade isenta</div>
    <div class="field">
      <label class="field-label">Cliente</label>
      <select class="input" id="ipCliente">
        ${recs.map(c => `<option value="${c.id}" ${pre.clientId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Em qual mês ela fica isenta?</label>
      <input class="input" type="month" id="ipMes" value="${mesPadrao}">
      <div class="view-desc" style="margin-top:4px;" id="ipMesDica"></div>
    </div>
    <div class="field">
      <label class="field-label">Quem ela indicou (opcional)</label>
      <input class="input" id="ipIndicado" list="ipNomes" placeholder="Nome de quem foi indicado" value="${escapeHtml(pre.indicado || '')}">
      <datalist id="ipNomes">${nomes.map(n => `<option value="${escapeHtml(n)}"></option>`).join('')}</datalist>
    </div>
    <label id="ipSaldoRow" class="hidden" style="display:flex; gap:8px; align-items:flex-start; font-size:13px; margin-bottom:12px;">
      <input type="checkbox" id="ipSaldo" checked style="margin-top:3px;">
      <span>Essa cliente já ganhou <b id="ipSaldoN">1</b> isenção automática. Usar ela neste mês (recomendado — evita isentar dois meses).</span>
    </label>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="ipCancel">Cancelar</button>
      <button type="button" class="btn btn-primary" id="ipSalvar">Cadastrar isenção</button>
    </div>
  `);
  function atualizar() {
    const cli = clientById(qs('#ipCliente').value);
    const saldo = cli ? (Number(cli.isencoesDisponiveis) || 0) : 0;
    qs('#ipSaldoRow').classList.toggle('hidden', saldo < 1);
    qs('#ipSaldoRow').style.display = saldo < 1 ? 'none' : 'flex';
    qs('#ipSaldoN').textContent = saldo;
    const mes = qs('#ipMes').value;
    const cob = cli && mes ? recCobrancaDoMes(cli.id, mes) : null;
    qs('#ipMesDica').textContent = !mes ? '' :
      cob ? (cob.isenta ? 'Esse mês já está isento.' : cob.status === 'pago' ? '⚠️ Esse mês já foi pago — escolha outro.' : 'Esse mês já foi cobrado: ao salvar, a cobrança em aberto vira isenta.')
          : `A mensalidade de ${recMesExtenso(mes)} vai sair isenta, sem cobrança, quando o sistema a lançar.`;
  }
  qs('#ipCliente').onchange = atualizar;
  qs('#ipMes').onchange = atualizar;
  atualizar();
  qs('#ipCancel').onclick = closeModal;
  qs('#ipSalvar').onclick = async () => {
    const clientId = qs('#ipCliente').value, mes = qs('#ipMes').value;
    if (!clientId || !mes) { avisar('Escolha o cliente e o mês.'); return; }
    const ok = await programarIsencao({ clientId, mes, indicado: qs('#ipIndicado').value.trim(), usarSaldo: qs('#ipSaldo').checked && !qs('#ipSaldoRow').classList.contains('hidden') });
    if (!ok) return;
    closeModal();
    navigate(currentView === 'recorrencias' ? 'recorrencias' : 'indicacoes');
  };
}

function renderIndicacoes() {
  const clients = getClients();
  const progs = [];
  clients.forEach(c => (c.isencoesProgramadas || []).forEach(p => progs.push({ c, p })));
  progs.sort((a, b) => a.p.mes.localeCompare(b.p.mes) || String(a.c.nome).localeCompare(String(b.c.nome)));
  const programadas = progs.filter(x => !x.p.aplicadaEm);
  const aplicadas = progs.filter(x => x.p.aplicadaEm).reverse();
  const comSaldo = clients.filter(c => (Number(c.isencoesDisponiveis) || 0) > 0);
  const indicados = clients.filter(c => c.indicadoPor && clientById(c.indicadoPor));
  const pl = (n, s, p) => (n === 1 ? s : p);

  const cardProg = ({ c, p }) => {
    const aplicada = !!p.aplicadaEm;
    const temTel = !!(c.telefone && onlyDigits(c.telefone).length >= 10);
    const avisada = c.isencaoAvisada && c.isencaoAvisada.mes === p.mes;
    const cobIsenta = aplicada ? recCobrancaDoMes(c.id, p.mes) : null;
    return `
      <div class="ind-card ${aplicada ? 'ind-feito' : 'ind-isento'}">
        <div class="ind-card-topo">
          <div class="ind-nome">${escapeHtml(c.nome)} <span class="ind-seta">·</span> ${recMesExtenso(p.mes)}</div>
          <span class="stamp-badge ${aplicada ? 'stamp-pausado' : 'stamp-pago'}">${aplicada ? '✓ Aplicada' : '🎁 Programada'}</span>
        </div>
        <div class="ind-quando">${aplicada
          ? `A mensalidade de <b>${recMesExtenso(p.mes)}</b> já foi lançada como isenta (valor zero).`
          : `A mensalidade de <b>${recMesExtenso(p.mes)}</b> vai sair <b>isenta</b>: o sistema lança sozinho no início do mês, sem cobrar.`}</div>
        ${p.indicado ? `<div class="ind-meta"><em>Ganhou por indicar</em> ${escapeHtml(p.indicado)}</div>` : ''}
        <div class="ind-acoes">
          ${temTel && cobIsenta ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${cobIsenta.id}">${cobIsenta.enviadaEm ? '✓ Enviada · reenviar' : '📲 Enviar mensalidade (isenta)'}</button>`
            : temTel ? `<button class="btn btn-whatsapp btn-sm" data-aviso-isencao="${c.id}" data-aviso-mes="${p.mes}">📲 ${avisada ? 'Gerar mensagem de novo' : 'Gerar mensagem de aviso'}</button>`
                   : `<span class="view-desc" style="margin:0;">Sem WhatsApp cadastrado.</span>`}
          ${avisada ? `<span class="ind-ok">✓ Aviso enviado em ${formatDateBR(c.isencaoAvisada.em)}</span>` : ''}
          <span class="rec-acoes-sec">
            <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver cliente</button>
            <button class="btn btn-ghost btn-sm" data-ind-cancel="${c.id}" data-ind-prog="${p.id}">Cancelar isenção</button>
          </span>
        </div>
      </div>`;
  };

  const cardSaldo = (c) => {
    const n = Number(c.isencoesDisponiveis) || 0;
    return `
      <div class="ind-card">
        <div class="ind-card-topo">
          <div class="ind-nome">${escapeHtml(c.nome)}</div>
          <span class="stamp-badge stamp-pendente">${n} ${pl(n, 'isenção', 'isenções')} sem mês</span>
        </div>
        <div class="ind-quando">Ganhou automaticamente e será usada na <b>próxima mensalidade</b> lançada. Se quiser outro mês, escolha aqui.</div>
        <div class="ind-acoes">
          <button class="btn btn-primary btn-sm" data-ind-nova-cli="${c.id}">Escolher o mês</button>
          <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver cliente</button>
        </div>
      </div>`;
  };

  const cardIndicado = (c) => {
    const indicador = clientById(c.indicadoPor);
    const passos = [
      { ok: true, txt: 'Indicado cadastrado' },
      { ok: !!c.indicacaoPremiada, txt: 'Pagou a 1ª mensalidade' },
      { ok: !!c.indicacaoPremiada, txt: `${escapeHtml(primeiroNome(indicador.nome))} ganhou 1 isenção` }
    ];
    return `
      <div class="ind-card">
        <div class="ind-card-topo">
          <div class="ind-nome">${escapeHtml(c.nome)} <span class="ind-seta">indicado por</span> ${escapeHtml(indicador.nome)}</div>
          <span class="stamp-badge ${c.indicacaoPremiada ? 'stamp-pago' : 'stamp-pendente'}">${c.indicacaoPremiada ? '🎁 Premiada' : 'Aguardando'}</span>
        </div>
        <div class="ind-passos">${passos.map(p => `<span class="ind-passo ${p.ok ? 'feito' : ''}">${p.ok ? '✅' : '⏳'} ${p.txt}</span>`).join('')}</div>
        <div class="ind-acoes">
          <button class="btn btn-ghost btn-sm" data-ind-nova-cli="${indicador.id}" data-ind-indicado="${escapeHtml(c.nome)}">🎁 Cadastrar isenção pra ${escapeHtml(primeiroNome(indicador.nome))}</button>
        </div>
      </div>`;
  };

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Indicações</div>
        <div class="view-desc">Cadastre em qual mês cada cliente ganha a mensalidade isenta. O sistema respeita o mês escolhido ao lançar a cobrança.</div>
      </div>
      <button class="btn btn-primary" id="btnNovaIsencao">+ Cadastrar isenção</button>
    </div>

    <div class="ind-secao-titulo">Isenções programadas <span class="rec-grupo-n">${programadas.length}</span><small>vão sair isentas no mês indicado</small></div>
    ${programadas.length ? programadas.map(cardProg).join('') : `<div class="ind-vazio">Nenhuma isenção programada. Clique em <b>+ Cadastrar isenção</b>, escolha a cliente e o mês (ex.: Dezembro).</div>`}

    ${comSaldo.length ? `
      <div class="ind-secao-titulo" style="margin-top:24px;">Ganharam isenção, sem mês definido <span class="rec-grupo-n">${comSaldo.length}</span><small>serão usadas na próxima mensalidade</small></div>
      ${comSaldo.map(cardSaldo).join('')}` : ''}

    ${aplicadas.length ? `
      <div class="ind-secao-titulo" style="margin-top:24px;">Já aplicadas <span class="rec-grupo-n">${aplicadas.length}</span><small>meses que já saíram isentos</small></div>
      ${aplicadas.map(cardProg).join('')}` : ''}

    <div class="ind-secao-titulo" style="margin-top:24px;">Indicações registradas <span class="rec-grupo-n">${indicados.length}</span><small>quem indicou quem (cadastro do cliente → "Indicado por")</small></div>
    ${indicados.length ? indicados.map(cardIndicado).join('') : `<div class="ind-vazio">Nenhuma indicação registrada no cadastro de clientes.</div>`}
    <div style="height:30px;"></div>
  `;

  qs('#btnNovaIsencao').onclick = () => openIsencaoProgramadaModal();
  qsa('[data-ind-nova-cli]').forEach(b => b.onclick = () => openIsencaoProgramadaModal({ clientId: b.dataset.indNovaCli, indicado: b.dataset.indIndicado || '' }));
  qsa('[data-ind-cancel]').forEach(b => b.onclick = () => cancelarIsencaoProgramada(b.dataset.indCancel, b.dataset.indProg));
  qsa('[data-aviso-isencao]').forEach(b => b.onclick = () => openIsencaoWhatsappModal(b.dataset.avisoIsencao, b.dataset.avisoMes));
  qsa('[data-send-charge]').forEach(b => b.onclick = () => openWhatsappModal(b.dataset.sendCharge));
  qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
}
