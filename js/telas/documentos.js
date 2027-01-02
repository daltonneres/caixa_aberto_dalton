/* Campos em branco do contrato e documentos complementares em PDF */

// Mostra o que ficaria em branco no contrato. Devolve false se a pessoa desistir.
async function completarCampos(registro, ext) {
  let modelo;
  try {
    const resp = await fetch(arquivoDoModelo(registro, 'html'));
    if (!resp.ok) return true;
    modelo = await resp.text();
  } catch (e) { return true; }
  if (registro._tipo !== 'pj' && !registro.contratante_representante) registro.contratante_representante = 'Não se aplica';
  const dados = { ...getContratadoInfo(registro), ...registro };
  const faltam = [...new Set([...modelo.matchAll(/\{([a-z_0-9]+)\}/g)].map(m => m[1]))].filter(k => !String(dados[k] ?? '').trim());
  if (!faltam.length) return true;
  const rotulo = k => (CONTRATO_CAMPOS_EXTRA.find(c => c.key === k)?.label || k.replace(/_/g, ' ').replace(/^./, l => l.toUpperCase()));
  return new Promise(resolve => {
    openModal(`<div class="modal-title">Completar o contrato</div>
      <p class="view-desc">Estes campos ficariam em branco. Preencha o que quiser; o restante fica marcado como pendente.</p>
      <form id="faltaForm">${faltam.map(k => `<div class="field"><label class="field-label" for="falta_${k}">${escapeHtml(rotulo(k))}</label><input class="input" id="falta_${k}"></div>`).join('')}
      <button type="submit" class="btn btn-primary">Gerar ${ext}</button> <button type="button" class="btn btn-ghost" id="faltaCancelar">Cancelar</button></form>`);
    qs('#faltaCancelar').onclick = () => { closeModal(); resolve(false); };
    qs('#faltaForm').onsubmit = e => {
      e.preventDefault();
      faltam.forEach(k => { const v = qs('#falta_' + k).value.trim(); if (v) registro[k] = v; });
      saveContratos(getContratos().map(c => c.id === registro.id ? registro : c));
      closeModal(); resolve(true);
    };
  });
}

// "## " no começo da linha vira título de seção
const DOCUMENTOS_EXTRAS = {
  cancelamento: { titulo: 'Política de Cancelamento', texto: d => `## Desistência depois do início
A entrada paga não é restituída. Se o projeto estiver parcialmente concluído, é devido também o valor proporcional ao trabalho realizado até a data da rescisão (item 14.2 do contrato).
## Multa por descumprimento
O descumprimento de cláusula do contrato sujeita a parte infratora a multa de 10% sobre o valor total do contrato (R$ ${d.valor}), além de perdas e danos comprovados (item 15.1). A multa não se aplica em caso fortuito, força maior ou atraso causado pela outra parte (item 15.2).
## Manutenção e hospedagem
Após o período gratuito, qualquer das partes pode cancelar com aviso prévio de 30 dias, por escrito. As mensalidades que vencem até o último dia continuam devidas (itens 14.5 e 14.7).
## Arquivos e acessos
São entregues em até 15 dias, na medida em que já tenham sido pagos (item 14.6).` },
  privacidade: { titulo: 'Política de Privacidade', texto: d => `## Quem trata os dados
${d.prestador} é o responsável pelos dados coletados para o contrato e o atendimento. Contato: ${d.email}.
## Dados coletados
Nome, CPF ou CNPJ, data de nascimento, endereço, telefone, e-mail, dados da empresa e, se informado, contato de emergência.
## Para que são usados
Elaborar e executar o contrato, emitir cobranças, prestar suporte e cumprir obrigações legais, conforme a Lei nº 13.709/2018 (LGPD).
## Compartilhamento
Os dados não são vendidos. Podem ser processados por fornecedores necessários ao serviço, como hospedagem, banco de dados em nuvem, consulta de CEP, meios de pagamento e mensagens.
## Guarda e proteção
Os dados ficam em ambiente com acesso restrito, pelo tempo necessário ao contrato e aos prazos legais.
## Direitos do titular
É possível pedir acesso, correção, portabilidade, informação sobre compartilhamento ou exclusão dos dados, nos limites da lei, pelo contato acima.` },
  uso: { titulo: 'Termos de Uso', texto: d => `## Objeto
Estes termos regulam o uso do sistema ou site entregue por ${d.prestador} a ${d.cliente}.
## Acesso
Senhas são pessoais. O cliente responde pelos acessos que conceder e pelo que for publicado ou registrado com eles.
## Uso permitido
É proibido usar o sistema para fins ilegais, tentar violar a segurança ou copiar e revender o código além do que o contrato autoriza.
## Conteúdo
O cliente é responsável pelos textos, imagens e dados que fornecer e declara ter direito de usá-los.
## Disponibilidade
Pode haver interrupções para manutenção ou por falha de terceiros, como hospedagem, internet e provedores de nuvem.
## Suporte e propriedade
Suporte, garantia e propriedade intelectual seguem o contrato. Em caso de conflito, vale o contrato.` }
};

