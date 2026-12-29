/* Mensagens prontas e envio pelo WhatsApp */

// ---------- ENVIO WHATSAPP ----------
// obs: WhatsApp usa *asterisco* pra deixar o texto em negrito
// Aviso de bloqueio + rodapé de mensagem automática (entram nas mensagens de cobrança)
const AVISO_BLOQUEIO_TEXTO =
`⚠️ Sem o pagamento identificado até o vencimento, o sistema é *bloqueado* e só é liberado após a identificação.`;

function emitidaEmLabel(d) {
  d = d || new Date();
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} - ${p(d.getHours())}:${p(d.getMinutes())}h`;
}
function rodapeAutomaticoTexto() {
  return `_Mensagem enviada pelo Netbug, agente virtual de IA de Dalton Neres | Developer._\n_Emitida em: ${emitidaEmLabel()}_`;
}

// Cobrança dividida (ex.: escola com duas responsáveis): discrimina a parte de cada uma.
function linhaDivisaoCobranca(charge, client) {
  if (!client || !client.cobrancaDividida || !client.divisao) return '';
  const total = Number(charge.valor) || 0;
  if (charge.isenta || !(total > 0)) return '';
  const d = client.divisao;
  const parte1 = Math.round(total * (Number(d.pct1) || 50)) / 100;
  const parte2 = Math.round((total - parte1) * 100) / 100;
  return `👥 *Cobrança dividida:*\n   • ${d.nome1}: *${formatCurrency(parte1)}*\n   • ${d.nome2}: *${formatCurrency(parte2)}*\n`;
}

// Cliente "usa sistema"? Se o cadastro já tem a marcação, vale ela; senão deduz pelo plano.
function clienteUsaSistema(client) {
  if (!client) return false;
  if (typeof client.usaSistema === 'boolean') return client.usaSistema;
  return /sistema|painel|e-?commerce/i.test(String(client.plano || ''));
}

const MODELO_COBRANCA_PADRAO =
`{primeiro_nome}, segue em anexo a cobrança ({descricao}) com vencimento em *{vencimento_data}*.

{divisao}Os dados para pagamento estão no arquivo.

{aviso_bloqueio}

{rodape_automatico}`;

// Cobrança paga SÓ no cartão: vai só a mensagem (texto com o link), sem PDF.
// Duas variações: mensalidade (pode bloquear o sistema) e contratação/parcela (não tem como bloquear).
// O tipo escolhido ao lançar a cobrança ("Tipo da cobrança") manda na mensagem:
//   mensalidade / mensalidade_recorrente -> mensagem de mensalidade (com aviso de bloqueio)
//   unica / contratacao_inicial / contratacao_final -> sem aviso de bloqueio
// Cobranças antigas (ou lançadas sozinhas todo mês) não têm esse campo: valem recorrente / tipo 'mensalidade'.
const TIPOS_COBRANCA_ROTULO = {
  unica: 'Cobrança única',
  mensalidade: 'Mensalidade',
  mensalidade_recorrente: 'Mensalidade recorrente',
  contratacao_inicial: 'Contratação inicial',
  contratacao_final: 'Contratação final'
};
function cobrancaEhMensalidade(charge) {
  if (!charge) return false;
  if (charge.tipoCobranca) return charge.tipoCobranca === 'mensalidade' || charge.tipoCobranca === 'mensalidade_recorrente';
  return !!(charge.recorrente || charge.tipo === 'mensalidade');
}

function cobrancaSoCartao(charge) {
  const f = (charge && charge.formasPagamento) || [];
  return f.includes('cartao') && !f.includes('pix') && !f.includes('boleto');
}

const MODELO_CARTAO_MENSALIDADE =
`{primeiro_nome}, sua mensalidade ({descricao}) de {valor} vence em *{vencimento_data}*.
{divisao}{pagamento}

{aviso_bloqueio}

{rodape_automatico}`;

const MODELO_CARTAO_CONTRATACAO =
`{primeiro_nome}, pagamento de {descricao}: {valor}, com vencimento em *{vencimento_data}*.
{divisao}{pagamento}

