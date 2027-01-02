/* Termo de cancelamento e termo de renovação em PDF (os prazos vêm de ciclo-cliente.js) */

// Desenha blocos de texto de cima para baixo, abrindo página nova quando falta espaço.
async function pdfDeBlocos(titulo, rotulo, marca, blocos) {
  const base = await pdfCriarBase(titulo, rotulo, { marca });
  const { doc, f, cor, W, H, M } = base;
  const largura = W - 2 * M, PISO = 96;
  let page = base.page, y = base.yInicio - 36;
  const txt = (t, x, yy, size, font = f.reg, color = cor.tinta) => page.drawText(pdfSeguro(t), { x, y: yy, size, font, color });
  const garantir = alt => { if (y - alt < PISO) { page = doc.addPage([W, H]); y = H - 64; } };
  const paragrafo = (t, { size = 10.5, font = f.reg, color = cor.tinta, x = M, depois = 8 } = {}) => {
    pdfQuebrar(t, font, size, largura - (x - M)).forEach(l => { garantir(size + 4); txt(l, x, y, size, font, color); y -= size + 4; });
    y -= depois;
  };
  txt(titulo, M, y, 20, f.bold);
  y -= 30;
  for (const b of blocos) {
    if (b.secao) { garantir(60); y -= 6; txt(b.secao, M, y, 11.5, f.bold, cor.azul); y -= 18; }
    if (b.texto) paragrafo(b.texto);
    if (b.linhas) {
      b.linhas.forEach(([a, v]) => {
        garantir(20);
        txt(a, M, y, 10.5, f.reg, cor.suave);
        const s = pdfSeguro(v);
        txt(s, W - M - f.bold.widthOfTextAtSize(s, 10.5), y, 10.5, f.bold);
        if (assinatura && papel === 'CONTRATADO') page.drawImage(assinatura, { x, y: y + 2, ...assinatura.scaleToFit(larg, 45) });
        page.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 0.5, color: cor.linha });
        y -= 20;
      });
      y -= 4;
    }
    if (b.assinaturas) {
      garantir(110);
      paragrafo(b.local, { depois: 60 });
      let assinatura = null;
      try { const d = localStorage.getItem('minhaAssinatura'); if (d) assinatura = await doc.embedPng(d); }
      catch (e) { console.warn('Assinatura não incluída', e); }
      const larg = (largura - 32) / 2;
      b.assinaturas.forEach(([nome, papel], i) => {
        const x = M + i * (larg + 32);
        page.drawLine({ start: { x, y }, end: { x: x + larg, y }, thickness: 0.7, color: cor.suave });
        const linhas = pdfQuebrar(nome, f.bold, 10.5, larg).slice(0, 2);
        linhas.forEach((l, k) => txt(l, x, y - 14 - k * 13, 10.5, f.bold));
        txt(papel, x, y - 14 - linhas.length * 13, 9, f.reg, cor.suave);
      });
    }
  }
  base.rodape(`Emitido em ${formatDateBR(todayISO())}.`);
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

function qualificacaoDasPartes(c) {
  const p = getContratadoInfo({ _clientId: c.id });
  const doc = v => v ? `, inscrito(a) sob o CPF/CNPJ nº ${v}` : '';
  return {
    prestador: p.contratado_nome, cidade: p.contratado_cidade_uf || '',
    texto: `CONTRATANTE: ${c.nome}${doc(formatDocumento(c.documento))}${c.endereco ? `, com endereço em ${c.endereco}${c.cidade ? ', ' + c.cidade : ''}` : ''}.\n` +
      `CONTRATADO: ${p.contratado_nome}${doc(p.contratado_cpf)}.`
  };
}