function openDocumentos(registro) {
  if (!registro) return;
  const p = getContratadoInfo(registro);
  const d = { prestador: p.contratado_nome || '', email: p.contratado_email || '', cliente: registro.contratante_nome || '', valor: registro.valor_total || '________', cidade: registro.local_assinatura || p.contratado_cidade_uf || '' };
  openModal(`<div class="modal-title">Documentos complementares</div>
    <div class="field"><label class="field-label" for="docTipo">Documento</label><select class="input" id="docTipo">${Object.entries(DOCUMENTOS_EXTRAS).map(([k, v]) => `<option value="${k}">${v.titulo}</option>`).join('')}</select></div>
    <div class="field"><label class="field-label" for="docTexto">Texto (pode editar antes de gerar)</label><textarea class="input" id="docTexto" rows="14"></textarea></div>
    <button type="button" class="btn btn-primary" id="docGerar">Baixar PDF</button> <button type="button" class="btn btn-ghost" id="docFechar">Fechar</button>`);
  const carregar = () => { qs('#docTexto').value = DOCUMENTOS_EXTRAS[qs('#docTipo').value].texto(d); };
  carregar();
  qs('#docTipo').onchange = carregar;
  qs('#docFechar').onclick = closeModal;
  qs('#docGerar').onclick = async () => {
    const { titulo } = DOCUMENTOS_EXTRAS[qs('#docTipo').value];
    const blocos = [{ texto: `CONTRATANTE: ${d.cliente}. CONTRATADO: ${d.prestador}.` },
      ...qs('#docTexto').value.split('\n').filter(l => l.trim()).map(l => l.startsWith('## ') ? { secao: l.slice(3) } : { texto: l }),
      { local: `${d.cidade ? d.cidade + ', ' : ''}${dataPorExtenso(todayISO())}.`, assinaturas: [[d.cliente, 'CONTRATANTE'], [d.prestador, 'CONTRATADO']] }];
    try {
      const blob = await pdfDeBlocos(titulo, titulo.toUpperCase(), contratoUsaOrvyn(registro) ? 'orvyn' : 'pessoal', blocos);
      baixarArquivo(blob, `${nomeArquivoSeguro(titulo)}-${nomeArquivoSeguro(d.cliente)}.pdf`);
    } catch (e) { console.error(e); avisar('Não foi possível gerar o PDF. Confira a internet.'); }
  };
}

// Envio do link de assinatura (criado no iLovePDF) por e-mail ou WhatsApp
function openAssinatura(registro) {
  if (!registro) return;
  openModal(`<div class="modal-title">Enviar para assinatura</div>
    <p class="view-desc">1. Baixe o PDF do contrato. 2. Envie no iLovePDF e copie o link de assinatura. 3. Cole aqui.</p>
    <p><button type="button" class="btn btn-ghost" id="asPdf">Baixar PDF do contrato</button> <a class="btn btn-ghost" href="https://www.ilovepdf.com/sign-pdf" target="_blank" rel="noopener">Abrir o iLovePDF</a></p>
    <div class="field"><label class="field-label" for="asLink">Link de assinatura</label><input class="input" id="asLink" type="url" value="${escapeHtml(registro.link_assinatura || '')}" placeholder="https://..."></div>
    <div class="field"><label class="field-label" for="asEmail">E-mail do cliente</label><input class="input" id="asEmail" type="email" value="${escapeHtml(registro.contratante_email || '')}"></div>
    ${registro.assinatura_enviada_em ? `<p class="view-desc">Último envio: ${formatDateBR(registro.assinatura_enviada_em)}</p>` : ''}
    <button type="button" class="btn btn-primary" id="asMail">Enviar por e-mail</button> <button type="button" class="btn btn-whatsapp" id="asZap">Enviar por WhatsApp</button> <button type="button" class="btn btn-ghost" id="asCopiar">Copiar mensagem</button> <button type="button" class="btn btn-ghost" id="asFechar">Fechar</button>`);

  const preparar = () => {
    const link = qs('#asLink').value.trim();
    if (!/^https:\/\/\S+$/.test(link)) { avisar('Cole o link de assinatura, começando com https://'); return null; }
    const nome = (registro.contratante_nome || '').split(' ')[0];
    return { link, msg: `Olá, ${nome}! O seu contrato está pronto para assinatura.\n\nLeia e assine neste link:\n${link}\n\nQualquer dúvida, é só responder.` };
  };
  const salvar = link => {
    registro.link_assinatura = link;
    registro.assinatura_enviada_em = todayISO();
    saveContratos(getContratos().map(c => c.id === registro.id ? registro : c));
  };
  // o PDF pode abrir a janela de campos pendentes, que substitui esta
  qs('#asPdf').onclick = () => gerarContratoPDF(registro);
  qs('#asFechar').onclick = closeModal;
  qs('#asMail').onclick = () => {
    const m = preparar(), email = qs('#asEmail').value.trim();
    if (!m) return;
    if (!email || !qs('#asEmail').checkValidity()) { avisar('Informe um e-mail válido.'); return; }
    salvar(m.link);
    location.href = `mailto:${email}?subject=${encodeURIComponent('Contrato para assinatura')}&body=${encodeURIComponent(m.msg)}`;
  };
  qs('#asZap').onclick = () => {
    const m = preparar(); if (!m) return;
    let tel = onlyDigits(registro.contratante_telefone || '');
    if (tel.length === 10 || tel.length === 11) tel = '55' + tel;
    salvar(m.link);
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(m.msg)}`, '_blank', 'noopener');
  };
  qs('#asCopiar').onclick = () => { const m = preparar(); if (m) navigator.clipboard.writeText(m.msg).then(() => { salvar(m.link); avisar('Mensagem copiada.'); }); };
}
