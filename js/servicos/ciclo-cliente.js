/* Ciclo do cliente: pausa, cancelamento, retomada, renovação anual e reajuste

   Tudo fica em client.historico, uma lista de registros com data:
     { tipo:'pausa',        desde, previsao, motivo, recorrenteAntes, ate }
     { tipo:'cancelamento', pedidoEm, avisoDias, fim, modalidade, iniciativa, motivo,
                            recorrenteAntes, voltouEm, revertidoEm, entregueEm }
     { tipo:'renovacao',    data, vigencia, percentual, valorAntes, valorDepois, indice, aplicada }
   A situação do cliente é sempre calculada a partir dela, nunca guardada à parte. */

// Prazos do modelo de contrato (assets/contrato-template). Se mudar lá, mude aqui.
const PRAZO_AVISO_PREVIO = 30;      // item 14.5
const PRAZO_AVISO_REAJUSTE = 30;    // itens 6.4 e 10.4.3
const PRAZO_ENTREGA_ARQUIVOS = 15;  // item 14.6
const ANTECEDENCIA_RENOVACAO = 45;  // quando o app começa a avisar: 15 dias de folga antes do prazo acima
const TOLERANCIA_RENOVACAO = 60;    // renovação passada e não registrada continua aparecendo por este tempo

const SITUACAO = {
  ativo: { rotulo: 'Ativo', classe: 'stamp-pago' },
  pausado: { rotulo: 'Pausado', classe: 'stamp-pausado' },
  aviso: { rotulo: 'Em aviso prévio', classe: 'stamp-pendente' },
  cancelado: { rotulo: 'Cancelado', classe: 'stamp-atrasado' }
};
const MODALIDADES_CANCELAMENTO = {
  aviso: { rotulo: 'Com aviso prévio', dias: PRAZO_AVISO_PREVIO, item: '14.5' },
  acordo: { rotulo: 'De comum acordo', dias: 0, item: '' },
  descumprimento: { rotulo: 'Por descumprimento do contrato', dias: 0, item: '14.4' }
};
const MOTIVOS_CANCELAMENTO = ['Preço', 'Encerrou as atividades', 'Mudou de fornecedor', 'Não usa mais o serviço', 'Insatisfação com o serviço', 'Falta de pagamento'];
const MOTIVOS_PAUSA = ['Dificuldade financeira', 'Baixa temporada', 'Reforma ou mudança', 'Projeto parado'];

// ---------- consultas ----------
const historicoDe = c => (c && c.historico) || [];
const pausaAberta = c => historicoDe(c).find(h => h.tipo === 'pausa' && !h.ate) || null;
const cancelamentoAberto = c => historicoDe(c).find(h => h.tipo === 'cancelamento' && !h.voltouEm && !h.revertidoEm) || null;

function situacaoCliente(c) {
  const canc = cancelamentoAberto(c);
  if (canc) return todayISO() > canc.fim ? 'cancelado' : 'aviso';
  return pausaAberta(c) ? 'pausado' : 'ativo';
}
function seloSituacao(c) {
  const s = SITUACAO[situacaoCliente(c)];
  return `<span class="stamp-badge ${s.classe}">${s.rotulo}</span>`;
}
function somarAnos(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(a + n, m, 0)).getUTCDate(); // 29/02 vira 28/02
  return `${a + n}-${String(m).padStart(2, '0')}-${String(Math.min(d, ultimoDia)).padStart(2, '0')}`;
}
function contratoDoCliente(id) {
  return getContratos().filter(k => k._clientId === id && k.data_assinatura)
    .sort((a, b) => b.data_assinatura.localeCompare(a.data_assinatura))[0] || null;
}

// Data-base: o mais recente entre assinatura do contrato, última renovação e volta de um
// cancelamento. Sem nada disso, vale o "cliente desde".
// primeira mensalidade cobrada; sem cobrança lançada, vale o início da recorrência
function inicioDaCobranca(c) {
  const primeira = getCharges().filter(ch => ch.clientId === c.id && cobrancaEhMensalidade(ch) && Number(ch.valor) > 0 && ch.vencimento)
    .map(ch => ch.vencimento).sort()[0];
  if (primeira) return primeira;
  return c.recorrenciaInicio ? `${c.recorrenciaInicio}-${String(diaVencimentoValido(c.diaVencimento)).padStart(2, '0')}` : null;
}
function proximaRenovacao(c) {
  if (!(Number(c.valorPlano) > 0) || cancelamentoAberto(c)) return null;
  const contrato = contratoDoCliente(c.id);
  const bases = [inicioDaCobranca(c) || (contrato && contrato.data_assinatura),
    ...historicoDe(c).map(h => h.tipo === 'renovacao' ? h.data : h.tipo === 'cancelamento' ? h.voltouEm : null)].filter(Boolean).sort();
  const base = bases.pop() || c.clienteDesde;
  if (!base) return null;
  let anos = 1;
  while (daysUntil(somarAnos(base, anos)) < -TOLERANCIA_RENOVACAO) anos++;
  const data = somarAnos(base, anos);
  return { data, dias: daysUntil(data), limite: somarDias(data, -PRAZO_AVISO_REAJUSTE) };
}
function renovacaoProxima(c) {
  const r = proximaRenovacao(c);
  return r && r.dias <= ANTECEDENCIA_RENOVACAO ? r : null;
}
function textoRenovacao(r) {
  if (r.dias < 0) return `venceu há ${-r.dias} dia${r.dias === -1 ? '' : 's'}`;
  return r.dias === 0 ? 'é hoje' : `em ${r.dias} dia${r.dias === 1 ? '' : 's'}`;
}
// reajustes ainda não aplicados; durante o aviso prévio vale o preço antigo (item 6.5 do contrato)
const renovacoesPendentes = c => cancelamentoAberto(c) ? [] : historicoDe(c).filter(h => h.tipo === 'renovacao' && !h.aplicada);
const reajusteAgendado = c => renovacoesPendentes(c).find(h => h.valorDepois !== h.valorAntes) || null;

