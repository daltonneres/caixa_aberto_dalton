/* Busca rápida (Ctrl+K): clientes, cobranças, tickets, contratos, telas e ações */

function buscaItens() {
  const itens = [];
  const add = (grupo, titulo, sub, abrir, extra) => itens.push({ grupo, titulo, sub: sub || '', abrir, alvo: semAcento([titulo, sub, extra].join(' ')) });

  add('Ações', 'Nova cobrança', '', () => openChargeModal(), 'lancar criar');
  add('Ações', 'Novo cliente', '', () => openClientModal(), 'cadastrar criar');
  add('Ações', 'Novo ticket', '', () => openTicketModal(), 'abrir criar solicitacao');
  add('Ações', 'Nova reunião', '', () => openMeetingModal(), 'agendar marcar criar');
  add('Ações', 'Nova saída', '', () => { navigate('saidas'); openSaidaModal(); }, 'gasto despesa criar');
  qsa('.nav-btn').forEach(b => add('Telas', b.dataset.titulo, '', () => navigate(b.dataset.view)));

  getClients().forEach(c => add('Clientes', c.nome || 'Sem nome', [c.telefone, c.cidade].filter(Boolean).join(' · '), () => abrirCliente(c.id), [c.email, c.documento, c.plano].join(' ')));
  getCharges().slice().sort((a, b) => String(b.vencimento).localeCompare(String(a.vencimento))).forEach(c => {
    const cli = c.clientId ? clientById(c.clientId) : null;
    const nome = cli ? cli.nome : (c.avulsoNome || 'Cliente removido');
    const st = c.isenta ? 'isenta' : chargeStatus(c);
    add('Cobranças', `${nome} — ${formatCurrency(c.valor)}`, `${c.descricao || ''} · vence ${formatDateBR(c.vencimento)} · ${st}`,
      () => { _cobFiltro = { ..._cobFiltro, busca: nome, status: st === 'atrasado' || st === 'pendente' ? st : 'pago', mes: '', carteira: 'todas' }; navigate('cobrancas'); });
  });
  getTickets().forEach(t => {
    const cli = clientById(t.clienteId);
    add('Tickets', `${t.numero} — ${t.titulo}`, `${cli ? cli.nome + ' · ' : ''}${TICKET_STATUS[t.status] || ''}`, () => { navigate('tickets'); openTicketModal(t.id); });
  });
  getContratos().forEach(c => add('Contratos', c.contratante_nome || 'Sem nome', `Contrato · ${formatDateBR(c.criadoEm)}`,
    () => navigate('contratos', { origem: contratoUsaOrvyn(c) ? 'orvyn' : 'pessoal' }), c.planoNome));
  return itens;
}

function abrirCliente(id) {
  navigate('clientes');
  renderClienteDetalhe(id);
}

function abrirBusca() {
  if (qs('#busca') || qs('#modalBackdrop') || qs('.confirma-backdrop') || qs('#app').classList.contains('hidden') || !_dadosCarregados) return;
  const itens = buscaItens();
  const antes = document.activeElement;
  const el = document.createElement('div');
  el.id = 'busca';
  el.className = 'modal-backdrop busca-backdrop';
  el.innerHTML = `
    <div class="busca" role="dialog" aria-modal="true" aria-label="Busca rápida">
      <input class="busca-campo" id="buscaCampo" type="text" role="combobox" aria-expanded="true" aria-controls="buscaLista" autocomplete="off" placeholder="Buscar cliente, cobrança, ticket ou tela">
      <div class="busca-lista" id="buscaLista" role="listbox"></div>
      <div class="busca-rodape"><span><kbd>↑</kbd> <kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span></div>
    </div>`;
  document.body.appendChild(el);
  const campo = qs('#buscaCampo'), lista = qs('#buscaLista');
  let achados = [], sel = 0;

  const fechar = () => { el.remove(); if (antes && document.contains(antes)) antes.focus(); };
  const abrir = i => { const it = achados[i]; if (!it) return; fechar(); it.abrir(); };
  function marcar() {
    qsa('.busca-item', lista).forEach((b, i) => {
      b.setAttribute('aria-selected', String(i === sel));
      if (i === sel) { b.scrollIntoView({ block: 'nearest' }); campo.setAttribute('aria-activedescendant', b.id); }
    });
  }
  function pintar() {
    const termos = semAcento(campo.value.trim()).split(/\s+/).filter(Boolean);
    const porGrupo = {};
    achados = itens.filter(i => {
      if (!termos.length) return i.grupo === 'Ações' || i.grupo === 'Telas';
      if (!termos.every(t => i.alvo.includes(t))) return false;
      porGrupo[i.grupo] = (porGrupo[i.grupo] || 0) + 1;
      return porGrupo[i.grupo] <= 6;
    });
    // com busca, os dados vêm antes de ações e telas
    if (termos.length) {
      const ordem = ['Clientes', 'Cobranças', 'Tickets', 'Contratos', 'Telas', 'Ações'];
      achados.sort((a, b) => ordem.indexOf(a.grupo) - ordem.indexOf(b.grupo));
    }
    sel = 0;
    let grupo = '';
    lista.innerHTML = achados.length ? achados.map((i, n) => {
      const cab = i.grupo !== grupo ? `<div class="busca-grupo" role="presentation">${i.grupo}</div>` : '';
      grupo = i.grupo;
      return `${cab}<button type="button" class="busca-item" id="busca-${n}" role="option" tabindex="-1" data-n="${n}"><span>${escapeHtml(i.titulo)}</span>${i.sub ? `<small>${escapeHtml(i.sub)}</small>` : ''}</button>`;
    }).join('') : '<div class="busca-vazio">Nada encontrado. Tente parte do nome, do telefone ou do número do ticket.</div>';
    qsa('.busca-item', lista).forEach(b => b.onclick = () => abrir(Number(b.dataset.n)));
    marcar();
  }
  campo.oninput = pintar;
  el.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (achados.length) sel = (sel + (e.key === 'ArrowDown' ? 1 : achados.length - 1)) % achados.length;
      marcar();
    } else if (e.key === 'Enter') { e.preventDefault(); abrir(sel); }
    else if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  el.addEventListener('mousedown', e => { if (e.target === el) { e.preventDefault(); fechar(); } });
  pintar();
  campo.focus();
}