{rodape_automatico}`;

function renderTemplate(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (m, key) => (vars[key] != null ? vars[key] : ''));
}

// Cobrança de cliente recorrente (mensalidade)
function clienteEhRecorrente(charge, client) {
  return !!(charge && (charge.recorrente || (client && client.recorrente)));
}
function pixChaveRotulo(chave) {
  const aleatoria = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(chave || '').trim());
  return aleatoria ? 'Chave PIX (aleatória)' : 'Chave PIX';
}

const MODELO_RECORRENTE_PADRAO =
`{primeiro_nome}, segue em anexo a mensalidade com vencimento em *{vencimento_data}*.

{divisao}Os dados para pagamento estão no arquivo.

{aviso_bloqueio}

{rodape_automatico}`;

// Modelos salvos antes desta versão (com a "montoeira" de avisos) são ignorados
// em favor do novo padrão enxuto; ao salvar de novo, vale o que a pessoa escrever.
const MODELO_VERSAO = 4;
// Modelos salvos com a saudação antiga ("Prezado cliente, segue..." / "Olá, nome!") passam a começar direto pelo primeiro nome.
function saudacaoComNome(t) { return String(t).replace(/Prezado cliente,\s+segue/g, '{primeiro_nome}, segue').replace(/Olá, \{primeiro_nome\}! Segue/g, '{primeiro_nome}, segue'); }
function modeloCobrancaAtual(s) {
  return (s.modeloVersao === MODELO_VERSAO && s.modeloCobranca) ? saudacaoComNome(s.modeloCobranca) : MODELO_COBRANCA_PADRAO;
}
function modeloRecorrenteAtual(s) {
  return (s.modeloVersao === MODELO_VERSAO && s.modeloCobrancaRecorrente) ? saudacaoComNome(s.modeloCobrancaRecorrente) : MODELO_RECORRENTE_PADRAO;
}

function buildLinhasPagamento(charge, settings) {
  // Compatibilidade: cobranças criadas antes dessa opção existir não têm
  // "formasPagamento" salvo — nesse caso, mantém o comportamento de sempre
  // mostrar a chave PIX (se configurada), igual funcionava antes.
  const client = charge.clientId ? clientById(charge.clientId) : null;
  const cfgPix = pixConfigParaCliente(client);
  const formas = charge.formasPagamento || [];
  const ehRecorr = clienteEhRecorrente(charge, client);
  let linhas = '';
  if (chargeAceitaPix(charge, client) && cfgPix.chaveExibida) {
    linhas += `\n💳 ${pixChaveRotulo(cfgPix.chaveExibida)}: *${cfgPix.chaveExibida}*`;
    linhas += `\n🏦 Banco: *${cfgPix.banco}*`;
    linhas += `\n👤 Titular: *${cfgPix.titular}*`;
  }

  if (formas.includes('cartao')) {
    linhas += charge.linkPagamentoCartao
      ? `\n💳 Link para pagar no cartão (crédito/débito): ${charge.linkPagamentoCartao}`
      : (ehRecorr
        ? `\n💳 O link para pagar esta mensalidade no cartão te envio por aqui assim que estiver pronto.`
        : `\n💳 Também aceito cartão de crédito/débito.`);
  }
  if (formas.includes('boleto')) {
    if (charge.boletoLink) linhas += `\n🧾 Boleto: ${charge.boletoLink}`;
    if (charge.boletoCodigo) linhas += `\n🔢 Código de barras: *${charge.boletoCodigo}*`;
    if (!charge.boletoLink && !charge.boletoCodigo) linhas += ehRecorr
      ? `\n🧾 O boleto desta mensalidade te envio por aqui assim que estiver pronto.`
      : `\n🧾 Também aceito boleto (te mando os dados à parte).`;
  }
  if (formas.includes('dinheiro')) {
    linhas += `\n💵 Também aceito em dinheiro.`;
  }
  return linhas;
}

function montarVariaveisMensagemCobranca(charge, client, settings) {
  const quemFala = settings.seuNome ? `Aqui quem fala é *${settings.seuNome}*.` : '';
  const status = chargeStatus(charge);
  const atraso = ''; // cobra uma vez só: sem texto de cobrança repetida/atraso
  const pagamento = buildLinhasPagamento(charge, settings);
  return {
    nome: client.nome,
    primeiro_nome: primeiroNome(client.nome) || 'cliente',
    quem_fala: quemFala,
    descricao: charge.descricao,
    valor: `*${formatCurrency(charge.valor)}*`,
    vencimento_data: formatDateBR(charge.vencimento),
    vencimento_relativo: vencimentoRelativoLabel(charge.vencimento),
    atraso,
    pagamento,
    competencia: charge.competencia ? competenciaLabel(charge.competencia) : String(charge.vencimento || '').slice(5, 7) + '/' + String(charge.vencimento || '').slice(0, 4),
    plano: (client && client.plano) || '',
    divisao: linhaDivisaoCobranca(charge, client),
    // Bloqueio só existe em mensalidade; contratação inicial/final não tem como desativar o sistema.
    aviso_bloqueio: cobrancaEhMensalidade(charge) ? AVISO_BLOQUEIO_TEXTO : '',
    rodape_automatico: rodapeAutomaticoTexto()
  };
}

// Mensalidade recorrente que saiu isenta: mesma mensagem de sempre da mensalidade
// (vai com o PDF em anexo), mas com o valor definido como isento e sem dados de pagamento.
function buildMensagemMensalidadeIsenta(charge, client) {
  const comp = charge.competencia ? recMesExtenso(charge.competencia) : '';
  const prog = (client.isencoesProgramadas || []).find(p => p.mes === charge.competencia);
  const indicados = prog && prog.indicado
    ? [primeiroNome(prog.indicado)]
    : getClients().filter(x => x.indicadoPor === client.id && x.indicacaoPremiada).map(x => primeiroNome(x.nome));
  const porQuem = indicados.length ? ` pela indicação de ${indicados.join(' e ')}` : ' pela sua indicação';
  const planoValor = Number(charge.valorOriginal) || Number(client.valorPlano) || 0;
  return `${nomeCurto(client)}, segue em anexo a mensalidade${comp ? ' de *' + comp + '*' : ''} com vencimento em *${formatDateBR(charge.vencimento)}*.` +
    `\n\nEla está *isenta* neste mês${planoValor > 0 ? ` (valor do plano: ${formatCurrency(planoValor)})` : ''}, como agradecimento${porQuem}. 🎁 *Não há nada a pagar.*` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildMessage(charge, client) {
  if (charge && charge.isenta) return buildMensagemMensalidadeIsenta(charge, client);
  const settings = getSettings();
  const ehMensalidade = cobrancaEhMensalidade(charge);
  let modelo;
  if (cobrancaSoCartao(charge)) {
    modelo = ehMensalidade ? MODELO_CARTAO_MENSALIDADE : MODELO_CARTAO_CONTRATACAO;
  } else {
    // Cliente de mensalidade recorrente tem texto próprio (Configurações → Mensagem de mensalidade)
    modelo = ehMensalidade ? modeloRecorrenteAtual(settings) : modeloCobrancaAtual(settings);
    if (!modelo.includes('{divisao}')) {
      modelo = /\{valor\}.*\n/.test(modelo)
        ? modelo.replace(/(\{valor\}.*\n)/, '$1{divisao}')
        : modelo + '\n\n{divisao}';
    }
    if (ehMensalidade && !modelo.includes('{aviso_bloqueio}')) modelo += '\n\n{aviso_bloqueio}';
    if (!modelo.includes('{rodape_automatico}')) modelo += '\n\n{rodape_automatico}';
  }
  // Linhas vazias (ex.: sem aviso de bloqueio) não deixam buraco na mensagem.
  return renderTemplate(modelo, montarVariaveisMensagemCobranca(charge, client, settings))
    .replace(/\n{3,}/g, '\n\n').trim();
}

// Cobrança é enviada uma vez só: guarda quando foi enviada.
function marcarCobrancaEnviada(chargeId) {
  const lista = getCharges().slice();
  const i = lista.findIndex(c => c.id === chargeId);
  if (i < 0 || lista[i].enviadaEm) return;
  lista[i] = { ...lista[i], enviadaEm: new Date().toISOString() };
  saveCharges(lista);
}

async function openWhatsappModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  const client = charge.clientId ? clientById(charge.clientId) : { nome: charge.avulsoNome, telefone: charge.avulsoTelefone };
  if (!client || !client.telefone) { avisar('Essa cobrança não tem um WhatsApp válido pra enviar.'); return; }
  if (charge.enviadaEm && !await confirmar(`Esta cobrança já foi enviada em ${dataHoraBR(charge.enviadaEm)}. A cobrança é feita uma vez só — enviar de novo mesmo assim?`)) return;
  const falta = chargeFaltaDados(charge);
  if (falta.length && !await confirmar(`Essa cobrança ainda está sem ${falta.map(k => FALTA_LABEL[k]).join(' e ')}. Enviar assim mesmo?\n\n(Cancelar = voltar e anexar primeiro, no botão da cobrança.)`)) return;
  openSendWhatsappModal(`Enviar cobrança — ${client.nome}`, client, buildMessage(charge, client), () => marcarCobrancaEnviada(chargeId), cobrancaSoCartao(charge) ? {} : { pdf: () => gerarCobrancaPDF(chargeId) });
}

function buildMeetingMessage(meeting, client) {
  const settings = getSettings();
  const quemFala = settings.seuNome ? settings.seuNome : '';
  const contagem = meetingCountdownLabel(meeting.data);
  const linhaContagem = contagem === 'Hoje' ? '\n⏰ *É hoje!*'
    : contagem === 'Amanhã' ? '\n⏰ *É amanhã!*'
    : contagem ? `\n⏰ *${contagem}*` : '';
  return `👋 Olá, *${client.nome}*! ${quemFala ? 'Aqui quem fala é *' + quemFala + '*.' : ''}` +
    `\n\n🗓️ Passando pra lembrar da nossa reunião: *${meeting.titulo}*` +
    `\n📅 Data: *${formatDateBR(meeting.data)}${meeting.hora ? ' às ' + meeting.hora : ''}*` +
    `${linhaContagem}` +
    `${meeting.local ? '\n📍 Local/link: ' + meeting.local : ''}` +
    `\n\n😊 Qualquer imprevisto, me avisa por aqui. Até lá!` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildBirthdayMessage(client) {
  const settings = getSettings();
  const quemFala = settings.seuNome ? settings.seuNome : '';
  return `🎉 Feliz aniversário, *${client.nome}*! 🎂` +
    `\n\nDesejo um dia incrível, cheio de alegria e realizações!` +
    `${quemFala ? '\nUm abraço, *' + quemFala + '*.' : ''}` +
    `\n\n🥳🎈` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

// ---------- RECIBO, BLOQUEIO E LIBERAÇÃO ----------
function nomeCurto(client) { return primeiroNome(client && client.nome) || 'Cliente'; }

function buildReciboMessage(charge, client) {
  return `${nomeCurto(client)}, pagamento de ${formatCurrency(charge.valor)} (${charge.descricao || 'cobrança'}) identificado. Segue o recibo em anexo.` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildBloqueioMessage(client) {
  const pend = cobrancaNaoIdentificada(client);
  const motivo = pend
    ? ` por falta de identificação do pagamento (${pend.descricao || 'cobrança'}, venceu em ${formatDateBR(pend.vencimento)}, ${formatCurrency(pend.valor)})`
    : ' por falta de identificação do pagamento';
  return `${nomeCurto(client)}, o sistema foi *bloqueado*${motivo}.` +
    `\n\nAssim que o pagamento for identificado, a liberação é feita em até 48h. Se já pagou, envie o comprovante por aqui.` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildLiberacaoMessage(client) {
  return `${nomeCurto(client)}, pagamento identificado. O sistema foi *liberado*.` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

// ---------- AVISO DE MENSALIDADE ISENTA (indicação) ----------
// Mês em que a próxima isenção do cliente vai ser usada: se já existe uma
// mensalidade isenta lançada que ainda não foi avisada, é ela; senão, é a próxima
// mensalidade recorrente que o sistema vai lançar.
function isencaoMesAlvo(c) {
  const mesHoje = todayISO().slice(0, 7);
  const ja = getCharges()
    .filter(ch => ch.clientId === c.id && ch.isenta && ch.competencia)
    .sort((a, b) => b.competencia.localeCompare(a.competencia))[0];
  if (ja && ja.competencia >= mesHoje) return { mes: ja.competencia, lancada: true, charge: ja };
  const prog = (c.isencoesProgramadas || []).filter(p => !p.aplicadaEm).sort((a, b) => a.mes.localeCompare(b.mes))[0];
  if (prog) return { mes: prog.mes, lancada: false, programada: true, charge: null };
  if ((Number(c.isencoesDisponiveis) || 0) > 0) {
    let mes = c.recorrenciaUltimoMes ? proximoMesISO(c.recorrenciaUltimoMes) : (c.recorrenciaInicio || mesHoje);
    if (mes < mesHoje) mes = mesHoje;
    return { mes, lancada: false, charge: null };
  }
  return null;
}

function buildIsencaoMessage(client, mes) {
  const progMes = (client.isencoesProgramadas || []).find(p => p.mes === mes);
  const indicados = progMes && progMes.indicado
    ? [primeiroNome(progMes.indicado)]
    : getClients().filter(x => x.indicadoPor === client.id && x.indicacaoPremiada).map(x => primeiroNome(x.nome));
  const porQuem = indicados.length ? ` pela indicação de ${indicados.join(' e ')}` : ' pela sua indicação';
  const valor = Number(client.valorPlano) > 0 ? ` (${formatCurrency(client.valorPlano)})` : '';
  const proximo = proximoMesISO(mes);
  return `${nomeCurto(client)}, uma boa notícia! 🎉` +
    `\n\nComo agradecimento${porQuem}, a sua mensalidade de *${recMesExtenso(mes)}*${valor} está *isenta*. Você não precisa pagar nada neste mês.` +
    `\n\nA cobrança volta ao normal em *${recMesExtenso(proximo)}*. Obrigado pela confiança!` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function openIsencaoWhatsappModal(clientId, mes) {
  const cli = clientById(clientId);
  if (!cli) return;
  if (!cli.telefone) { avisar(`${cli.nome} não tem WhatsApp cadastrado pra receber o aviso.`); return; }
  const alvo = mes || (isencaoMesAlvo(cli) || {}).mes || todayISO().slice(0, 7);
  openSendWhatsappModal(`Avisar mensalidade isenta — ${cli.nome}`, cli, buildIsencaoMessage(cli, alvo), () => {
    saveClients(getClients().map(x => x.id === cli.id ? { ...x, isencaoAvisada: { mes: alvo, em: todayISO() } } : x));
    atualizarTela();
  });
}

function openReciboWhatsappModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) return;
  const client = charge.clientId ? clientById(charge.clientId) : { nome: charge.avulsoNome, telefone: charge.avulsoTelefone };
  if (!client || !client.telefone) { avisar('Essa cobrança não tem um WhatsApp válido pra enviar o recibo.'); return; }
  openSendWhatsappModal(`Enviar recibo — ${client.nome}`, client, buildReciboMessage(charge, client), null,
    { pdf: () => montarReciboPDF(chargeId), pdfLabel: 'Arquivo PDF do recibo' });
}

// tipo: 'bloqueio' | 'liberacao'
function openAvisoSistemaWhatsappModal(clientId, tipo) {
  const cli = clientById(clientId);
  if (!cli) return;
  if (!cli.telefone) { avisar(`${cli.nome} não tem WhatsApp cadastrado pra receber o aviso.`); return; }
  const bloqueio = tipo === 'bloqueio';
  openSendWhatsappModal(`${bloqueio ? 'Avisar bloqueio' : 'Avisar liberação'} — ${cli.nome}`, cli,
    bloqueio ? buildBloqueioMessage(cli) : buildLiberacaoMessage(cli));
}

function openMeetingWhatsappModal(meetingId) {
  const meeting = getMeetings().find(m => m.id === meetingId);
  const client = meeting.clientId ? clientById(meeting.clientId) : null;
  if (!client) { avisar('Essa reunião não tem cliente vinculado.'); return; }
  openSendWhatsappModal(`Enviar lembrete — ${client.nome}`, client, buildMeetingMessage(meeting, client));
}

// opts.pdf (opcional): função que devolve { blob, filename } — usada na cobrança em PDF.
// O WhatsApp não aceita anexar arquivo por link (wa.me): no celular usamos o menu
// "Compartilhar" do sistema (leva PDF + texto); no computador baixamos o PDF e
// abrimos a conversa com a mensagem pronta, e você arrasta o PDF para ela.
function openSendWhatsappModal(title, client, defaultMsg, onSent, opts) {
  opts = opts || {};
  const temPdf = typeof opts.pdf === 'function';
  openModal(`
    <div class="modal-title">${escapeHtml(title)}</div>
    ${temPdf ? `<div class="field"><label class="field-label">${escapeHtml(opts.pdfLabel || 'Arquivo PDF da cobrança')}</label><div class="view-desc" id="waPdfStatus" style="margin:0;">Gerando o PDF…</div></div>` : ''}
    <div class="field">
      <label class="field-label">Mensagem (pode editar antes de enviar)</label>
      <textarea class="input" id="waMsg" style="min-height:170px;">${escapeHtml(defaultMsg)}</textarea>
    </div>
    <div class="field">
      <label class="field-label">Número do WhatsApp</label>
      <input class="input" id="waPhone" value="${escapeHtml(client.telefone)}">
    </div>
    ${temPdf ? `<p class="view-desc" style="margin:0 0 12px;">📱 No celular, use <b>Enviar PDF + mensagem</b> e escolha o contato no WhatsApp. 💻 No computador, <b>Abrir WhatsApp</b> baixa o PDF e abre a conversa com a mensagem pronta — é só arrastar o PDF para ela.</p>` : ''}
    <div class="modal-actions" style="flex-wrap:wrap;">
      <button type="button" class="btn btn-ghost" id="btnCancelWa">Não enviar agora</button>
      ${temPdf ? `<button type="button" class="btn btn-ghost" id="btnBaixarPdf" disabled>⬇️ Baixar PDF</button>
      <button type="button" class="btn btn-whatsapp hidden" id="btnShareWa" disabled>📎 Enviar PDF + mensagem</button>` : ''}
      <button type="button" class="btn btn-whatsapp" id="btnOpenWa">${temPdf ? 'Abrir WhatsApp' : 'Enviar no WhatsApp'}</button>
    </div>
  `);
  qs('#btnCancelWa').onclick = closeModal;

  let pdfFile = null, pdfErro = null;
  const pdfPronto = temPdf
    ? Promise.resolve().then(() => opts.pdf()).then(r => {
        pdfFile = new File([r.blob], r.filename, { type: 'application/pdf' });
        const st = qs('#waPdfStatus'); if (st) st.textContent = '✓ ' + r.filename;
        const b = qs('#btnBaixarPdf'); if (b) b.disabled = false;
        const sh = qs('#btnShareWa');
        if (sh && navigator.canShare && navigator.canShare({ files: [pdfFile] })) { sh.classList.remove('hidden'); sh.disabled = false; }
      }).catch(err => {
        console.error(err); pdfErro = err;
        const st = qs('#waPdfStatus'); if (st) st.textContent = '⚠️ Não consegui gerar o PDF: ' + (err && err.message ? err.message : err);
      })
    : Promise.resolve();

  const telefoneOk = () => {
    const phone = onlyDigits(qs('#waPhone').value);
    if (phone.length < 10) { avisar('Número de WhatsApp inválido.'); return null; }
    return phone;
  };

  if (temPdf) {
    qs('#btnBaixarPdf').onclick = () => { if (pdfFile) baixarArquivo(pdfFile, pdfFile.name); };
    qs('#btnShareWa').onclick = async () => {
      if (!pdfFile) return;
      try {
        await navigator.share({ files: [pdfFile], text: qs('#waMsg').value });
        closeModal();
        if (onSent) onSent();
      } catch (err) {
        if (err && err.name !== 'AbortError') avisar('Não consegui abrir o compartilhamento: ' + err.message);
      }
    };
  }

  qs('#btnOpenWa').onclick = async () => {
    const phone = telefoneOk(); if (!phone) return;
    if (temPdf) {
      await pdfPronto;
      if (pdfErro && !await confirmar('O PDF não foi gerado. Enviar só a mensagem mesmo assim?')) return;
    }
    // abre a conversa primeiro (sem ser bloqueado como pop-up) e só depois baixa o PDF
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(qs('#waMsg').value)}`, '_blank');
    if (temPdf && pdfFile) baixarArquivo(pdfFile, pdfFile.name);
    closeModal();
    if (onSent) onSent();
  };
}