// ---------- efeito nas mensalidades automáticas ----------
// valor da mensalidade que vence em "data", já contando reajuste agendado
function valorMensalidadeEm(c, data) {
  const r = renovacoesPendentes(c).filter(h => h.vigencia <= data)
    .sort((a, b) => a.vigencia.localeCompare(b.vigencia)).pop();
  return Number(r ? r.valorDepois : c.valorPlano);
}
// Põe em vigor o que chegou na data. Devolve o MESMO objeto quando nada mudou.
function aplicarCicloNaData(c, hoje) {
  let novo = c;
  const vencidas = renovacoesPendentes(c).filter(h => h.vigencia <= hoje);
  if (vencidas.length) {
    novo = { ...novo, valorPlano: valorMensalidadeEm(c, hoje),
      historico: c.historico.map(h => vencidas.includes(h) ? { ...h, aplicada: true } : h) };
  }
  const canc = cancelamentoAberto(c);
  if (canc && hoje > canc.fim && c.recorrente) novo = { ...novo, recorrente: false };
  return novo;
}
function mensalidadesEmAberto(clientId, teste) {
  return getCharges().filter(ch => ch.clientId === clientId && ch.status !== 'pago' && cobrancaEhMensalidade(ch) && teste(ch.vencimento || ''))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}
// mensalidades que ainda vão ser lançadas até o último dia do aviso prévio
function mensalidadesAteOFim(c, fim) {
  const lista = [];
  if (!c.recorrente || !(Number(c.valorPlano) > 0)) return lista;
  let mes = c.recorrenciaUltimoMes ? proximoMesISO(c.recorrenciaUltimoMes) : mesAtualISO();
  if (c.recorrenciaInicio && c.recorrenciaInicio > mes) mes = c.recorrenciaInicio;
  for (let i = 0; i < 24; i++, mes = proximoMesISO(mes)) {
    const vencimento = `${mes}-${String(diaVencimentoValido(c.diaVencimento)).padStart(2, '0')}`;
    if (vencimento > fim) break;
    const isenta = (c.isencoesProgramadas || []).some(p => p.mes === mes && !p.aplicadaEm);
    if (!isenta && !cobMensalidadeNoMes(getCharges(), c.id, mes)) lista.push({ descricao: `Mensalidade ${competenciaLabel(mes)}`, vencimento, valor: valorMensalidadeEm(c, vencimento) });
  }
  return lista;
}

// ---------- números para os gráficos ----------
function entradaDoCliente(c) {
  if (c.clienteDesde) return c.clienteDesde;
  return getCharges().filter(ch => ch.clientId === c.id).map(ch => ch.vencimento).filter(Boolean).sort()[0] || null;
}
// fora | ativo | pausado | cancelado, em qualquer dia passado
function situacaoNoDia(c, dia, entrada = entradaDoCliente(c)) {
  if (entrada && entrada > dia) return 'fora';
  const h = historicoDe(c);
  if (h.some(x => x.tipo === 'cancelamento' && !x.revertidoEm && x.fim < dia && !(x.voltouEm && x.voltouEm <= dia))) return 'cancelado';
  if (h.some(x => x.tipo === 'pausa' && x.desde <= dia && !(x.ate && x.ate <= dia))) return 'pausado';
  return 'ativo';
}
// vencimento no fim de semana pode ser pago na segunda sem contar como atraso
function limiteDoPagamento(venc) {
  const dia = new Date(venc + 'T12:00:00').getDay();
  return dia === 6 ? somarDias(venc, 2) : dia === 0 ? somarDias(venc, 1) : venc;
}
// noPrazo | atraso | null (ainda não venceu, isenta, sem valor ou paga sem data)
function pontualidade(ch) {
  if (ch.isenta || !(Number(ch.valor) > 0) || !ch.vencimento) return null;
  const limite = limiteDoPagamento(ch.vencimento);
  if (ch.status === 'pago') return !ch.dataPagamento ? null : ch.dataPagamento <= limite ? 'noPrazo' : 'atraso';
  return todayISO() > limite ? 'atraso' : null;
}
function resumoPagamentos(charges) {
  const r = { noPrazo: 0, atraso: 0, recebido: 0, aberto: 0, diasAtraso: 0 };
  charges.forEach(ch => {
    const p = pontualidade(ch);
    if (p) r[p]++;
    if (p === 'atraso') r.diasAtraso += Math.round((new Date((ch.status === 'pago' ? ch.dataPagamento : todayISO()) + 'T12:00:00') - new Date(ch.vencimento + 'T12:00:00')) / 86400000);
    if (ch.status === 'pago') r.recebido += ch.isenta ? 0 : Number(ch.valor) || 0; else r.aberto += Number(ch.valor) || 0;
  });
  r.total = r.noPrazo + r.atraso;
  r.pct = r.total ? Math.round(r.noPrazo / r.total * 100) : null;
  r.mediaAtraso = r.atraso ? Math.round(r.diasAtraso / r.atraso) : 0;
  return r;
}