async function montarTermoPDF(clientId, registroId) {
  const c = clientById(clientId);
  const h = historicoDe(c).find(x => x.id === registroId);
  if (!h) throw new Error('Registro não encontrado.');
  const partes = qualificacaoDasPartes(c);
  const contrato = contratoDoCliente(c.id);
  const refContrato = contrato ? `do contrato assinado em ${formatDateBR(contrato.data_assinatura)}` : 'do contrato de prestação de serviços firmado entre as partes';
  // número de cláusula só quando existe contrato registrado que siga o modelo
  const item = n => contrato && n ? ` (item ${n} do contrato)` : '';
  const assinatura = {
    local: `${partes.cidade ? partes.cidade + ', ' : ''}${dataPorExtenso(todayISO())}.`,
    assinaturas: [[c.nome, 'CONTRATANTE'], [partes.prestador, 'CONTRATADO']]
  };
  let titulo, rotulo, blocos;

  if (h.tipo === 'renovacao') {
    titulo = 'Termo de Renovação'; rotulo = 'RENOVAÇÃO DE CONTRATO';
    const muda = h.valorDepois !== h.valorAntes;
    const linhas = [['Período renovado', `${formatDateBR(h.data)} a ${formatDateBR(somarDias(somarAnos(h.data, 1), -1))}`], ['Mensalidade atual', formatCurrency(h.valorAntes)]];
    if (muda) linhas.push(['Reajuste', `${h.percentual.toLocaleString('pt-BR')}%`], ['Nova mensalidade', formatCurrency(h.valorDepois)], ['Vale para vencimentos a partir de', formatDateBR(h.vigencia)]);
    if (muda && h.indice) linhas.push(['Referência do reajuste', h.indice]);
    blocos = [
      { texto: partes.texto },
      { texto: `As partes renovam por 12 (doze) meses os serviços de manutenção, hospedagem e suporte ${refContrato}, nas condições abaixo.` },
      { linhas },
      ...(muda ? [{ texto: `A nova mensalidade é de ${formatCurrency(h.valorDepois)} (${valorPorExtenso(h.valorDepois)}). Cobranças com vencimento anterior a ${formatDateBR(h.vigencia)} permanecem no valor atual.` }] : [{ texto: 'A mensalidade permanece sem reajuste neste período.' }]),
      { texto: 'As demais condições do contrato continuam em vigor, sem alteração.' },
      assinatura
    ];
  } else {
    titulo = 'Termo de Cancelamento'; rotulo = 'CANCELAMENTO DE CONTRATO';
    const mod = MODALIDADES_CANCELAMENTO[h.modalidade] || MODALIDADES_CANCELAMENTO.aviso;
    const quem = h.iniciativa === 'prestador' ? 'CONTRATADO' : 'CONTRATANTE';
    const abertas = getCharges().filter(ch => ch.clientId === c.id && ch.status !== 'pago' && Number(ch.valor) > 0 && (ch.vencimento || '') <= h.fim);
    const devidas = [...abertas, ...(cancelamentoAberto(c) === h ? mensalidadesAteOFim(c, h.fim) : [])].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const entrega = somarDias(h.fim, PRAZO_ENTREGA_ARQUIVOS);
    const como = h.modalidade === 'acordo' ? 'por acordo entre as partes' : h.modalidade === 'descumprimento' ? `por iniciativa do ${quem}, por descumprimento contratual não resolvido no prazo${item(mod.item)}` : `por iniciativa do ${quem}, com aviso prévio${item(mod.item)}`;
    blocos = [
      { texto: partes.texto },
      { texto: `Este termo registra o cancelamento dos serviços de manutenção, hospedagem e suporte ${refContrato}, ${como}.` },
      { secao: 'Prazos', linhas: [
        ['Data do pedido', formatDateBR(h.pedidoEm)],
        ['Aviso prévio', h.avisoDias ? plTexto(h.avisoDias, 'dia', 'dias') : 'não se aplica'],
        ['Último dia de serviço', formatDateBR(h.fim)],
        ['Entrega de arquivos e acessos até', formatDateBR(entrega)],
        ...(h.motivo ? [['Motivo informado', h.motivo.length > 60 ? h.motivo.slice(0, 57) + '...' : h.motivo]] : [])
      ] },
      devidas.length
        ? { secao: 'Valores devidos até o último dia', linhas: [...devidas.map(d => [`${d.descricao.length > 52 ? d.descricao.slice(0, 49) + '...' : d.descricao} · vence ${formatDateBR(d.vencimento)}`, formatCurrency(d.valor)]), ['Total', formatCurrency(somaValores(devidas))]] }
        : { secao: 'Valores', texto: 'Não há valores em aberto até o último dia de serviço.' },
      { secao: 'Condições', texto: `1. Os serviços continuam normalmente até ${formatDateBR(h.fim)}. Depois dessa data não são geradas novas mensalidades, e a manutenção, o suporte e a hospedagem são encerrados.` },
      { texto: '2. O cancelamento não dispensa o pagamento dos valores listados acima.' },
      { texto: `3. O CONTRATADO entrega ao CONTRATANTE, até ${formatDateBR(entrega)}, os arquivos e credenciais do projeto já pagos${item('14.6')}.` },
      ...(contrato ? [{ texto: '4. Planos pagos antecipadamente seguem a regra de restituição do item 10.4.5 do contrato.' }] : []),
      ...(h.modalidade === 'acordo' ? [{ texto: `${contrato ? 5 : 4}. Cumpridas as condições acima, as partes dão quitação quanto aos serviços aqui cancelados.` }] : []),
      ...(h.taxa ? [{ texto: TAXA_TEXTO }] : []),
      assinatura
    ];
  }
  const blob = await pdfDeBlocos(titulo, rotulo, marcaPdfDoCliente(c), blocos);
  return { blob, filename: `${h.tipo === 'renovacao' ? 'termo-renovacao' : 'termo-cancelamento'}-${nomeArquivoSeguro(c.nome)}-${h.tipo === 'renovacao' ? h.data : h.pedidoEm}.pdf` };
}
