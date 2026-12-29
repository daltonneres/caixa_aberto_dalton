/* Lançamento automático de mensalidades e isenções por indicação */

// ---------- MENSALIDADES RECORRENTES + INDICAÇÕES ----------
// Cliente com "recorrente = true" ganha uma cobrança de mensalidade lançada
// sozinha a cada mês (valor = valorPlano, vence no diaVencimento).
// Indicação: quando o cliente INDICADO paga a 1ª mensalidade, quem indicou
// ganha 1 mensalidade isenta, que é usada na próxima cobrança recorrente
// gerada (ou manualmente, no botão "Isentar" de uma mensalidade em aberto).
function proximoMesISO(mes) {
  let [a, m] = mes.split('-').map(Number);
  m++;
  if (m > 12) { m = 1; a++; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
function competenciaLabel(mes) {
  const [a, m] = mes.split('-');
  return `${m}/${a}`;
}
function diaVencimentoValido(d) {
  const n = Math.round(Number(d));
  return Number.isFinite(n) ? Math.min(28, Math.max(1, n)) : 5;
}

// Como cada cliente recorrente paga a mensalidade: 'pix' (padrão), 'boleto' ou 'cartao'.
// Boleto e cartão são gerados por você a cada ciclo (depois que o anterior foi pago),
// então a cobrança nasce sozinha, mas "sem os dados" até você anexar o boleto/link.
function formaRecorrenciaDoCliente(c) {
  const f = c && c.formaPagamentoRecorrente;
  return ['pix', 'boleto', 'cartao'].includes(f) ? f : 'pix';
}
function formasDaRecorrencia(cli, settings) {
  const f = formaRecorrenciaDoCliente(cli);
  if (f === 'boleto') return ['boleto'];
  if (f === 'cartao') return ['cartao'];
  return settings.pix ? ['pix'] : [];
}
// Quais dados de pagamento ainda faltam anexar numa cobrança em aberto.
function chargeFaltaDados(c) {
  if (!c || c.status === 'pago' || c.isenta || !(Number(c.valor) > 0)) return [];
  const f = c.formasPagamento || [];
  const falta = [];
  if (f.includes('boleto') && !c.boletoLink && !c.boletoCodigo) falta.push('boleto');
  if (f.includes('cartao') && !c.linkPagamentoCartao) falta.push('cartao');
  return falta;
}
const FALTA_LABEL = { boleto: 'boleto', cartao: 'link do cartão' };

// Lança as mensalidades que faltam (do mês de início até o mês atual).
// É idempotente: o id da cobrança é fixo (rec-<cliente>-<mês>), então rodar
// várias vezes nunca duplica. Retorna quantas cobranças foram criadas.
function gerarMensalidadesRecorrentes() {
  if (!_docRef) return 0;
  const mesHoje = todayISO().slice(0, 7);
  const settings = getSettings();
  const charges = getCharges().slice();
  const ids = new Set(charges.map(c => c.id));
  let criadas = 0;
  let mudouClientes = false;

  // reajuste que chegou na data e fim de aviso prévio (ver ciclo-cliente.js)
  const encerrar = c => {
    const novo = aplicarCicloNaData(c, todayISO());
    if (novo !== c) mudouClientes = true;
    return novo;
  };
  const clients = getClients().map(c => {
    if (!c.recorrente || !(Number(c.valorPlano) > 0) || pausaAberta(c)) return encerrar(c);
    let mes = c.recorrenciaInicio || mesHoje;
    if (c.recorrenciaUltimoMes && proximoMesISO(c.recorrenciaUltimoMes) > mes) mes = proximoMesISO(c.recorrenciaUltimoMes);
    if (mes > mesHoje) return encerrar(c);
    const canc = cancelamentoAberto(c);

    let cli = { ...c };
    let guard = 0, avancou = false;
    while (mes <= mesHoje && guard++ < 36) {
      const id = `rec-${cli.id}-${mes}`;
      const venc = `${mes}-${String(diaVencimentoValido(cli.diaVencimento)).padStart(2, '0')}`;
      if (canc && venc > canc.fim) break; // depois do último dia não há cobrança
      if (!ids.has(id) && !cobMensalidadeNoMes(charges, cli.id, mes)) {
        const valorDoMes = valorMensalidadeEm(cli, venc);
        const planoTxt = cli.plano || 'plano';
        const base = {
          id, clientId: cli.id, avulsoNome: null, avulsoTelefone: null,
          tipo: 'mensalidade', competencia: mes, recorrente: true,
          vencimento: venc, createdAt: todayISO(), linkPagamentoCartao: null, boletoLink: null, boletoCodigo: null
        };
        const prog = (cli.isencoesProgramadas || []).find(p => p.mes === mes && !p.aplicadaEm);
        if (prog || (Number(cli.isencoesDisponiveis) || 0) > 0) {
          charges.push({
            ...base,
            descricao: `Mensalidade ${competenciaLabel(mes)} — ${planoTxt} (isenta por indicação)`,
            valor: 0, valorOriginal: valorDoMes,
            status: 'pago', dataPagamento: todayISO(), isenta: true, formasPagamento: []
          });
          if (prog) cli.isencoesProgramadas = cli.isencoesProgramadas.map(p => p === prog ? { ...p, aplicadaEm: todayISO() } : p);
          else cli.isencoesDisponiveis = Number(cli.isencoesDisponiveis) - 1;
          cli.isencoesUsadas = (Number(cli.isencoesUsadas) || 0) + 1;
        } else {
          const nova = {
            ...base,
            descricao: `Mensalidade ${competenciaLabel(mes)} — ${planoTxt}`,
            valor: valorDoMes,
            status: 'pendente', dataPagamento: null,
            formasPagamento: formasDaRecorrencia(cli, settings)
          };
          charges.push(nova);
        }
        ids.add(id);
        criadas++;
      }
      cli.recorrenciaUltimoMes = mes;
      avancou = true;
      mes = proximoMesISO(mes);
    }
    if (!avancou) return encerrar(c);
    mudouClientes = true;
    return encerrar(cli);
  });

  if (criadas > 0 || mudouClientes) {
    _clients = clients;
    _charges = charges;
    queuePersist();
  }
  return criadas;
}

// Chamado quando uma cobrança é marcada como paga. Se for a 1ª mensalidade
// paga de um cliente indicado por outro cliente, premia quem indicou.
// Retorna o nome de quem ganhou a isenção (ou null).
function concederIsencaoPorIndicacao(charge) {
  if (!charge || !charge.clientId || charge.tipo !== 'mensalidade' || charge.isenta) return null;
  const indicado = clientById(charge.clientId);
  if (!indicado || !indicado.indicadoPor || indicado.indicacaoPremiada) return null;
  const indicador = clientById(indicado.indicadoPor);
  if (!indicador) return null;
  const jaPagouAntes = getCharges().some(ch =>
    ch.id !== charge.id && ch.clientId === indicado.id && ch.tipo === 'mensalidade' && !ch.isenta && ch.status === 'pago');
  if (jaPagouAntes) return null;

  saveClients(getClients().map(c => {
    if (c.id === indicador.id) {
      return { ...c, isencoesDisponiveis: (Number(c.isencoesDisponiveis) || 0) + 1, isencoesGanhas: (Number(c.isencoesGanhas) || 0) + 1 };
    }
    if (c.id === indicado.id) {
      return { ...c, indicacaoPremiada: true, indicacaoPremiadaEm: todayISO() };
    }
    return c;
  }));
  return indicador.nome;
}

// Troca uma mensalidade em aberto por isenta, gastando 1 isenção do cliente.
async function isentarCobranca(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge || !charge.clientId) return;
  const cli = clientById(charge.clientId);
  if (!cli || (Number(cli.isencoesDisponiveis) || 0) < 1) { avisar('Esse cliente não tem mensalidade isenta disponível.'); return; }
  if (!await confirmar(`Usar 1 mensalidade isenta de ${cli.nome} nesta cobrança (${formatCurrency(charge.valor)})? Ela vai ficar como paga, com valor zero.`)) return;
  saveCharges(getCharges().map(c => c.id !== chargeId ? c : {
    ...c, valorOriginal: Number(c.valor), valor: 0, status: 'pago', dataPagamento: todayISO(), isenta: true,
    descricao: c.descricao + ' (isenta por indicação)'
  }));
  saveClients(getClients().map(c => c.id !== cli.id ? c : {
    ...c, isencoesDisponiveis: Number(c.isencoesDisponiveis) - 1, isencoesUsadas: (Number(c.isencoesUsadas) || 0) + 1
  }));
  atualizarTela();
}

// agrupa várias mudanças rápidas seguidas numa única escrita no Firestore