// ---------- gravação ----------
function salvarCiclo(id, mudancas, registro) {
  saveClients(getClients().map(c => c.id !== id ? c : { ...c, ...mudancas, historico: registro ? [...historicoDe(c), registro] : (mudancas.historico || historicoDe(c)) }));
}
function trocarRegistro(c, registroId, mudancas) {
  return historicoDe(c).map(h => h.id === registroId ? { ...h, ...mudancas } : h);
}
// grava com opção de desfazer (cliente e cobranças apagadas junto)
function gravarComDesfazer(cliente, msg, mudancas, registro, cobrancasFora = []) {
  salvarCiclo(cliente.id, mudancas, registro);
  const ids = new Set(cobrancasFora.map(ch => ch.id));
  if (ids.size) saveCharges(getCharges().filter(ch => !ids.has(ch.id)));
  closeModal();
  gerarMensalidadesRecorrentes();
  atualizarTela();
  avisarExclusao(msg, () => {
    saveClients(getClients().map(c => c.id === cliente.id ? cliente : c));
    if (ids.size) saveCharges([...getCharges().filter(ch => !ids.has(ch.id)), ...cobrancasFora]);
  });
}

// ---------- janelas ----------
function campoMotivo(opcoes) {
  return `<div class="field">
    <label class="field-label" for="cicloMotivo">Motivo (opcional)</label>
    <input class="input" id="cicloMotivo" list="cicloMotivos" placeholder="Escolha ou escreva">
    <datalist id="cicloMotivos">${opcoes.map(m => `<option value="${m}"></option>`).join('')}</datalist>
  </div>`;
}
function pintarCobrancasFora(lista, quando) {
  const el = qs('#cicloFora');
  el.innerHTML = !lista.length ? '' : `<label class="ciclo-opcao"><input type="checkbox" id="cicloApagar" checked>
    <span>Excluir ${lista.length === 1 ? 'a mensalidade em aberto que vence' : `as ${lista.length} mensalidades em aberto que vencem`} ${quando}: ${lista.map(ch => `${formatDateBR(ch.vencimento)} (${formatCurrency(ch.valor)})`).join(', ')}</span></label>`;
}

function openPausaModal(clientId) {
  const c = clientById(clientId);
  if (!c || situacaoCliente(c) !== 'ativo') return;
  const hoje = todayISO();
  openModal(`
    <div class="modal-title">Pausar ${escapeHtml(c.nome)}</div>
    <form id="cicloForm">
      <p class="view-desc">Durante a pausa nenhuma mensalidade é lançada, e os meses parados não são cobrados na volta.</p>
      <div class="field-row">
        <div class="field"><label class="field-label" for="cicloDesde">Pausado desde</label><input class="input" type="date" id="cicloDesde" required max="${hoje}" value="${hoje}"></div>
        <div class="field"><label class="field-label" for="cicloPrevisao">Previsão de volta (opcional)</label><input class="input" type="date" id="cicloPrevisao" min="${hoje}"></div>
      </div>
      ${campoMotivo(MOTIVOS_PAUSA)}
      <div id="cicloFora"></div>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" id="cicloCancelar">Voltar</button><button type="submit" class="btn btn-primary">Pausar cliente</button></div>
    </form>`);
  let fora = [];
  const recalcular = () => { const d = qs('#cicloDesde').value; fora = d ? mensalidadesEmAberto(c.id, v => v >= d) : []; pintarCobrancasFora(fora, 'durante a pausa'); };
  recalcular();
  qs('#cicloDesde').onchange = recalcular;
  qs('#cicloCancelar').onclick = closeModal;
  qs('#cicloForm').onsubmit = e => {
    e.preventDefault();
    gravarComDesfazer(c, `${c.nome}: cliente pausado.`, { recorrente: false }, {
      id: uid(), tipo: 'pausa', desde: qs('#cicloDesde').value, previsao: qs('#cicloPrevisao').value || null,
      motivo: qs('#cicloMotivo').value.trim(), recorrenteAntes: !!c.recorrente, ate: null
    }, qs('#cicloApagar') && qs('#cicloApagar').checked ? fora : []);
  };
}

