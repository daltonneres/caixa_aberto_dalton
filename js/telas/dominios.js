/* Tela: Domínios. Cada cliente guarda { nome, vence, autorizado }; aviso a partir de 30 dias antes. */
const AVISO_DOMINIO = 30;
const dominiosAVencer = () => getClients().filter(c => c.dominio && daysUntil(c.dominio.vence) <= AVISO_DOMINIO);
const gravarDominio = (id, dominio) => { salvarCiclo(id, { dominio }); renderDominios(); };
function renderDominios() {
  const lista = getClients().filter(c => c.dominio).sort((a, b) => a.dominio.vence.localeCompare(b.dominio.vence));
  const cartao = c => {
    const d = c.dominio, dias = daysUntil(d.vence), perto = dias <= AVISO_DOMINIO;
    return `<article class="rj-card" data-id="${c.id}"><header><h3>${escapeHtml(d.nome)}</h3>
      <span class="rj-selo${perto ? '' : ' ok'}">${dias < 0 ? 'Vencido' : perto ? `Vence em ${dias} dia(s)` : 'Em dia'}</span></header>
      <div class="ledger-sub">${escapeHtml(c.nome)} · vence ${formatDateBR(d.vence)}${d.autorizado ? ' · renovação autorizada' : ''}</div>
      <div class="rj-acoes">${perto ? '<button class="btn btn-primary btn-sm" data-a="avisar">Avisar cliente</button><button class="btn btn-ghost btn-sm" data-a="autorizou">Cliente autorizou</button><button class="btn btn-ghost btn-sm" data-a="renovado">Renovei por 1 ano</button>' : ''}
      <button class="btn btn-ghost btn-sm" data-a="remover">Remover</button></div></article>`;
  };
  qs('#main').innerHTML = `<div class="view-header"><div><div class="view-title">Domínios</div><div class="view-desc">Avise o cliente ${AVISO_DOMINIO} dias antes do vencimento e peça autorização para renovar.</div></div></div>
    <form class="rj-config" id="domForm"><div class="rj-campos">
      <label>Cliente<select class="input" id="domCliente" required><option value="">Escolha</option>${getClients().map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}</select></label>
      <label>Domínio<input class="input" id="domNome" required placeholder="cliente.com.br"></label>
      <label>Vence em<input class="input" type="date" id="domVence" required></label></div>
      <p><button class="btn btn-primary" type="submit">Salvar domínio</button></p></form><br>
    <div class="rj-grade">${lista.map(cartao).join('') || '<p class="ledger-sub">Nenhum domínio cadastrado.</p>'}</div>`;
  qs('#domForm').onsubmit = e => {
    e.preventDefault();
    const id = qs('#domCliente').value, atual = clientById(id).dominio;
    if (atual && !window.confirm(`Substituir o domínio ${atual.nome} deste cliente?`)) return;
    gravarDominio(id, { nome: qs('#domNome').value.trim().toLowerCase(), vence: qs('#domVence').value, autorizado: false });
  };
  document.querySelectorAll('[data-id]').forEach(el => el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    const c = clientById(el.dataset.id), d = c.dominio, a = b.dataset.a;
    if (a === 'avisar') {
      let fone = String(c.whatsapp || c.telefone || '').replace(/\D/g, '');
      if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
      const msg = `${nomeCurto(c)}, o domínio ${d.nome} ${daysUntil(d.vence) < 0 ? 'venceu' : 'vence'} em ${formatDateBR(d.vence)}. Você autoriza a renovação?`;
      return window.open(`https://wa.me/${fone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    }
    if (a === 'autorizou') return gravarDominio(c.id, { ...d, autorizado: true });
    if (a === 'renovado' && window.confirm(`Confirmar que ${d.nome} foi renovado por 1 ano?`)) gravarDominio(c.id, { ...d, vence: somarAnos(d.vence, 1), autorizado: false });
    if (a === 'remover' && window.confirm(`Remover ${d.nome} da lista?`)) gravarDominio(c.id, null);
  }));
}
