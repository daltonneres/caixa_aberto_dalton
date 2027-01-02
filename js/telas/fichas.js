/* Fichas enviadas pelo formulário público (cadastro.html) */
const semPais = v => { const d = onlyDigits(v || ''); return d.length > 11 && d.startsWith('55') ? d.slice(2) : d; };

function linkFicha(nome, tel) {
  // link curto: primeiro nome e telefone compactados depois do "#"
  const partes = [(nome || '').split(' ')[0], semPais(tel)];
  if (_syncTargetUid !== LINK_PUBLICO.dono) partes.push(_syncTargetUid);
  const bytes = new TextEncoder().encode(partes.join('|'));
  const codigo = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return new URL('f/#' + codigo, LINK_PUBLICO.site || location.href).href;
}

function cartaoFicha(f) {
  const data = f.criado && f.criado.toDate ? f.criado.toDate().toLocaleDateString('pt-BR') : '';
  const status = !f.telEnviado ? '' : semPais(f.telEnviado) === semPais(f.tel)
    ? '<span class="ficha-selo ok">WhatsApp confirmado</span>'
    : '<span class="ficha-selo corrigido">WhatsApp corrigido pelo cliente</span>';
  const linhas = [['WhatsApp', f.tel], ['E-mail', f.email], ['Cidade', f.cidade], ['Recebida em', data], ['Termos aceitos (versão)', f.aceiteTermos]].filter(l => l[1]);
  return `<article class="ficha-card">
    <h3>${escapeHtml(f.razao || f.nome || 'Sem nome')}</h3>${status}
    <dl>${linhas.map(([r, v]) => `<div><dt>${r}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>
    <button type="button" class="btn btn-primary" data-criar="${f.id}">Criar cliente</button>
    <button type="button" class="btn btn-ghost" data-apagar="${f.id}">Excluir ficha</button>
  </article>`;
}

async function renderFichas() {
  const alvo = qs('#main');
  const colecao = db.collection('users').doc(_syncTargetUid).collection('fichas');
  let fichas = [], erro = false;
  try { fichas = (await colecao.get()).docs.map(d => ({ ...d.data(), id: d.id })); } catch (e) { console.error(e); erro = true; }
  if (currentView !== 'fichas') return;
  fichas.sort((a, b) => (b.criado?.seconds || 0) - (a.criado?.seconds || 0));
  alvo.innerHTML = `<h2>Fichas</h2>
    <section class="ficha-envio">
      <h3>Enviar formulário</h3>
      <div class="ficha-campos">
        <div class="field"><label class="field-label" for="fNome">Nome do cliente</label><input class="input" id="fNome"></div>
        <div class="field"><label class="field-label" for="fTel">WhatsApp com DDD</label><input class="input" id="fTel" type="tel" placeholder="45 99999-8888"></div>
      </div>
      <button type="button" class="btn btn-primary" id="fichaEnviar">Enviar pelo WhatsApp</button>
      <button type="button" class="btn btn-ghost" id="fichaCopiar">Copiar mensagem</button>
    </section>
    <h3>Recebidas (${fichas.length})</h3>
    ${erro ? '<p>Não foi possível ler as fichas. Confira se as novas regras foram publicadas no Firebase.</p>' : fichas.length ? '' : '<p>Nenhuma ficha recebida ainda.</p>'}
    <div class="ficha-lista">${fichas.map(cartaoFicha).join('')}</div>`;

  const montar = () => {
    const nome = qs('#fNome').value.trim();
    let tel = semPais(qs('#fTel').value);
    if (tel && tel.length !== 10 && tel.length !== 11) { avisar('Confira o WhatsApp: informe DDD e número.'); return null; }
    if (tel) tel = '55' + tel;
    const msg = `Olá${nome ? ', ' + nome.split(' ')[0] : ''}! Para o contrato, preencha seus dados neste link seguro:\n${linkFicha(nome, tel)}`;
    return { tel, msg };
  };
  qs('#fichaEnviar').onclick = () => { const m = montar(); if (m) window.open(`https://wa.me/${m.tel}?text=${encodeURIComponent(m.msg)}`, '_blank', 'noopener'); };
  qs('#fichaCopiar').onclick = () => { const m = montar(); if (m) navigator.clipboard.writeText(m.msg).then(() => avisar('Mensagem copiada.')); };
  qsa('[data-apagar]').forEach(b => b.onclick = async () => { if (await confirmar('Excluir esta ficha?')) { await colecao.doc(b.dataset.apagar).delete(); renderFichas(); } });
  qsa('[data-criar]').forEach(b => b.onclick = () => criarDaFicha(fichas.find(f => f.id === b.dataset.criar)));
}

function criarDaFicha(f) {
  openClientModal(null, () => navigate('clientes'));
  const pj = !!(f.cnpj || f.razao);
  const poe = (id, v) => { const el = qs(id); if (el && v) { el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input')); } };
  poe('#cTipo', pj ? 'pj' : 'pf');
  poe('#cNome', (pj && f.razao) || f.nome);
  poe('#cDocumento', onlyDigits((pj ? f.cnpj : f.cpf) || ''));
  poe('#cTelefone', semPais(f.tel));
  poe('#cEmail', f.email);
  poe('#cEndereco', f.endereco);
  poe('#cCidade', f.cidade);
  poe('#cNascimento', f.nascimento);
  poe('#cEmergenciaNome', f.emergNome);
  poe('#cEmergenciaTelefone', semPais(f.emergTel));
  poe('#cEmergenciaParentesco', f.emergParentesco);
  if (pj) poe('#cObs', `Representante: ${f.nome}, CPF ${f.cpf || '-'}, ${f.cargo || 'cargo não informado'}`);
}