function openCancelamentoModal(clientId) {
  const c = clientById(clientId);
  if (!c || cancelamentoAberto(c)) return;
  const hoje = todayISO();
  const pausa = pausaAberta(c);
  openModal(`
    <div class="modal-title">Cancelar contrato de ${escapeHtml(c.nome)}</div>
    <form id="cicloForm">
      <div class="field-row">
        <div class="field"><label class="field-label" for="cicloModalidade">Tipo</label><select class="input" id="cicloModalidade">${Object.entries(MODALIDADES_CANCELAMENTO).map(([k, m]) => `<option value="${k}">${m.rotulo}</option>`).join('')}</select></div>
        <div class="field"><label class="field-label" for="cicloIniciativa">Quem pediu</label><select class="input" id="cicloIniciativa"><option value="cliente">O cliente</option><option value="prestador">Eu</option></select></div>
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="cicloPedido">Data do pedido</label><input class="input" type="date" id="cicloPedido" required max="${hoje}" value="${hoje}"></div>
        <div class="field"><label class="field-label" for="cicloDias">Aviso prévio (dias)</label><input class="input" type="number" min="0" max="365" step="1" required id="cicloDias" value="${PRAZO_AVISO_PREVIO}"></div>
      </div>
      ${campoMotivo(MOTIVOS_CANCELAMENTO)}
      <div class="ciclo-prazos" id="cicloPrazos" aria-live="polite"></div>
      <div id="cicloFora"></div>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" id="cicloCancelar">Voltar</button><button type="submit" class="btn btn-danger">Registrar cancelamento</button></div>
    </form>`);
  let fora = [], fim = '';
  const recalcular = () => {
    const pedido = qs('#cicloPedido').value;
    const dias = Math.max(0, Math.round(Number(qs('#cicloDias').value) || 0));
    fim = pedido ? somarDias(pedido, dias) : '';
    if (!fim) return;
    const aVencer = temTermosNovos(c) && qs('#cicloIniciativa').value === 'cliente' && qs('#cicloModalidade').value !== 'descumprimento' ? [] : mensalidadesAteOFim(c, fim);
    const abertas = getCharges().filter(ch => ch.clientId === c.id && ch.status !== 'pago' && (ch.vencimento || '') <= fim);
    const linhas = [['Último dia de serviço', formatDateBR(fim)], ['Entregar arquivos e acessos até', formatDateBR(somarDias(fim, PRAZO_ENTREGA_ARQUIVOS))],
      ['Já em aberto até lá', formatCurrency(somaValores(abertas))]];
    if (aVencer.length) linhas.push([`Mensalidades que ainda vencem (${aVencer.length})`, formatCurrency(somaValores(aVencer))]);
    qs('#cicloPrazos').innerHTML = linhas.map(([a, b]) => `<div><span>${a}</span><strong>${b}</strong></div>`).join('');
    fora = mensalidadesEmAberto(c.id, v => v > fim);
    pintarCobrancasFora(fora, 'depois do último dia');
  };
  recalcular();
  qs('#cicloModalidade').onchange = () => { qs('#cicloDias').value = MODALIDADES_CANCELAMENTO[qs('#cicloModalidade').value].dias; recalcular(); };
  qs('#cicloPedido').onchange = recalcular;
  qs('#cicloIniciativa').onchange = recalcular;
  qs('#cicloDias').oninput = recalcular;
  qs('#cicloCancelar').onclick = closeModal;
  qs('#cicloForm').onsubmit = e => {
    e.preventDefault();
    recalcular();
    const registro = {
      id: uid(), tipo: 'cancelamento', pedidoEm: qs('#cicloPedido').value, avisoDias: Math.max(0, Math.round(Number(qs('#cicloDias').value) || 0)), fim,
      modalidade: qs('#cicloModalidade').value, iniciativa: qs('#cicloIniciativa').value, motivo: qs('#cicloMotivo').value.trim(),
      removidas: qs('#cicloApagar') && qs('#cicloApagar').checked ? fora : [], // voltam se o cliente desistir de cancelar
      recorrenteAntes: pausa ? pausa.recorrenteAntes : !!c.recorrente, voltouEm: null, revertidoEm: null, entregueEm: null
    };
    const historico = pausa ? trocarRegistro(c, pausa.id, { ate: fim > pausa.desde ? fim : pausa.desde }) : historicoDe(c);
    const ct = contratoDoCliente(c.id);
    if (temTermosNovos(c) && registro.iniciativa === 'cliente' && registro.modalidade !== 'descumprimento' && Number(c.valorPlano) > 0) {
      // item 14.5: paga só uma mensalidade (a do mês, se ainda aberta) ou mais uma, se a do mês já foi paga
      registro.taxa = true;
      const mes = registro.pedidoEm.slice(0, 7), doMes = cobMensalidadeNoMes(getCharges(), c.id, mes);
      registro.removidas = mensalidadesEmAberto(c.id, v => v.slice(0, 7) > mes);
      const fora = new Set(registro.removidas.map(ch => ch.id)), lista = getCharges().filter(ch => !fora.has(ch.id));
      if (!doMes || doMes.status === 'pago') lista.push({ id: `canc-${registro.id}`, clientId: c.id, descricao: 'Taxa de cancelamento (1 mensalidade)', valor: Number(c.valorPlano), vencimento: registro.pedidoEm, status: 'pendente', dataPagamento: null, tipoCobranca: 'taxa_cancelamento', formasPagamento: [] });
      saveCharges(lista);
      salvarCiclo(c.id, { recorrente: false, historico: [...historico, registro] });
      closeModal(); atualizarTela();
    } else
    gravarComDesfazer(c, `${c.nome}: cancelamento registrado, com serviço até ${formatDateBR(fim)}.`, { historico: [...historico, registro] }, null, registro.removidas);
    enviarTermo(c.id, registro.id);
  };
}

