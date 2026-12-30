/* Fichas enviadas pelo formulário público (cadastro.html) */
async function renderFichas() {
  const alvo = qs('#main');
  const link = new URL('cadastro.html?u=' + encodeURIComponent(_syncTargetUid), location.href).href;
  const msg = `Olá! Para darmos continuidade à nossa parceria e iniciarmos o projeto, preciso de algumas informações para o contrato.\n\nPreencha neste formulário:\n${link}\n\nCom esses dados, preparo o contrato para sua revisão e assinatura. Obrigado! 🤝`;
  const colecao = db.collection('users').doc(_syncTargetUid).collection('fichas');
  let fichas = [], erro = false;
  try { fichas = (await colecao.get()).docs.map(d => ({ ...d.data(), id: d.id })); } catch (e) { console.error(e); erro = true; }
  if (currentView !== 'fichas') return;
  alvo.innerHTML = `<h2>Fichas recebidas</h2>
    <p><a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Enviar formulário pelo WhatsApp</a> <button type="button" class="btn btn-ghost" id="fichaCopiar">Copiar mensagem</button></p>
    ${erro ? '<p>Não foi possível ler as fichas. Confira se as novas regras foram publicadas no Firebase.</p>' : fichas.length ? '' : '<p>Nenhuma ficha recebida.</p>'}
    ${fichas.map(f => `<div style="border:1px solid #8885;border-radius:10px;padding:14px;margin:10px 0"><strong>${escapeHtml(f.razao || f.nome || '')}</strong><p>${escapeHtml([f.nome, f.tel, f.email, f.cidade].filter(Boolean).join(' · '))}</p><button type="button" class="btn btn-primary" data-criar="${f.id}">Criar cliente</button> <button type="button" class="btn btn-ghost" data-apagar="${f.id}">Excluir ficha</button></div>`).join('')}`;
  qs('#fichaCopiar').onclick = () => navigator.clipboard.writeText(msg).then(() => avisar('Mensagem copiada.'));
  qsa('[data-apagar]').forEach(b => b.onclick = async () => { if (await confirmar('Excluir esta ficha?')) { await colecao.doc(b.dataset.apagar).delete(); renderFichas(); } });
  qsa('[data-criar]').forEach(b => b.onclick = () => criarDaFicha(fichas.find(f => f.id === b.dataset.criar)));
}

function criarDaFicha(f) {
  openClientModal(null, () => navigate('clientes'));
  const pj = !!(f.cnpj || f.razao);
  const poe = (id, v) => { const el = qs(id); if (el && v) { el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input')); } };
  const fone = v => { const d = onlyDigits(v || ''); return d.length > 11 && d.startsWith('55') ? d.slice(2) : d; };
  poe('#cTipo', pj ? 'pj' : 'pf');
  poe('#cNome', (pj && f.razao) || f.nome);
  poe('#cDocumento', onlyDigits((pj ? f.cnpj : f.cpf) || ''));
  poe('#cTelefone', fone(f.tel));
  poe('#cEmail', f.email);
  poe('#cEndereco', f.endereco);
  poe('#cCidade', f.cidade);
  poe('#cNascimento', f.nascimento);
  poe('#cEmergenciaNome', f.emergNome);
  poe('#cEmergenciaTelefone', fone(f.emergTel));
  poe('#cEmergenciaParentesco', f.emergParentesco);
  if (pj) poe('#cObs', `Representante: ${f.nome}, CPF ${f.cpf || '-'}, ${f.cargo || 'cargo não informado'}`);
}
