/* Tela: Propostas por link (os dados vão dentro do próprio link, depois do "#") */
function codificarProposta(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let _propostasTab = 'link'; // link | orcamentos

function cabecalhoPropostas() {
  return `<div class="view-header"><div><div class="view-title">Propostas</div>
      <div class="view-desc">Propostas por link e orçamentos num lugar só</div></div></div>
    <div class="tabs" role="tablist">${[['link', 'Proposta por link'], ['orcamentos', `Orçamentos <span class="tab-count">${getOrcamentos().length}</span>`]].map(([k, r]) => `<button class="tab-btn ${_propostasTab === k ? 'active' : ''}" data-ptab="${k}" role="tab">${r}</button>`).join('')}</div>`;
}
function ligarAbasPropostas() {
  qsa('[data-ptab]').forEach(b => b.onclick = () => { _propostasTab = b.dataset.ptab; renderPropostas(); });
}

function renderPropostas() {
  if (_propostasTab === 'orcamentos') {
    qs('#main').innerHTML = cabecalhoPropostas() + '<div id="tabContent"></div>';
    ligarAbasPropostas();
    renderTabOrcamentos();
    return;
  }
  const servicos = getServicos();
  const campo = (id, rotulo, extra = '') => `<div class="field"><label class="field-label" for="${id}">${rotulo}</label><input class="input" id="${id}" ${extra}></div>`;
  const bloco = (titulo, conteudo) => `<section class="prop-bloco"><h3>${titulo}</h3>${conteudo}</section>`;
  const grade = html => `<div class="ficha-campos">${html}</div>`;
  qs('#main').innerHTML = `
    ${cabecalhoPropostas()}
    <form id="propForm" class="prop-layout">
      <div>
        ${bloco('Cliente', grade(campo('pCliente', 'Nome do cliente', 'required maxlength="60"') + campo('pTel', 'WhatsApp do cliente', 'type="tel"') + campo('pNegocio', 'Nome do negócio', 'required maxlength="60"')))}
        ${bloco('Demonstração', grade(`<div class="field"><label class="field-label" for="pTipo">Modelo</label><select class="input" id="pTipo"><option value="agenda">Agendamentos (salão, clínica)</option><option value="loja">Loja / catálogo</option><option value="gestao">Gestão financeira</option></select></div>` + campo('pCor', 'Cor da marca do cliente', 'type="color" value="#0559f5"')))}
        ${bloco('O que está incluso', `${servicos.length ? `<p class="field-label">Puxar do catálogo (soma os valores)</p><div class="prop-chips">${servicos.map((s, i) => `<label class="prop-chip"><input type="checkbox" data-serv="${i}"> ${escapeHtml(s.nome)}</label>`).join('')}</div>` : ''}
          <div class="field"><label class="field-label" for="pItens">Um item por linha</label><textarea class="input" id="pItens" rows="5" required></textarea></div>`)}
        ${bloco('Valores e prazos', grade(campo('pUnico', 'Valor de criação (R$)', 'type="number" min="0" step="0.01" required') + campo('pMensal', 'Mensalidade (R$)', 'type="number" min="0" step="0.01"') + campo('pPrazo', 'Prazo de entrega', 'placeholder="Ex: 20 dias"') + campo('pValidade', 'Válida até', 'type="date" required')))}
        ${bloco('Seu contato', grade(campo('pMeu', 'WhatsApp que recebe o "Quero o meu"', 'type="tel" required')))}
      </div>
      <aside class="prop-resumo">
        <div class="prop-previa"><div class="prop-previa-topo" id="rvTopo"></div><div class="prop-previa-corpo"><span id="rvCliente"></span><strong id="rvUnico"></strong><span id="rvMensal"></span><span id="rvItens"></span></div></div>
        <button type="button" class="btn btn-whatsapp" id="pZap">Enviar pelo WhatsApp</button>
        <button type="button" class="btn btn-ghost" id="pCopiar">Copiar link</button>
        <button type="submit" class="btn btn-ghost">Abrir proposta completa</button>
      </aside>
    </form>`;

  const resumir = () => {
    const v = id => qs(id).value.trim(), cor = v('#pCor');
    const [r, g, b] = [1, 3, 5].map(i => parseInt(cor.slice(i, i + 2), 16));
    const topo = qs('#rvTopo');
    topo.style.background = cor;
    topo.style.color = (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#171A21' : '#fff';
    topo.textContent = v('#pNegocio') || 'Nome do negócio';
    qs('#rvCliente').textContent = v('#pCliente') ? `Para ${v('#pCliente')}` : 'Preencha os dados ao lado';
    qs('#rvUnico').textContent = formatCurrency(Number(v('#pUnico')) || 0);
    qs('#rvMensal').textContent = Number(v('#pMensal')) ? `+ ${formatCurrency(Number(v('#pMensal')))} por mês` : 'Sem mensalidade';
    const n = v('#pItens').split('\n').filter(l => l.trim()).length;
    qs('#rvItens').textContent = `${n} ${n === 1 ? 'item incluso' : 'itens inclusos'}`;
  };
  qs('#propForm').addEventListener('input', resumir);
  qs('#propForm').addEventListener('change', resumir);

  ligarAbasPropostas();
  qsa('[data-serv]').forEach(c => c.onchange = () => {
    const sel = qsa('[data-serv]').filter(x => x.checked).map(x => servicos[x.dataset.serv]);
    const soma = k => sel.reduce((t, s) => t + (Number(s[k]) || 0), 0);
    qs('#pItens').value = sel.map(s => s.nome).join('\n');
    qs('#pUnico').value = soma('precoUnico') || '';
    qs('#pMensal').value = soma('precoMensal') || '';
  });

  resumir();
  const gerar = () => {
    if (!qs('#propForm').reportValidity()) return null;
    const v = id => qs(id).value.trim();
    let meu = onlyDigits(v('#pMeu'));
    if (meu.length === 10 || meu.length === 11) meu = '55' + meu;
    try { localStorage.setItem('meuZap', v('#pMeu')); } catch (e) {}
    const dados = { s: ler('linkAssinatura'), r: 1, w: meu, c: v('#pCliente'), n: v('#pNegocio'), t: v('#pTipo'), cor: v('#pCor'), val: v('#pValidade'), u: Number(v('#pUnico')), m: Number(v('#pMensal')), p: v('#pPrazo'), i: v('#pItens').split('\n').map(s => s.trim()).filter(Boolean) };
    return new URL('proposta.html#' + codificarProposta(dados), location.href).href;
  };
  const mensagem = link => `Olá, ${qs('#pCliente').value.trim().split(' ')[0]}! Preparei a proposta do ${qs('#pNegocio').value.trim()}, com uma demonstração para você testar:\n\n${link}`;
  qs('#propForm').onsubmit = e => { e.preventDefault(); const l = gerar(); if (l) window.open(l, '_blank'); };
  qs('#pCopiar').onclick = () => { const l = gerar(); if (l) navigator.clipboard.writeText(l).then(() => avisar('Link copiado.')); };
  qs('#pZap').onclick = () => {
    const l = gerar(); if (!l) return;
    let tel = onlyDigits(qs('#pTel').value);
    if (tel.length === 10 || tel.length === 11) tel = '55' + tel;
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensagem(l))}`, '_blank', 'noopener');
  };
}