// volta de pausa, de cancelamento ou desistência durante o aviso prévio
async function openRetomarModal(clientId) {
  const c = clientById(clientId);
  if (!c) return;
  const canc = cancelamentoAberto(c), pausa = pausaAberta(c), reg = canc || pausa;
  if (!reg) return;
  const emAviso = situacaoCliente(c) === 'aviso';
  const hoje = todayISO(), mesHoje = mesAtualISO();
  if (emAviso && c.recorrente) {
    if (!await confirmar(`Desistir do cancelamento de ${c.nome}? O contrato segue normalmente, com as mensalidades de sempre.`, { ok: 'Manter cliente' })) return;
    salvarCiclo(c.id, { historico: trocarRegistro(c, canc.id, { revertidoEm: hoje, removidas: [] }) });
    const existentes = new Set(getCharges().map(ch => ch.id));
    saveCharges([...getCharges().filter(ch => ch.id !== `canc-${canc.id}` || ch.status === 'pago'), ...(canc.removidas || []).filter(ch => !existentes.has(ch.id))]);
    gerarMensalidadesRecorrentes();
    atualizarTela();
    avisar(`${c.nome}: cancelamento desfeito.`, { tipo: 'ok' });
    return;
  }
  const vencMes = `${mesHoje}-${String(diaVencimentoValido(c.diaVencimento)).padStart(2, '0')}`;
  const mesSugerido = vencMes >= hoje ? mesHoje : proximoMesISO(mesHoje);
  const podeCobrar = Number(c.valorPlano) > 0;
  openModal(`
    <div class="modal-title">${canc && !emAviso ? 'Reativar' : 'Retomar'} ${escapeHtml(c.nome)}</div>
    <form id="cicloForm">
      ${podeCobrar ? `
      <label class="ciclo-opcao"><input type="checkbox" id="cicloCobrar" ${reg.recorrenteAntes ? 'checked' : ''}><span>Voltar a lançar a mensalidade de ${formatCurrency(c.valorPlano)} automaticamente</span></label>
      <div class="field"><label class="field-label" for="cicloMes">Primeira mensalidade</label><input class="input" type="month" id="cicloMes" required min="${mesHoje}" value="${mesSugerido}">
      <div class="view-desc">Os meses anteriores não são cobrados.</div></div>` : `<p class="view-desc">Este cliente não tem valor de plano. Para cobrar todo mês, preencha o plano em "Editar dados".</p>`}
      <div class="modal-actions"><button type="button" class="btn btn-ghost" id="cicloCancelar">Voltar</button><button type="submit" class="btn btn-primary">${canc && !emAviso ? 'Reativar cliente' : 'Retomar cliente'}</button></div>
    </form>`);
  qs('#cicloCancelar').onclick = closeModal;
  qs('#cicloForm').onsubmit = e => {
    e.preventDefault();
    const cobrar = podeCobrar && qs('#cicloCobrar').checked;
    const mes = podeCobrar ? qs('#cicloMes').value : '';
    const mudancas = { historico: trocarRegistro(c, reg.id, canc ? (emAviso ? { revertidoEm: hoje } : { voltouEm: hoje }) : { ate: hoje }), recorrente: cobrar };
    if (cobrar) { mudancas.recorrenciaInicio = mes; mudancas.recorrenciaUltimoMes = mesAnteriorISO(mes); }
    salvarCiclo(c.id, mudancas);
    closeModal();
    gerarMensalidadesRecorrentes();
    atualizarTela();
    avisar(`${c.nome}: cliente ativo de novo.`, { tipo: 'ok' });
  };
}

function openRenovacaoModal(clientId) {
  const c = clientById(clientId);
  if (!c) return;
  const r = proximaRenovacao(c);
  if (!r) { avisar('Para renovar, o cliente precisa ter o valor do plano e a data de "cliente desde" ou um contrato assinado.'); return; }
  const atual = valorMensalidadeEm(c, r.data), hoje = todayISO();
  const minimo = somarDias(hoje, PRAZO_AVISO_REAJUSTE);
  const contrato = contratoDoCliente(c.id);
  openModal(`
    <div class="modal-title">Renovar contrato de ${escapeHtml(c.nome)}</div>
    <form id="cicloForm">
      <p class="view-desc">Mensalidade atual de <strong>${formatCurrency(atual)}</strong>. Renovação ${textoRenovacao(r)} (${formatDateBR(r.data)}).</p>
      <div class="field-row">
        <div class="field"><label class="field-label" for="cicloPct">Reajuste (%)</label><input class="input" type="number" step="0.01" min="-99" max="999" id="cicloPct" placeholder="0 para manter o valor" required></div>
        <div class="field"><label class="field-label" for="cicloValor">Nova mensalidade (R$)</label><input class="input" type="number" step="0.01" min="0.01" id="cicloValor" required value="${atual.toFixed(2)}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label" for="cicloIndice">Referência</label><input class="input" id="cicloIndice" value="${escapeHtml((contrato && contrato.indice_reajuste) || 'IPCA (IBGE)')}">
          <a class="view-desc" href="https://www.ibge.gov.br/explica/inflacao.php" target="_blank" rel="noopener">Consultar o IPCA de 12 meses</a></div>
        <div class="field"><label class="field-label" for="cicloVigencia">Novo valor vale a partir de</label><input class="input" type="date" id="cicloVigencia" required min="${hoje}" value="${r.data > minimo ? r.data : minimo}"></div>
      </div>
      <p class="ciclo-alerta hidden" id="cicloAlerta">O contrato pede ${PRAZO_AVISO_REAJUSTE} dias de antecedência para reajustar. Avisando hoje, o novo valor vale a partir de ${formatDateBR(minimo)}.</p>
      <div class="ciclo-prazos" id="cicloPrazos" aria-live="polite"></div>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" id="cicloCancelar">Voltar</button><button type="submit" class="btn btn-primary">Registrar renovação</button></div>
    </form>`);
  const pct = qs('#cicloPct'), val = qs('#cicloValor');
  const pintar = () => {
    const novo = Number(val.value) || 0;
    qs('#cicloAlerta').classList.toggle('hidden', novo === atual || qs('#cicloVigencia').value >= minimo);
    qs('#cicloPrazos').innerHTML = `<div><span>Diferença por mês</span><strong>${formatCurrency(novo - atual)}</strong></div><div><span>Diferença em 12 meses</span><strong>${formatCurrency((novo - atual) * 12)}</strong></div>`;
  };
  pct.oninput = () => { val.value = (Math.round(atual * (100 + (Number(pct.value) || 0))) / 100).toFixed(2); pintar(); };
  val.oninput = () => { pct.value = Math.round(((Number(val.value) || 0) / atual - 1) * 10000) / 100; pintar(); };
  qs('#cicloVigencia').onchange = pintar;
  pintar();
  qs('#cicloCancelar').onclick = closeModal;
  qs('#cicloForm').onsubmit = e => {
    e.preventDefault();
    const novo = Math.round(Number(val.value) * 100) / 100;
    const registro = { id: uid(), tipo: 'renovacao', registradaEm: hoje, data: r.data, vigencia: qs('#cicloVigencia').value, percentual: Number(pct.value) || 0,
      valorAntes: atual, valorDepois: novo, indice: qs('#cicloIndice').value.trim(), aplicada: false };
    gravarComDesfazer(c, `${c.nome}: renovação registrada.`, {}, registro);
    enviarTermo(c.id, registro.id);
  };
}

