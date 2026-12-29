/* Pix copia e cola, PDF da cobrança e recibo */

// ---------- PIX: chave, banco e titular (o QR Code é gerado no PDF da cobrança) ----------
const PIX_BANCO_PADRAO = 'Banco Inter';
const PIX_TITULAR_PADRAO = 'Dalton José Neres';
function pixConfigParaCliente() {
  const s = getSettings();
  return {
    chaveExibida: s.pix || '',
    chave: s.pix || '',
    banco: s.pixBanco || PIX_BANCO_PADRAO,
    titular: s.pixTitular || PIX_TITULAR_PADRAO
  };
}
function chargeAceitaPix(charge) {
  const f = charge.formasPagamento;
  return !f || f.includes('pix');
}

// ======================================================================
// NETBUG + PDF DE COBRANÇA + RECIBO NOVO (QR Code Pix, logo, rodapé Netbug)
// ======================================================================
const NETBUG_ASSINATURA = 'Netbug, agente virtual de IA de Dalton Neres | Developer';

// ---------- PIX "copia e cola" (BR Code / EMV) ----------
function pixSemAcento(s, max) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max);
}
// Telefone precisa do +55; e-mail, CPF/CNPJ e chave aleatória vão como estão.
function pixNormalizarChave(chave) {
  const c = String(chave || '').trim();
  if (!c) return '';
  if (c.includes('@')) return c.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return c.toLowerCase();
  const digitos = c.replace(/\D/g, '');
  if (c.startsWith('+')) return '+' + digitos;
  if (/[()]/.test(c)) return '+' + (digitos.startsWith('55') && digitos.length >= 12 ? digitos : '55' + digitos);
  return digitos || c;
}
function pixCampo(id, valor) { return id + String(valor.length).padStart(2, '0') + valor; }
function pixCrc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
function pixPayload({ chave, valor, nome, cidade }) {
  const conta = pixCampo('00', 'br.gov.bcb.pix') + pixCampo('01', chave);
  let p = pixCampo('00', '01') + pixCampo('26', conta) + pixCampo('52', '0000') + pixCampo('53', '986');
  if (valor > 0) p += pixCampo('54', Number(valor).toFixed(2));
  p += pixCampo('58', 'BR') + pixCampo('59', pixSemAcento(nome, 25) || 'RECEBEDOR')
    + pixCampo('60', pixSemAcento(cidade, 15) || 'BRASIL') + pixCampo('62', pixCampo('05', '***')) + '6304';
  return p + pixCrc16(p);
}

