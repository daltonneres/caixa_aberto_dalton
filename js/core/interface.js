/* Modal, navegação entre telas e componentes comuns */

// ---------- MODAL genérico ----------
let _focoAntesDoModal = null;
let _modalAlterado = false;
function openModal(html) {
  const root = qs('#modalRoot');
  if (!root.firstChild) _focoAntesDoModal = document.activeElement;
  _modalAlterado = false;
  root.innerHTML = `<div class="modal-backdrop" id="modalBackdrop"><div class="modal" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;
  const fundo = qs('#modalBackdrop'), modal = qs('.modal', fundo), titulo = qs('.modal-title', modal);
  if (titulo) { titulo.id = 'modalTitulo'; modal.setAttribute('aria-labelledby', 'modalTitulo'); }
  modal.addEventListener('input', () => { _modalAlterado = true; });
  modal.addEventListener('change', () => { _modalAlterado = true; });
  // só fecha se o clique começou no fundo (selecionar texto e soltar fora não fecha)
  let comecouNoFundo = false;
  fundo.addEventListener('mousedown', e => { comecouNoFundo = e.target === fundo; });
  fundo.addEventListener('click', e => { if (e.target === fundo && comecouNoFundo) tentarFecharModal(); });
  document.body.classList.add('modal-aberto');
  // no celular não foca o campo, pra não abrir o teclado por cima do formulário
  const primeiro = matchMedia('(hover:hover)').matches && qs('form input:not([type=hidden]):not([type=checkbox]):not([readonly])', modal);
  (primeiro || modal).focus();
}
function closeModal() {
  qs('#modalRoot').innerHTML = '';
  document.body.classList.remove('modal-aberto');
  if (_focoAntesDoModal && document.contains(_focoAntesDoModal)) _focoAntesDoModal.focus();
  _focoAntesDoModal = null;
}
// Esc ou clique fora: se algo já foi digitado, pergunta antes de descartar
async function tentarFecharModal() {
  const atual = qs('#modalBackdrop');
  if (_modalAlterado && !(await confirmar('Descartar o que você preencheu?', { ok: 'Descartar', perigo: true }))) return;
  if (qs('#modalBackdrop') === atual) closeModal();
}

// ---------- AVISOS (no lugar do alert do navegador) ----------
function avisar(msg, { tipo, acao, aoClicar } = {}) {
  let caixa = qs('#avisos');
  if (!caixa) {
    caixa = document.createElement('div');
    caixa.id = 'avisos';
    caixa.setAttribute('role', 'status');
    caixa.setAttribute('aria-live', 'polite');
    document.body.appendChild(caixa);
  }
  msg = String(msg);
  const sucesso = /^(salvo|modelo|dados da|vinculado|backup importado|✅|🎁)|exclu[ií]d|registrad/i.test(msg);
  const el = document.createElement('div');
  el.className = 'aviso aviso-' + (tipo || (sucesso ? 'ok' : 'atencao'));
  const texto = document.createElement('span');
  texto.textContent = msg;
  el.appendChild(texto);
  const fechar = () => el.remove();
  if (acao) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'aviso-acao'; b.textContent = acao;
    b.onclick = () => { fechar(); aoClicar(); };
    el.appendChild(b);
  }
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'aviso-fechar'; x.setAttribute('aria-label', 'Fechar aviso'); x.textContent = '×';
  x.onclick = fechar;
  el.appendChild(x);
  caixa.appendChild(el);
  while (caixa.children.length > 4) caixa.firstChild.remove();
  // textos longos ficam mais tempo na tela
  let t = setTimeout(fechar, Math.max(acao ? 8000 : 4000, msg.length * 75));
  el.onmouseenter = () => clearTimeout(t);
  el.onmouseleave = () => { t = setTimeout(fechar, 3000); };
}

// ---------- CONFIRMAÇÃO (no lugar do confirm do navegador) — devolve Promise<boolean> ----------
// digitar: exige que a pessoa escreva a palavra antes de liberar o botão (ações irreversíveis)
function confirmar(msg, { ok, perigo, digitar } = {}) {
  msg = String(msg);
  if (perigo == null) perigo = /^(excluir|remover|apagar|este cliente tem|tirar)/i.test(msg);
  if (!ok) ok = /^excluir|apagar as cobranças/i.test(msg) ? 'Excluir' : /^(remover|tirar)/i.test(msg) ? 'Remover' : 'Continuar';
  return new Promise(resolve => {
    const antes = document.activeElement;
    const el = document.createElement('div');
    el.className = 'modal-backdrop confirma-backdrop';
    el.innerHTML = `<div class="modal confirma" role="alertdialog" aria-modal="true" aria-describedby="confirmaMsg">
      <p id="confirmaMsg">${escapeHtml(msg)}</p>
      ${digitar ? `<label class="field-label" for="confirmaTxt">Digite ${escapeHtml(digitar)} para liberar</label><input class="input" id="confirmaTxt" autocomplete="off">` : ''}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-nao>Cancelar</button>
        <button type="button" class="btn ${perigo ? 'btn-perigo' : 'btn-primary'}" data-sim ${digitar ? 'disabled' : ''}>${escapeHtml(ok)}</button>
      </div></div>`;
    const fim = v => { el.remove(); if (antes && document.contains(antes)) antes.focus(); resolve(v); };
    const sim = qs('[data-sim]', el), nao = qs('[data-nao]', el);
    sim.onclick = () => fim(true);
    nao.onclick = () => fim(false);
    el.addEventListener('mousedown', e => { if (e.target === el) { e.preventDefault(); fim(false); } });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); fim(false); }
      if (e.key === 'Tab') prenderFoco(e, el);
    });
    document.body.appendChild(el);
    const campo = qs('#confirmaTxt', el);
    if (campo) campo.oninput = () => { sim.disabled = campo.value.trim().toUpperCase() !== digitar.toUpperCase(); };
    (campo || (perigo ? nao : sim)).focus();
  });
}
// mantém o Tab dentro da janela aberta
function prenderFoco(e, raiz) {
  const f = qsa('button, input, select, textarea, a[href], summary', raiz).filter(x => !x.disabled && x.offsetParent);
  if (!f.length) return;
  const ini = f[0], fim = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === ini || !raiz.contains(document.activeElement))) { e.preventDefault(); fim.focus(); }
  else if (!e.shiftKey && (document.activeElement === fim || !raiz.contains(document.activeElement))) { e.preventDefault(); ini.focus(); }
}

// ---------- NAVEGAÇÃO ----------
let currentView = 'dashboard';
let _dashboardValuesHidden = localStorage.getItem('ca_hide_dashboard_values') === 'true';

function applyDashboardValuesVisibility(hidden) {
  const main = qs('#main');
  if (!main) return;
  main.classList.toggle('dashboard-values-hidden', hidden);
  qsa('.dashboard-money-value', main).forEach(el => {
    if (hidden) {
      if (!el.hasAttribute('data-visible-value')) el.setAttribute('data-visible-value', el.textContent);
      el.textContent = '••••••';
    } else if (el.hasAttribute('data-visible-value')) {
      el.textContent = el.getAttribute('data-visible-value');
      el.removeAttribute('data-visible-value');
    }
  });
}

function navigate(view, options = {}) {
  currentDetailClientId = null;
  currentView = view;
  if (view === 'orvyn') _orvynSubpage = options.orvynSubpage || 'home';
  if (view === 'contratos' && options.origem) _contratosOrigemFiltro = options.origem;
  applyDashboardValuesVisibility(view === 'dashboard' && _dashboardValuesHidden);
  qsa('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === (view === 'mensalidades' ? 'servicos' : view)));
  qsa('.nav-btn').forEach(b => b.classList.contains('active') ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const navAtivo = qs('.nav-btn.active');
  if (navAtivo && navAtivo.offsetParent && navAtivo.scrollIntoView) navAtivo.scrollIntoView({ block: 'nearest' });
  document.title = (navAtivo ? navAtivo.dataset.titulo + ' · ' : '') + 'Caixa Aberto';
  if (!options.manterRolagem) window.scrollTo(0, 0);
  if (!_dadosCarregados) { renderCarregando(); return; }
  atualizarContadoresMenu();
  const renderers = {
    dashboard: renderDashboard,
    clientes: renderClientes,
    fichas: renderFichas,
    propostas: renderPropostas,
    tickets: renderTickets,
    calculadora: renderCalculadora,
    cobrancas: renderCobrancas,
    recorrencias: renderRecorrencias,
    indicacoes: renderIndicacoes,
    financeiro: renderFinanceiroHub,
    saidas: renderSaidas,
    agenda: renderAgenda,
    servicos: renderServicos,
    mensalidades: renderMensalidades, // atalho antigo: abre a aba dentro de Serviços
    negociacoes: renderNegociacoes,
    orvyn: renderOrvyn,
    relatorios: renderRelatorios,
    repositorios: renderRepositorios,
    contratos: renderContratos,
    reajustes: renderReajustes,
    dominios: renderDominios,
    config: renderConfig
  };
  _formularioAlterado = false;
  (renderers[view] || renderDashboard)();
}

// Redesenha a tela atual sem tirar a pessoa de onde ela está
// (detalhe do cliente, subpágina da ORVYN, carteira de contratos e rolagem).
function atualizarTela() {
  const y = window.scrollY;
  if (currentDetailClientId && clientById(currentDetailClientId)) {
    renderClienteDetalhe(currentDetailClientId);
    atualizarContadoresMenu();
  } else {
    navigate(currentView, { orvynSubpage: _orvynSubpage, manterRolagem: true });
  }
  window.scrollTo(0, y);
}

// Chegaram dados da nuvem. Se a pessoa está digitando num campo da própria tela,
// espera ela sair do campo, senão o texto digitado sumiria.
let _telaDesatualizada = false;
function digitandoNaTela() {
  const a = document.activeElement;
  return !!(a && qs('#main').contains(a) && a.matches('input:not([type=checkbox]):not([type=file]):not([readonly]), textarea'));
}
function atualizarTelaPorSync() {
  const carregandoAgora = !!qs('#main .carregando');
  if (!carregandoAgora && (digitandoNaTela() || _formularioAlterado)) { _telaDesatualizada = true; atualizarContadoresMenu(); return; }
  _telaDesatualizada = false;
  atualizarTela();
}
// formulários que ficam na própria tela (Configurações) com alteração ainda não salva
let _formularioAlterado = false;

function renderCarregando() {
  qs('#main').innerHTML = `
    <div class="carregando" role="status">
      <div class="carregando-linha" style="width:220px; height:26px;"></div>
      <div class="cards-grid">${'<div class="stat-card"><div class="carregando-linha"></div><div class="carregando-linha" style="width:60%; height:24px;"></div></div>'.repeat(4)}</div>
      <p class="view-desc">${navigator.onLine ? 'Buscando seus dados na nuvem…' : 'Sem internet. Assim que a conexão voltar, seus dados aparecem aqui.'}</p>
    </div>`;
}

// Números ao lado dos itens do menu: o que pede ação
function atualizarContadoresMenu() {
  const n = {
    cobrancas: getCharges().filter(c => chargeStatus(c) === 'atrasado').length,
    tickets: getTickets().filter(t => t.status !== 'concluido').length,
    agenda: getMeetings().filter(m => m.status === 'agendada' && m.data === todayISO()).length
  };
  const rotulo = { cobrancas: 'em atraso', tickets: 'em aberto', agenda: 'hoje' };
  Object.keys(n).forEach(v => {
    const el = qs(`[data-contador="${v}"]`);
    if (!el) return;
    el.textContent = n[v] || '';
    el.classList.toggle('hidden', !n[v]);
    el.title = `${n[v]} ${rotulo[v]}`;
  });
}

function refreshBrandBar() {
  qs('#brandEmpresa').textContent = getSettings().empresaNome || 'Dalton Neres | Developer';
}

// Nome usado na saudação da tela inicial — é pessoal (fica salvo no login de
// cada um, via Firebase Auth), então cada colaborador(a) vê o próprio nome,
// mesmo estando vinculado(a) aos dados de outra conta.
function getNomeSaudacao() {
  if (auth.currentUser && auth.currentUser.displayName) return auth.currentUser.displayName;
  // Compatibilidade: se ainda não configurou o nome pessoal e é o dono da
  // própria conta, mantém o comportamento antigo (usava o "Seu nome" das
  // Configurações, que era compartilhado).
  if (!_syncTargetUid || _syncTargetUid === _meuUid) {
    const s = getSettings();
    if (s.seuNome) return s.seuNome;
  }
  return '';
}

// ---------- utilitário de estado vazio ----------
function emptyState(title, sub) {
  return `
    <div class="empty-state">
      <img class="empty-brand-logo" src="images/icon-192.png" alt="">
      <div style="font-weight:600; font-size:15px; color:var(--ink); margin-bottom:4px;">${escapeHtml(title)}</div>
      <div style="font-size:13px;">${escapeHtml(sub)}</div>
    </div>
  `;
}