async function removerRegistro(clientId, registroId) {
  const c = clientById(clientId);
  const h = historicoDe(c).find(x => x.id === registroId);
  if (!h) return;
  const volta = h.tipo === 'renovacao' && h.aplicada && Number(c.valorPlano) === h.valorDepois && h.valorDepois !== h.valorAntes;
  if (!await confirmar(`Remover este registro do histórico?${volta ? ` A mensalidade volta para ${formatCurrency(h.valorAntes)}. Cobranças já lançadas não mudam.` : ''}`, { ok: 'Remover', perigo: true })) return;
  gravarComDesfazer(c, 'Registro excluído do histórico.', { ...(volta ? { valorPlano: h.valorAntes } : {}), historico: c.historico.filter(x => x.id !== registroId) }, null);
}

// ---------- mensagens e termos ----------
function buildTermoMessage(c, h) {
  if (h.tipo === 'renovacao') {
    const muda = h.valorDepois !== h.valorAntes;
    return `${nomeCurto(c)}, o seu contrato ${h.data < todayISO() ? 'completou' : 'completa'} mais um ano em *${formatDateBR(h.data)}* e será renovado por 12 meses.` +
      (muda ? `\n\nA mensalidade passa de ${formatCurrency(h.valorAntes)} para *${formatCurrency(h.valorDepois)}* nas cobranças com vencimento a partir de *${formatDateBR(h.vigencia)}*${h.indice ? ` (referência: ${h.indice})` : ''}.` : `\n\nA mensalidade continua em *${formatCurrency(h.valorDepois)}*.`) +
      `\n\nO termo de renovação está em anexo. Qualquer dúvida, é só responder por aqui.\n\n${rodapeAutomaticoTexto()}`;
  }
  return `${nomeCurto(c)}, o cancelamento do seu contrato foi registrado.` +
    `\n\n• Pedido em: ${formatDateBR(h.pedidoEm)}\n• Último dia de serviço: *${formatDateBR(h.fim)}*\n• Entrega de arquivos e acessos: até ${formatDateBR(somarDias(h.fim, PRAZO_ENTREGA_ARQUIVOS))}` +
    `\n\nO termo de cancelamento está em anexo, com os valores e prazos. Obrigado pela confiança até aqui.\n\n${rodapeAutomaticoTexto()}`;
}
function enviarTermo(clientId, registroId) {
  const c = clientById(clientId);
  const h = historicoDe(c).find(x => x.id === registroId);
  if (!h) return;
  avisarContratadoIncompleto({ _clientId: clientId }, ['contratado_cpf', 'contratado_cidade_uf']);
  const nome = h.tipo === 'renovacao' ? 'Termo de renovação' : 'Termo de cancelamento';
  openSendWhatsappModal(`${nome} — ${c.nome}`, { ...c, telefone: c.telefone || '' }, buildTermoMessage(c, h), null, { pdf: () => montarTermoPDF(clientId, registroId), pdfLabel: nome + ' em PDF' });
}
async function baixarTermo(clientId, registroId) {
  avisarContratadoIncompleto({ _clientId: clientId }, ['contratado_cpf', 'contratado_cidade_uf']);
  try { const r = await montarTermoPDF(clientId, registroId); baixarArquivo(r.blob, r.filename); }
  catch (err) { console.error(err); avisar('Não consegui gerar o termo agora.\n\nErro técnico: ' + (err && err.message ? err.message : err), { tipo: 'erro' }); }
}