// ---------- valor por extenso (pra recibo) ----------
function valorPorExtenso(valor) {
  const unid = ['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','catorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
  const dez = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
  const cen = ['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
  const ate999 = (n) => {
    if (n === 100) return 'cem';
    const c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(cen[c]);
    if (r) p.push(r < 20 ? unid[r] : dez[Math.floor(r / 10)] + (r % 10 ? ' e ' + unid[r % 10] : ''));
    return p.join(' e ');
  };
  const inteiro = (n) => {
    if (n === 0) return 'zero';
    const mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), resto = n % 1000, partes = [];
    if (mi) partes.push(ate999(mi) + (mi === 1 ? ' milhão' : ' milhões'));
    if (mil) partes.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
    if (resto) partes.push(ate999(resto));
    if (partes.length === 1) return partes[0];
    const ultimaComE = resto ? (resto < 100 || resto % 100 === 0) : true;
    const ult = partes.pop();
    return partes.join(', ') + (ultimaComE ? ' e ' : ', ') + ult;
  };
  const total = Math.round((Number(valor) || 0) * 100);
  const reais = Math.floor(total / 100), cent = total % 100, out = [];
  if (reais) out.push(inteiro(reais) + (reais === 1 ? ' real' : (reais % 1e6 === 0 ? ' de reais' : ' reais')));
  if (cent) out.push(inteiro(cent) + (cent === 1 ? ' centavo' : ' centavos'));
  return out.length ? out.join(' e ') : 'zero reais';
}

// ---------- utilitários de desenho ----------
function pdfSeguro(s) { // Helvetica padrão não desenha emoji nem símbolos fora do WinAnsi
  return String(s == null ? '' : s).replace(/[^\x0A\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC]/g, '');
}
function pdfQuebrar(texto, font, size, largura) {
  const linhas = [];
  pdfSeguro(texto).split('\n').forEach(par => {
    let atual = '';
    par.split(/\s+/).filter(Boolean).forEach(palavra => {
      // palavra maior que a linha (ex.: código Pix): quebra por caractere
      while (font.widthOfTextAtSize(palavra, size) > largura) {
        let i = palavra.length;
        while (i > 1 && font.widthOfTextAtSize(palavra.slice(0, i), size) > largura) i--;
        if (atual) { linhas.push(atual); atual = ''; }
        linhas.push(palavra.slice(0, i));
        palavra = palavra.slice(i);
      }
      const teste = atual ? atual + ' ' + palavra : palavra;
      if (font.widthOfTextAtSize(teste, size) <= largura) atual = teste;
      else { linhas.push(atual); atual = palavra; }
    });
    linhas.push(atual);
  });
  return linhas;
}
function baixarArquivo(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function nomeArquivoSeguro(s) {
  return String(s || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'cliente';
}

// Base visual comum (cobrança e recibo): logo no topo, faixa azul, rodapé do Netbug.
// Marca do documento: clientes da carteira ORVYN saem com a identidade da agência.
function marcaPdfDoCliente(client) { return client && client.origem === 'orvyn' ? 'orvyn' : 'pessoal'; }
const ORVYN_SLOGAN = 'O mundo digital, já viu o suficiente!';

async function pdfCriarBase(tituloDoc, rotuloDireita, opcoes = {}) {
  const orvyn = opcoes.marca === 'orvyn';
  if (typeof PDFLib === 'undefined') throw new Error('A biblioteca pdf-lib não carregou. Confira sua internet.');
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle(tituloDoc);
  doc.setAuthor(orvyn ? 'ORVYN Studio' : 'Dalton Neres | Developer');
  const W = 595.28, H = 841.89, M = 48;
  const page = doc.addPage([W, H]);
  const f = {
    reg: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier)
  };
  // Paleta ORVYN: lavanda #A78BFA, tinta #1C1338, verde #B7FF44, claro #E8E5F0.
  // Texto em destaque usa um lavanda escuro (#6A51B1) porque o lavanda puro fica fraco sobre branco.
  const cor = orvyn ? {
    azul: rgb(106 / 255, 81 / 255, 177 / 255), tinta: rgb(28 / 255, 19 / 255, 56 / 255), suave: rgb(0.44, 0.40, 0.53),
    fundo: rgb(232 / 255, 229 / 255, 240 / 255), linha: rgb(0.85, 0.83, 0.91), alerta: rgb(0.99, 0.95, 0.85), alertaBorda: rgb(0.86, 0.63, 0.14),
    barra: rgb(167 / 255, 139 / 255, 250 / 255), lima: rgb(183 / 255, 255 / 255, 68 / 255)
  } : {
    azul: rgb(5 / 255, 89 / 255, 245 / 255), tinta: rgb(0.09, 0.10, 0.13), suave: rgb(0.38, 0.42, 0.48),
    fundo: rgb(0.955, 0.965, 0.98), linha: rgb(0.85, 0.87, 0.91), alerta: rgb(0.99, 0.95, 0.85), alertaBorda: rgb(0.86, 0.63, 0.14)
  };
  const logoArq = orvyn ? 'images/orvyn-logo-contract.png' : 'images/dalton-neres-colorida.png';
  const logoResp = await fetch(logoArq);
  if (!logoResp.ok) throw new Error(`Não consegui carregar a logo (${logoArq}).`);
  const logo = await doc.embedPng(await logoResp.arrayBuffer());
  const lw = orvyn ? 150 : 190, lh = lw * logo.height / logo.width;
  const topoY = H - M - lh;
  page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: orvyn ? cor.barra : cor.azul });
  if (orvyn) page.drawRectangle({ x: 0, y: H - 14, width: 96, height: 4, color: cor.lima });
  page.drawImage(logo, { x: M, y: topoY - 8, width: lw, height: lh });
  const rot = pdfSeguro(rotuloDireita);
  page.drawText(rot, { x: W - M - f.bold.widthOfTextAtSize(rot, 11), y: topoY + lh - 14, size: 11, font: f.bold, color: cor.azul });
  const em = pdfSeguro(emitidaEmLabel());
  page.drawText(em, { x: W - M - f.reg.widthOfTextAtSize(em, 8.5), y: topoY + lh - 28, size: 8.5, font: f.reg, color: cor.suave });
  page.drawLine({ start: { x: M, y: topoY - 20 }, end: { x: W - M, y: topoY - 20 }, thickness: 0.8, color: cor.linha });

  const rodapeTexto = orvyn ? 'Documento emitido pela ORVYN Studio.' : 'Documento gerado automaticamente pelo ' + NETBUG_ASSINATURA + '.';
  function rodape(textoExtra) {
    page.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.6, color: cor.linha });
    const t1 = pdfSeguro(rodapeTexto);
    page.drawText(t1, { x: M, y: 54, size: 8.5, font: f.reg, color: cor.suave });
    if (orvyn) {
      const sl = pdfSeguro(ORVYN_SLOGAN);
      page.drawText(sl, { x: W - M - f.bold.widthOfTextAtSize(sl, 8.5), y: 42, size: 8.5, font: f.bold, color: cor.azul });
    }
    if (textoExtra) page.drawText(pdfSeguro(textoExtra), { x: M, y: 42, size: 8.5, font: f.reg, color: cor.suave });
  }
  const texto = (t, x, y, size, font, color) => page.drawText(pdfSeguro(t), { x, y, size, font, color });
  return { doc, page, f, cor, W, H, M, yInicio: topoY - 20, rodape, texto, rgb, orvyn, rodapeTexto };
}

