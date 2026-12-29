/* Inicialização do aplicativo */

// ---------- BOOT ----------
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'escuro' ? 'escuro' : 'claro');
  const btn = qs('#themeToggle');
  if (btn) btn.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${theme === 'escuro' ? 'sol' : 'lua'}"/></svg>`;
}
function toggleTheme() {
  const atual = document.documentElement.getAttribute('data-theme') === 'escuro' ? 'escuro' : 'claro';
  const novo = atual === 'escuro' ? 'claro' : 'escuro';
  localStorage.setItem('ca_tema', novo);
  applyTheme(novo);
  if (_docRef) saveSettings({ ...getSettings(), tema: novo });
}

document.addEventListener('DOMContentLoaded', () => {
  applyTheme(localStorage.getItem('ca_tema') || 'claro');
  qs('#themeToggle').addEventListener('click', toggleTheme);

  const sidebarMenu = qs('#sidebarMenu');
  const navToggle = qs('#navToggle');

  navToggle.addEventListener('click', () => {
    const aberto = sidebarMenu.classList.toggle('open');
    navToggle.classList.toggle('open', aberto);
    navToggle.setAttribute('aria-expanded', String(aberto));
  });
  qsa('[data-abrir-busca]').forEach(b => b.addEventListener('click', abrirBusca));

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrirBusca(); return; }
    const modal = qs('#modalBackdrop');
    if (!modal || qs('.confirma-backdrop')) return;
    if (e.key === 'Escape') tentarFecharModal();
    if (e.key === 'Tab') prenderFoco(e, modal);
  });

  // última alteração não se perde ao trocar de app ou fechar a aba
  document.addEventListener('visibilitychange', () => { if (document.hidden) persistirAgora(); });
  window.addEventListener('pagehide', () => { persistirAgora(); });
  window.addEventListener('beforeunload', (e) => { if (_dadosNaoSalvos) e.preventDefault(); });
  ['online', 'offline'].forEach(ev => window.addEventListener(ev, () => {
    pintarStatusSync(_dadosNaoSalvos ? 'erro' : _gravacaoPendente ? 'salvando' : _dadosCarregados ? 'salvo' : 'carregando');
    if (!_dadosCarregados && _docRef && qs('#main .carregando')) renderCarregando();
  }));

  // dados que chegaram enquanto a pessoa digitava: redesenha quando ela sair do campo.
  // A espera deixa o clique que tirou o foco terminar antes.
  qs('#main').addEventListener('focusout', () => setTimeout(() => {
    if (_telaDesatualizada && _dadosCarregados) atualizarTelaPorSync();
  }, 400));

  qsa('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
    navigate(btn.dataset.view);
    sidebarMenu.classList.remove('open');
    navToggle.classList.remove('open');
  }));

  qs('#btnLogout').addEventListener('click', async () => {
    sidebarMenu.classList.remove('open');
    navToggle.classList.remove('open');
    if (_dadosNaoSalvos && !(await confirmar('A última alteração ainda não foi salva na nuvem. Sair mesmo assim?', { ok: 'Sair', perigo: true }))) return;
    // espera a gravação em andamento, mas sem travar a saída se estiver sem internet
    await Promise.race([persistirAgora(), new Promise(r => setTimeout(r, 3000))]);
    auth.signOut();
  });

  // Avisos claros em vez de "travar" quando algo externo não carrega
  const lockErr = qs('#lockError');
  const avisoLogin = (msg) => { if (lockErr) { lockErr.textContent = msg; lockErr.classList.remove('hidden'); } };
  if (location.protocol === 'file:') avisoLogin('Abra o app pelo endereço do site (https://…), não clicando no arquivo — o login do Firebase não funciona assim.');
  if (typeof auth === 'undefined' || typeof db === 'undefined') {
    avisoLogin('Não consegui carregar o Firebase (js/firebase-config.js ou a internet). Aperte Ctrl+F5 e confira se o arquivo js/firebase-config.js está publicado.');
    return;
  }

  auth.onAuthStateChanged(async (user) => {
    if (user) {
      _meuUid = user.uid;
      // a checagem de vínculo não pode segurar o login: se demorar mais de 8s, segue com a própria conta
      let donoUid = user.uid;
      try {
        donoUid = await Promise.race([resolveSyncTarget(user.uid), new Promise(r => setTimeout(() => r(user.uid), 8000))]);
      } catch (err) { console.error(err); }
      try { startFirestoreSync(donoUid); } catch (err) { console.error('Erro ao iniciar a sincronização:', err); }
      enterApp();
    } else {
      _meuUid = null;
      stopFirestoreSync();
      showLockScreen();
    }
  });
});

// Aplicativo instalável e abertura sem internet
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('Modo offline indisponível:', err)));
}