// ---------- bloco do detalhe do cliente ----------
function linhaHistorico(c, h, comNome) {
  const plural = n => `${n} dia${n === 1 ? '' : 's'}`;
  let titulo, sub, aberto = false;
  if (h.tipo === 'pausa') {
    aberto = !h.ate;
    titulo = `Pausa desde ${formatDateBR(h.desde)}`;
    sub = h.ate ? `até ${formatDateBR(h.ate)}` : h.previsao ? `volta prevista para ${formatDateBR(h.previsao)}` : 'sem previsão de volta';
  } else if (h.tipo === 'cancelamento') {
    aberto = !h.voltouEm && !h.revertidoEm;
    titulo = h.revertidoEm ? `Pedido de cancelamento desfeito em ${formatDateBR(h.revertidoEm)}` : `Cancelamento, serviço até ${formatDateBR(h.fim)}`;
    sub = `pedido em ${formatDateBR(h.pedidoEm)}, aviso de ${plural(h.avisoDias)}` + (h.voltouEm ? ` · voltou em ${formatDateBR(h.voltouEm)}` : '') + (h.entregueEm ? ` · arquivos entregues em ${formatDateBR(h.entregueEm)}` : '');
  } else {
    titulo = `Renovação de ${formatDateBR(h.data)}`;
    sub = h.valorDepois === h.valorAntes ? `sem reajuste, ${formatCurrency(h.valorDepois)}`
      : `${formatCurrency(h.valorAntes)} para ${formatCurrency(h.valorDepois)} (${h.percentual.toLocaleString('pt-BR')}%) ${h.aplicada ? 'desde' : 'a partir de'} ${formatDateBR(h.vigencia)}`;
  }
  const temTermo = h.tipo !== 'pausa' && !h.revertidoEm;
  return `
    <div class="ledger-row">
      <div class="ledger-main">
        <div class="ledger-title">${comNome ? `<a href="#" data-view-client="${c.id}">${escapeHtml(c.nome)}</a> · ` : ''}${titulo}</div>
        <div class="ledger-sub">${sub}${h.motivo ? ' · ' + escapeHtml(h.motivo) : ''}</div>
      </div>
      ${comNome ? '' : `<div class="ledger-actions">
        ${temTermo ? `<button class="btn btn-ghost btn-sm" data-termo-pdf="${h.id}">Baixar termo</button><button class="btn btn-whatsapp btn-sm" data-termo-zap="${h.id}">Enviar</button>` : ''}
        ${h.tipo === 'cancelamento' && aberto && !h.entregueEm && todayISO() >= h.fim ? `<button class="btn btn-ghost btn-sm" data-entregue="${h.id}">Arquivos entregues</button>` : ''}
        ${aberto ? '' : `<button class="btn btn-ghost btn-sm" data-hist-del="${h.id}">Remover</button>`}
      </div>`}
    </div>`;
}
const dataDoRegistro = h => h.tipo === 'pausa' ? h.desde : h.tipo === 'cancelamento' ? h.pedidoEm : h.data;

function blocoCicloCliente(c, charges) {
  const sit = situacaoCliente(c), canc = cancelamentoAberto(c), pausa = pausaAberta(c), r = proximaRenovacao(c), ag = reajusteAgendado(c);
  const pg = resumoPagamentos(charges);
  const meses = ultimosMeses(12, mesAtualISO());
  const historico = historicoDe(c).slice().sort((a, b) => dataDoRegistro(b).localeCompare(dataDoRegistro(a)));
  const subSituacao = sit === 'aviso' ? `serviço até ${formatDateBR(canc.fim)}` : sit === 'cancelado' ? `desde ${formatDateBR(canc.fim)}`
    : sit === 'pausado' ? `desde ${formatDateBR(pausa.desde)}` : c.clienteDesde ? `desde ${formatDateBR(c.clienteDesde)}` : '';
  return `
    <div class="section-title section-title-row"><span>Situação do contrato</span>
      <span class="tab-actions">
        ${r ? `<button class="btn ${r.dias <= ANTECEDENCIA_RENOVACAO ? 'btn-primary' : 'btn-ghost'} btn-sm" id="cicloRenovar">Renovar</button>` : ''}
        ${sit === 'ativo' ? '<button class="btn btn-ghost btn-sm" id="cicloPausar">Pausar</button>' : `<button class="btn btn-primary btn-sm" id="cicloRetomar">${sit === 'aviso' ? 'Desistir do cancelamento' : sit === 'cancelado' ? 'Reativar' : 'Retomar'}</button>`}
        ${canc ? '' : '<button class="btn btn-danger btn-sm" id="cicloCancelarContrato">Cancelar contrato</button>'}
      </span></div>
    <div class="cards-grid" style="margin-bottom:16px;">
      <div class="stat-card"><div class="stat-label">Situação</div><div style="margin-top:8px;">${seloSituacao(c)}</div><div class="stat-sub">${subSituacao}</div></div>
      <div class="stat-card"><div class="stat-label">Próxima renovação</div><div class="stat-value" style="font-size:16px;">${r ? formatDateBR(r.data) : '—'}</div>
        <div class="stat-sub">${ag ? `${formatCurrency(ag.valorDepois)} a partir de ${formatDateBR(ag.vigencia)}` : r ? `${textoRenovacao(r)}${r.dias > PRAZO_AVISO_REAJUSTE ? ` · avisar reajuste até ${formatDateBR(r.limite)}` : ''}` : canc ? 'contrato cancelado' : 'falta o plano ou a data de início'}</div></div>
      <div class="stat-card"><div class="stat-label">Pagos no prazo</div><div class="stat-value" style="font-size:16px;">${pg.pct == null ? '—' : pg.pct + '%'}</div>
        <div class="stat-sub">${pg.total ? `${pg.noPrazo} de ${pg.total}${pg.atraso ? ` · atraso médio de ${plTexto(pg.mediaAtraso, 'dia', 'dias')}` : ''}` : 'nenhuma cobrança vencida ainda'}</div></div>
      <div class="stat-card"><div class="stat-label">Já recebido</div><div class="stat-value" style="font-size:16px;">${formatCurrency(pg.recebido)}</div><div class="stat-sub">${pg.aberto ? formatCurrency(pg.aberto) + ' em aberto' : 'nada em aberto'}</div></div>
    </div>
    ${charges.length ? `<div class="painel-bloco"><p class="painel-nota">Pagamentos recebidos nos últimos 12 meses</p>${graficoMensal({ titulo: 'Pagamentos recebidos nos últimos 12 meses', meses, destaque: mesAtualISO(),
      series: [{ nome: 'Recebido', classe: 'entrada', valores: meses.map(m => somaValores(charges.filter(ch => ch.status === 'pago' && !ch.isenta && (ch.dataPagamento || '').startsWith(m)))) }] })}</div>` : ''}
    ${historico.length ? `<div class="ledger" style="margin-bottom:30px;">${historico.map(h => linhaHistorico(c, h)).join('')}</div>` : ''}`;
}
function plTexto(n, um, varios) { return `${n} ${n === 1 ? um : varios}`; }

