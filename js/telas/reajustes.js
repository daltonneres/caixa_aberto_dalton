/* Reajustes e termos numa tela só: aviso de 45 a 30 dias, aditivo, renovação e cancelamento. */
// IPCA acumulado em 12 meses, arredondado; o valor é atualizado na própria tela
let PERCENTUAL_REAJUSTE = 5;
try { const g = localStorage.getItem('percentualReajuste'); if (g !== null) PERCENTUAL_REAJUSTE = Number(g); } catch (e) {}
let _rjAba = 'todos', _rjConfig = false;
// a imagem vira PNG reduzido e fica só neste navegador
function salvarAssinatura(arquivo) {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 600 / img.width), cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    try { localStorage.setItem('minhaAssinatura', cv.toDataURL('image/png')); renderReajustes(); }
    catch (e) { avisar('Não consegui salvar a assinatura. Tente uma imagem menor.'); }
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => avisar('Escolha uma imagem PNG ou JPG.');
  img.src = URL.createObjectURL(arquivo);
}
function renderReajustes() {
  const todos = getClients().filter(c => ativoRecorrente(c) || historicoDe(c).some(h => h.tipo === 'cancelamento'))
    .map(c => ({ c, r: ativoRecorrente(c) && !reajusteAgendado(c) ? proximaRenovacao(c) : null }))
    .sort((a, b) => (a.r ? a.r.dias : 1e9) - (b.r ? b.r.dias : 1e9));
  const abas = {
    todos: ['Todos', todos],
    agora: ['Avisar agora', todos.filter(x => x.r && x.r.dias <= 45 && x.r.dias >= 30)],
    atrasado: ['Atrasados', todos.filter(x => x.r && x.r.dias < 30)],
    assinar: ['Falta assinar', todos.filter(x => x.r && x.r.dias <= 45 && !temTermosNovos(x.c))]
  };
  const novo = c => Math.round(Number(c.valorPlano) * (100 + PERCENTUAL_REAJUSTE)) / 100;
  const botao = (acao, texto, tipo = 'ghost') => `<button class="btn btn-${tipo} btn-sm" data-acao="${acao}">${texto}</button>`;
  const cartao = ({ c, r }) => {
    const ok = temTermosNovos(c), ativo = ativoRecorrente(c);
    const naJanela = !!r && r.dias <= 45; // o termo só aparece a partir de 45 dias da renovação
    const docs = historicoDe(c).filter(h => h.tipo === 'renovacao' || h.tipo === 'cancelamento')
      .map(h => `<button class="btn btn-ghost btn-sm" data-termo="${h.id}">Termo de ${h.tipo === 'renovacao' ? 'renovação' : 'cancelamento'}</button>`).join('');
    const acoes = !ativo ? docs : (ok
      ? (naJanela ? botao('avisar', 'Avisar reajuste', 'primary') : '') + botao('renovar', 'Registrar reajuste')
      : !naJanela ? '' : botao('enviar', 'Enviar termo', 'primary') + botao('aditivo', 'Baixar PDF') + `<label class="btn btn-ghost btn-sm">Anexar assinado<input type="file" accept="application/pdf,image/*" data-anexo hidden></label>`)
      + (c.aditivoAssinado ? botao('ver', 'Ver assinado') : '') + docs;
    return `<article class="rj-card" data-cliente="${c.id}"><header><h3>${escapeHtml(c.nome)}</h3>
      ${!ativo || ok || naJanela ? `<span class="rj-selo${ok ? ' ok' : ''}">${!ativo ? 'Inativo' : ok ? 'Termos aceitos' : 'Falta assinar'}</span>` : ''}</header>
      ${ativo ? `<dl><div><dt>Hoje</dt><dd>${formatCurrency(c.valorPlano)}</dd></div><div><dt>Com ${PERCENTUAL_REAJUSTE}%</dt><dd>${formatCurrency(novo(c))}</dd></div><div><dt>Renova</dt><dd>${r ? formatDateBR(r.data) : reajusteAgendado(c) ? 'registrado' : 'sem data'}</dd></div></dl>` : ''}
      <div class="rj-acoes">${acoes}</div>${ativo ? `<details class="rj-mais"><summary>Mais opções</summary>${botao('cancelar', 'Cancelar contrato')}</details>` : ''}</article>`;
  };
  const ass = ler('minhaAssinatura');
  qs('#main').innerHTML = `<div class="view-header"><div><div class="view-title">Reajustes e termos</div>
      <div class="view-desc">Avise o reajuste de ${PERCENTUAL_REAJUSTE}% de 45 a 30 dias antes e colete a assinatura dos termos.</div></div></div>
    <details class="rj-config"${_rjConfig || !ass || !_diasExclusao ? ' open' : ''}><summary>Assinatura e envio</summary><div class="rj-campos">
      <label>Minha assinatura${ass ? `<img src="${escapeHtml(ass)}" alt="Assinatura salva">` : ''}<span class="btn btn-ghost btn-sm">${ass ? 'Trocar imagem' : 'Escolher imagem'}</span><input type="file" accept="image/png,image/jpeg" id="minhaAss" hidden></label>
      <label>Link para o cliente assinar (opcional)<input class="input" type="url" id="rjLink" placeholder="https://" value="${escapeHtml(ler('linkAssinatura'))}"></label>
      <label>IPCA dos últimos 12 meses (%)<input class="input" type="number" min="0" step="0.01" id="rjIpca" value="${PERCENTUAL_REAJUSTE}"></label>
      <label>Dias para excluir os dados<input class="input" type="number" min="1" id="rjDias" value="${escapeHtml(_diasExclusao)}"></label></div></details>
    <nav class="rj-abas">${Object.entries(abas).map(([k, a]) => `<button class="${k === _rjAba ? 'ativa' : ''}" data-aba="${k}" aria-pressed="${k === _rjAba}">${a[0]} <b>${a[1].length}</b></button>`).join('')}</nav>
    <div class="rj-grade">${abas[_rjAba][1].map(cartao).join('') || '<p class="ledger-sub">Nenhum cliente nesta lista.</p>'}</div>`;
  qs('.rj-config').ontoggle = e => { _rjConfig = e.target.open; };
  qs('#minhaAss').onchange = e => { if (e.target.files[0]) salvarAssinatura(e.target.files[0]); };
  qs('#rjIpca').onchange = e => {
    if (e.target.value === '') return renderReajustes();
    PERCENTUAL_REAJUSTE = Math.max(0, Math.round(Number(e.target.value)));
    try { localStorage.setItem('percentualReajuste', PERCENTUAL_REAJUSTE); } catch (err) {}
    renderReajustes();
  };
  qs('#rjDias').oninput = e => guardarDias(e.target.value);
  qs('#rjLink').oninput = e => { try { localStorage.setItem('linkAssinatura', e.target.value.trim()); } catch (err) {} };
  document.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { _rjAba = b.dataset.aba; renderReajustes(); });
  document.querySelectorAll('[data-cliente]').forEach(el => {
    const id = el.dataset.cliente;
    const anexo = el.querySelector('[data-anexo]');
    if (anexo) anexo.onchange = async () => {
      if (!anexo.files[0]) return;
      try { await arquivoAssinado(id, anexo.files[0]); salvarCiclo(id, { aditivoAssinado: todayISO() }); renderReajustes(); }
      catch (e) { avisar('Não consegui guardar o documento. O cliente continua como não assinado.'); }
    };
    el.querySelectorAll('button').forEach(b => b.onclick = async () => {
      const acao = b.dataset.acao;
      if (b.dataset.termo) return baixarTermo(id, b.dataset.termo);
      if (acao === 'enviar') return enviarAditivo(id);
      if (acao === 'aditivo') return baixarAditivo(id);
      if (acao === 'cancelar') {
        if (window.confirm(`Abrir o cancelamento do contrato de ${clientById(id).nome}? Nada é cancelado ou cobrado antes de você registrar.`)) openCancelamentoModal(id);
        return;
      }
      if (acao === 'ver') {
        const doc = await arquivoAssinado(id).catch(() => null);
        return doc ? baixarArquivo(doc, doc.name) : avisar('O documento não está salvo neste navegador.');
      }
      const c = clientById(id), r = proximaRenovacao(c);
      if (acao === 'renovar') {
        openRenovacaoModal(id);
        const p = qs('#cicloPct'); if (!p) return;
        p.value = PERCENTUAL_REAJUSTE; p.dispatchEvent(new Event('input'));
        qs('#cicloIndice').value = `Reajuste anual de ${PERCENTUAL_REAJUSTE}%`;
        return;
      }
      if (!r) return avisar('Não há reajuste a avisar para este cliente.');
      const minimo = somarDias(todayISO(), 30), inicio = r.data > minimo ? r.data : minimo;
      const msg = `${nomeCurto(c)}, seu contrato completa mais um ano em ${formatDateBR(r.data)}. A mensalidade passa de ${formatCurrency(c.valorPlano)} para ${formatCurrency(novo(c))} (${PERCENTUAL_REAJUSTE}%) nas cobranças a partir de ${formatDateBR(inicio)}.`;
      let fone = String(c.whatsapp || c.telefone || '').replace(/\D/g, '');
      if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
      window.open(`https://wa.me/${fone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  });
}
