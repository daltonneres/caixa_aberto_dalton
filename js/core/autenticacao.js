/* Tela de acesso (login, cadastro, recuperação de senha) */

// ---------- AUTENTICAÇÃO (Firebase Auth — e-mail e senha de verdade) ----------
let authMode = 'login'; // 'login' ou 'signup'

function initLockScreen() {
  const subtitle = qs('#lockSubtitle');
  const confirmInput = qs('#lockPasswordConfirm');
  const submitBtn = qs('#lockSubmit');
  const switchBtn = qs('#lockSwitchMode');
  const forgotBtn = qs('#lockForgot');
  const errorMsg = qs('#lockError');

  function paintMode() {
    if (authMode === 'signup') {
      subtitle.textContent = 'Crie sua conta pra começar a usar o Caixa Aberto.';
      confirmInput.classList.remove('hidden');
      confirmInput.required = true;
      submitBtn.textContent = 'Criar conta';
      switchBtn.textContent = 'Já tenho conta — entrar';
    } else {
      subtitle.textContent = 'Entre com seu e-mail e senha.';
      confirmInput.classList.add('hidden');
      confirmInput.required = false;
      submitBtn.textContent = 'Entrar';
      switchBtn.textContent = 'Ainda não tenho conta — criar conta';
    }
    errorMsg.classList.add('hidden');
  }
  paintMode();

  switchBtn.onclick = () => { authMode = authMode === 'login' ? 'signup' : 'login'; paintMode(); };

  forgotBtn.onclick = async () => {
    const email = qs('#lockEmail').value.trim();
    if (!email) {
      errorMsg.textContent = 'Digite seu e-mail no campo acima primeiro.';
      errorMsg.classList.remove('hidden');
      return;
    }
    try {
      await auth.sendPasswordResetEmail(email);
      errorMsg.style.color = 'var(--emerald)';
      errorMsg.textContent = 'Te mandamos um e-mail com o link pra trocar a senha.';
      errorMsg.classList.remove('hidden');
    } catch (err) {
      errorMsg.style.color = '';
      errorMsg.textContent = traduzErroFirebase(err);
      errorMsg.classList.remove('hidden');
    }
  };

  qs('#lockForm').onsubmit = async (e) => {
    e.preventDefault();
    errorMsg.style.color = '';
    errorMsg.classList.add('hidden');
    const email = qs('#lockEmail').value.trim();
    const pass = qs('#lockPassword').value;
    submitBtn.disabled = true;
    const textoOriginal = submitBtn.textContent;
    submitBtn.textContent = 'Entrando…';
    try {
      if (authMode === 'signup') {
        if (pass !== confirmInput.value) throw { code: '', message: 'As senhas não coincidem.' };
        await auth.createUserWithEmailAndPassword(email, pass);
      } else {
        await auth.signInWithEmailAndPassword(email, pass);
      }
      // o resto (mostrar o app, carregar os dados) acontece no onAuthStateChanged
    } catch (err) {
      errorMsg.textContent = traduzErroFirebase(err);
      errorMsg.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = textoOriginal;
    }
  };
}

function traduzErroFirebase(err) {
  const map = {
    'auth/email-already-in-use': 'Esse e-mail já tem uma conta. Tenta entrar em vez de criar.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/weak-password': 'Senha muito fraca — use pelo menos 6 caracteres.',
    'auth/user-not-found': 'Não achei uma conta com esse e-mail.',
    'auth/wrong-password': 'Senha incorreta.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Espera um pouco e tenta de novo.',
    'auth/network-request-failed': 'Sem conexão com a internet.'
  };
  return (err && map[err.code]) || (err && err.message) || 'Algo deu errado. Tenta de novo.';
}

function enterApp() {
  qs('#lockScreen').classList.add('hidden');
  qs('#app').classList.remove('hidden');
  qs('#lockForm').reset();
  currentDetailClientId = null;
  navigate('dashboard');
  refreshBrandBar();
}

function showLockScreen() {
  qs('#app').classList.add('hidden');
  qs('#lockScreen').classList.remove('hidden');
  initLockScreen();
}