// ======================================================================
// PDF DA COBRANÇA — devolve { blob, filename }
// ======================================================================
async function gerarCobrancaPDF(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) throw new Error('Cobrança não encontrada.');
  const client = charge.clientId ? clientById(charge.clientId) : null;
  const nomeCliente = client ? client.nome : (charge.avulsoNome || 'Cliente');
  const settings = getSettings();
  const recorrente = clienteEhRecorrente(charge, client);
  const valor = Number(charge.valor) || 0;
  const { doc, page, f, cor, W, M, yInicio, rodape, texto } = await pdfCriarBase(`Cobrança — ${nomeCliente}`, 'COBRANÇA', { marca: marcaPdfDoCliente(client) });
  const largura = W - 2 * M;
  let y = yInicio - 34;

  texto(recorrente ? 'Mensalidade' : 'Cobrança', M, y, 24, f.bold, cor.tinta);
  y -= 20;
  const sub = recorrente
    ? `${client && client.plano ? client.plano + ' · ' : ''}Competência ${charge.competencia ? competenciaLabel(charge.competencia) : formatDateBR(charge.vencimento).slice(3)}`
    : charge.descricao;
  texto(sub, M, y, 11, f.reg, cor.suave);
  y -= 22;

  // Cartão com os dados principais
  const altCard = 118;
  page.drawRectangle({ x: M, y: y - altCard, width: largura, height: altCard, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.8 });
  const col2 = M + largura * 0.56;
  const campo = (rotulo, valorTxt, x, yy, size = 12) => {
    texto(rotulo, x, yy, 8, f.bold, cor.suave);
    const linhas = pdfQuebrar(valorTxt, f.reg, size, (x === M + 16 ? col2 - M - 28 : W - M - 16 - x));
    texto(linhas[0] || '', x, yy - 15, size, f.reg, cor.tinta);
    if (linhas[1]) texto(linhas[1], x, yy - 15 - size - 2, size, f.reg, cor.tinta);
  };
  campo('CLIENTE', nomeCliente, M + 16, y - 22);
  campo('VENCIMENTO', formatDateBR(charge.vencimento), col2, y - 22);
  campo('REFERENTE A', charge.descricao || (recorrente ? 'Mensalidade' : 'Cobrança'), M + 16, y - 70);
  texto('VALOR', col2, y - 70, 8, f.bold, cor.suave);
  texto(charge.isenta ? 'Isenta' : formatCurrency(valor), col2, y - 94, 22, f.bold, cor.azul);
  y -= altCard + 22;

  if (charge.isenta) {
    texto('Mensalidade isenta — não há nada a pagar neste mês.', M, y, 11, f.reg, cor.tinta);
    y -= 26;
  }

  // Cobrança dividida
  if (client && client.cobrancaDividida && client.divisao && valor > 0 && !charge.isenta) {
    const d = client.divisao;
    const p1 = Math.round(valor * (Number(d.pct1) || 50)) / 100;
    const p2 = Math.round((valor - p1) * 100) / 100;
    texto('COBRANÇA DIVIDIDA', M, y, 8, f.bold, cor.suave);
    texto(`${d.nome1}: ${formatCurrency(p1)}     ${d.nome2}: ${formatCurrency(p2)}`, M, y - 14, 10.5, f.reg, cor.tinta);
    y -= 38;
  }

  // Bloco Pix com QR Code
  const chavePix = pixNormalizarChave(settings.pix);
  if (!charge.isenta && valor > 0 && chargeAceitaPix(charge, client) && chavePix) {
    const cfg = pixConfigParaCliente(client);
    const payload = pixPayload({ chave: chavePix, valor, nome: cfg.titular, cidade: settings.pixCidade });
    if (typeof qrcode === 'undefined') throw new Error('A biblioteca de QR Code não carregou. Confira sua internet.');
    const qr = qrcode(0, 'M'); qr.addData(payload); qr.make();
    const n = qr.getModuleCount(), tam = 150, mod = tam / n, quiet = 8;
    const topoBloco = y;
    texto('PAGUE COM PIX', M, y, 11, f.bold, cor.azul);
    y -= 14;
    const qx = M, qy = y - tam - 2 * quiet;
    page.drawRectangle({ x: qx, y: qy, width: tam + 2 * quiet, height: tam + 2 * quiet, color: PDFLib.rgb(1, 1, 1), borderColor: cor.linha, borderWidth: 0.8 });
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) page.drawRectangle({ x: qx + quiet + c * mod, y: qy + quiet + (n - 1 - r) * mod, width: mod + 0.15, height: mod + 0.15, color: cor.tinta });
    }
    const tx = qx + tam + 2 * quiet + 22;
    let ty = y - 10;
    texto('Abra o app do seu banco, escolha Pix e', tx, ty, 10, f.reg, cor.suave); ty -= 13;
    texto('leia o QR Code (o valor já vem preenchido).', tx, ty, 10, f.reg, cor.suave); ty -= 26;
    const info = (rotulo, v) => {
      texto(rotulo, tx, ty, 8, f.bold, cor.suave); ty -= 14;
      pdfQuebrar(v, f.reg, 11, W - M - tx).slice(0, 2).forEach(l => { texto(l, tx, ty, 11, f.reg, cor.tinta); ty -= 14; });
      ty -= 8;
    };
    info(pixChaveRotulo(cfg.chaveExibida).toUpperCase(), cfg.chaveExibida);
    info('BANCO', cfg.banco);
    info('TITULAR', cfg.titular);
    y = qy - 18;
    texto('PIX COPIA E COLA', M, y, 8, f.bold, cor.suave);
    const linhasCod = pdfQuebrar(payload, f.mono, 7.5, largura - 20);
    const altCod = linhasCod.length * 9.5 + 14;
    page.drawRectangle({ x: M, y: y - 6 - altCod, width: largura, height: altCod, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.6 });
    linhasCod.forEach((l, i) => texto(l, M + 10, y - 17 - i * 9.5, 7.5, f.mono, cor.tinta));
    y -= altCod + 26;
  }

  // Outras formas (boleto / cartão), quando houver
  const outras = [];
  if (charge.boletoLink) outras.push('Boleto: ' + charge.boletoLink);
  if (charge.boletoCodigo) outras.push('Código de barras: ' + charge.boletoCodigo);
  if (charge.linkPagamentoCartao) outras.push('Pagar no cartão: ' + charge.linkPagamentoCartao);
  if (outras.length) {
    texto('OUTRAS FORMAS DE PAGAMENTO', M, y, 8, f.bold, cor.suave); y -= 14;
    outras.forEach(o => pdfQuebrar(o, f.reg, 9.5, largura).forEach(l => { texto(l, M, y, 9.5, f.reg, cor.tinta); y -= 12.5; }));
    y -= 14;
  }

  // Aviso de bloqueio
  const aviso = `Importante: realize o pagamento até o dia do vencimento (${formatDateBR(charge.vencimento)}). Caso o pagamento não seja identificado, o sistema é automaticamente bloqueado, sendo liberado somente após a identificação do pagamento.`;
  const linhasAviso = pdfQuebrar(aviso, f.reg, 10, largura - 28);
  const altAviso = linhasAviso.length * 13.5 + 20;
  page.drawRectangle({ x: M, y: y - altAviso, width: largura, height: altAviso, color: cor.alerta, borderColor: cor.alertaBorda, borderWidth: 0.9 });
  linhasAviso.forEach((l, i) => texto(l, M + 14, y - 20 - i * 13.5, 10, i === 0 ? f.bold : f.reg, cor.tinta));
  y -= altAviso + 12;
  texto('Se você já pagou, pode desconsiderar este documento.', M, y, 9, f.reg, cor.suave);

  rodape();
  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `cobranca-${nomeArquivoSeguro(nomeCliente)}-${charge.vencimento || todayISO()}.pdf`
  };
}