function ligarCicloCliente(c) {
  const ao = (sel, f) => { const b = qs(sel); if (b) b.onclick = f; };
  ao('#cicloRenovar', () => openRenovacaoModal(c.id));
  ao('#cicloPausar', () => openPausaModal(c.id));
  ao('#cicloRetomar', () => openRetomarModal(c.id));
  ao('#cicloCancelarContrato', () => openCancelamentoModal(c.id));
  qsa('[data-termo-pdf]').forEach(b => b.onclick = () => baixarTermo(c.id, b.dataset.termoPdf));
  qsa('[data-termo-zap]').forEach(b => b.onclick = () => enviarTermo(c.id, b.dataset.termoZap));
  qsa('[data-hist-del]').forEach(b => b.onclick = () => removerRegistro(c.id, b.dataset.histDel));
  qsa('[data-entregue]').forEach(b => b.onclick = () => { salvarCiclo(c.id, { historico: trocarRegistro(clientById(c.id), b.dataset.entregue, { entregueEm: todayISO() }) }); atualizarTela(); });
}

// ---------- avisos do Painel ----------
function atencaoDoCiclo() {
  const itens = [];
  const ativos = getClients();
  const abrirFiltro = status => () => { _clientesAba = 'lista'; _clientesFiltro = { busca: '', status, ordem: 'nome', origem: 'todos' }; navigate('clientes'); };

  dominiosAVencer().forEach(c => itens.push({ nivel: daysUntil(c.dominio.vence) < 0 ? 'alto' : 'medio', titulo: `Domínio ${escapeHtml(c.dominio.nome)}`, sub: `Vence em ${formatDateBR(c.dominio.vence)}`, abrir: () => navigate('dominios') }));
  const renovar = ativos.map(c => ({ c, r: renovacaoProxima(c) })).filter(x => x.r).sort((a, b) => a.r.dias - b.r.dias);
  if (renovar.length === 1) {
    const { c, r } = renovar[0];
    itens.push({ nivel: r.dias < 0 ? 'alto' : 'medio', titulo: r.dias < 0 ? `Contrato de ${c.nome} já fez aniversário` : `Contrato de ${c.nome} renova ${r.dias ? textoRenovacao(r) : 'hoje'}`,
      sub: r.dias > PRAZO_AVISO_REAJUSTE ? `Para reajustar, avise até ${formatDateBR(r.limite)}` : 'Registre a renovação, com ou sem reajuste', abrir: () => { abrirCliente(c.id); openRenovacaoModal(c.id); } });
  } else if (renovar.length) {
    itens.push({ nivel: renovar[0].r.dias < 0 ? 'alto' : 'medio', titulo: `${renovar.length} contratos para renovar`,
      sub: escapeHtml(renovar.slice(0, 2).map(x => `${x.c.nome} (${formatDateBR(x.r.data)})`).join(', ')) + (renovar.length > 2 ? '…' : ''), abrir: abrirFiltro('renovacao') });
  }
  ativos.forEach(c => {
    const canc = cancelamentoAberto(c), pausa = pausaAberta(c);
    if (canc && !canc.entregueEm) {
      const ate = somarDias(canc.fim, PRAZO_ENTREGA_ARQUIVOS), faltam = daysUntil(ate), fim = daysUntil(canc.fim);
      if (fim >= 0 && fim <= 7) itens.push({ nivel: 'medio', titulo: `Aviso prévio de ${c.nome} termina ${fim === 0 ? 'hoje' : 'em ' + plTexto(fim, 'dia', 'dias')}`, sub: 'Confira os valores em aberto', abrir: () => abrirCliente(c.id) });
      // cancelamento antigo, lançado só para constar no histórico, não vira pendência
      else if (fim < 0 && faltam >= -30) itens.push({ nivel: faltam < 0 ? 'alto' : 'medio', titulo: `Entregar arquivos e acessos de ${c.nome}`, sub: `${faltam < 0 ? 'O prazo era' : 'Prazo até'} ${formatDateBR(ate)}`, abrir: () => abrirCliente(c.id) });
    }
    if (pausa && pausa.previsao && pausa.previsao <= todayISO()) itens.push({ nivel: 'medio', titulo: `Pausa de ${c.nome} chegou ao fim previsto`, sub: `Volta prevista para ${formatDateBR(pausa.previsao)}`, abrir: () => abrirCliente(c.id) });
  });
  return itens;
}