// ======================================================================
// RECIBO — novo layout (A4, logo, valor por extenso, assinatura, Netbug)
// ======================================================================
// Monta o PDF do recibo e devolve { blob, filename } (serve para baixar e para enviar no WhatsApp)
async function montarReciboPDF(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) throw new Error('Cobrança não encontrada.');
  const client = charge.clientId ? clientById(charge.clientId) : null;
  const nomeCliente = client ? client.nome : (charge.avulsoNome || 'Cliente avulso');
  const settings = getSettings();
  const { doc, page, f, cor, W, M, yInicio, rodape, texto, orvyn } = await pdfCriarBase(`Recibo — ${nomeCliente}`, 'RECIBO DE PAGAMENTO', { marca: marcaPdfDoCliente(client) });
  const largura = W - 2 * M;
  const valor = Number(charge.valor) || 0;
  const numero = String(charge.id || '').slice(-6).toUpperCase() || '000000';
  const dataPag = charge.dataPagamento || todayISO();
  let y = yInicio - 36;

  texto('Recibo', M, y, 26, f.bold, cor.tinta);
  texto(`Nº ${numero}`, M + 100, y + 2, 12, f.reg, cor.suave);
  y -= 34;

  // Valor em destaque
  page.drawRectangle({ x: M, y: y - 62, width: largura, height: 62, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.8 });
  texto('VALOR RECEBIDO', M + 16, y - 20, 8, f.bold, cor.suave);
  texto(formatCurrency(valor), M + 16, y - 48, 24, f.bold, cor.azul);
  y -= 62 + 28;

  // Texto corrido
  const extenso = valorPorExtenso(valor);
  const corpo = `Recebemos de ${nomeCliente} a importância de ${formatCurrency(valor)} (${extenso}), referente a ${charge.descricao || 'prestação de serviços'}.`;
  pdfQuebrar(corpo, f.reg, 12, largura).forEach(l => { texto(l, M, y, 12, f.reg, cor.tinta); y -= 18; });
  y -= 10;

  const par = (rotulo, v, x, yy) => { texto(rotulo, x, yy, 8, f.bold, cor.suave); texto(v, x, yy - 15, 11.5, f.reg, cor.tinta); };
  const col2 = M + largura * 0.5;
  par('DATA DO PAGAMENTO', formatDateBR(dataPag), M, y);
  par('FORMA DE PAGAMENTO', charge.formaPagamentoUsada ? formaPagamentoLabel(charge.formaPagamentoUsada) : 'Pix', col2, y);
  y -= 46;
  par('VENCIMENTO ORIGINAL', formatDateBR(charge.vencimento), M, y);
  if (charge.competencia) par('COMPETÊNCIA', competenciaLabel(charge.competencia), col2, y);
  y -= 46;
  texto('Pagamento identificado e confirmado. Obrigado pela confiança!', M, y, 10.5, f.reg, cor.suave);
  y -= 70;

  // Assinatura
  const titular = settings.pixTitular || PIX_TITULAR_PADRAO;
  page.drawLine({ start: { x: M, y }, end: { x: M + 240, y }, thickness: 0.7, color: cor.suave });
  texto(titular, M, y - 14, 11, f.bold, cor.tinta);
  texto(orvyn ? 'ORVYN Studio' : 'Dalton Neres | Developer', M, y - 28, 9.5, f.reg, cor.suave);

  rodape(`Recibo emitido em ${formatDateBR(todayISO())}.`);
  const bytes = await doc.save();
  return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: `recibo-${nomeArquivoSeguro(nomeCliente)}-${dataPag}.pdf` };
}

async function gerarReciboPDF(chargeId) {
  try {
    const r = await montarReciboPDF(chargeId);
    baixarArquivo(r.blob, r.filename);
  } catch (err) {
    console.error(err);
    avisar('Não consegui gerar o recibo agora.\n\nErro técnico: ' + (err && err.message ? err.message : err));
  }
}
