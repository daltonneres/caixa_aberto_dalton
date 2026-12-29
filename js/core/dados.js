/* Dados em memória e sincronização com o Firestore */

// ---------- CACHE LOCAL + SINCRONIZAÇÃO COM O FIRESTORE ----------
// Ideia: o resto do app continua chamando getClients()/saveClients() etc.
// exatamente como antes (por isso quase nada mudou nas telas). A diferença
// é que agora esses dados vêm de/vão para o Firestore, na nuvem.
let _clients = [];
let _charges = [];
let _meetings = [];
let _servicos = [];
let _orcamentos = [];
let _contratos = [];
let _mensalidades = [];
let _colaboradores = [];
let _negociacoes = [];
let _tickets = [];
let _saidas = [];
let _settings = {};
let _orvyn = { clients: [], payments: [], expenses: [], transfers: [], settings: { partnerPercent: 50 } };
let _docRef = null;
let _unsubscribeSnapshot = null;
let _saveTimer = null;
let _meuUid = null;
let _syncTargetUid = null;
// Só vira true depois que os dados reais chegam. Enquanto for false, NADA é salvo:
// gravar antes disso mandaria listas vazias pra nuvem por cima dos dados de verdade.
let _dadosCarregados = false;
let _gravacaoPendente = false;
let _dadosNaoSalvos = null; // o que a nuvem recusou, pra poder tentar de novo

function getClients() { return _clients; }
function getCharges() { return _charges; }
function getMeetings() { return _meetings; }
function getServicos() { return _servicos; }
function getOrcamentos() { return _orcamentos; }
function getContratos() { return _contratos; }
function getMensalidades() { return _mensalidades; }
function getColaboradores() { return _colaboradores; }
function getNegociacoes() { return _negociacoes; }
function getTickets() { return _tickets; }
function getSaidas() { return _saidas; }
function getSettings() { return _settings; }
function getOrvyn() { return _orvyn; }
function getOrvynClients() { return getClients().filter(c => c.origem === 'orvyn'); }

function saveClients(list) { _clients = list; queuePersist(); }
function saveCharges(list) { _charges = list; queuePersist(); }
function saveMeetings(list) { _meetings = list; queuePersist(); }
function saveServicos(list) { _servicos = list; queuePersist(); }
function saveOrcamentos(list) { _orcamentos = list; queuePersist(); }
function saveContratos(list) { _contratos = list; queuePersist(); }
function saveMensalidades(list) { _mensalidades = list; queuePersist(); }
function saveColaboradores(list) { _colaboradores = list; queuePersist(); }
function saveNegociacoes(list) { _negociacoes = list; queuePersist(); }
function saveTickets(list) { _tickets = list; queuePersist(); }
function saveSaidas(list) { _saidas = list; queuePersist(); }
function saveSettings(s) { _settings = s; queuePersist(); }
function saveOrvyn(data) { _orvyn = { ..._orvyn, ...data }; queuePersist(); }

function clientById(id) { return getClients().find(c => c.id === id); }

// status real da cobrança (calcula atraso na hora)
function chargeStatus(charge) {
  if (charge.status === 'pago') return 'pago';
  if (charge.vencimento < todayISO()) return 'atrasado';
  return 'pendente';
}


function queuePersist() {
  if (!_docRef || !_dadosCarregados) return;
  _gravacaoPendente = true;
  _dadosNaoSalvos = null;
  pintarStatusSync('salvando');
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(persistirAgora, 300);
}

// Grava já o que estiver na fila. É chamado pelo timer acima e também ao sair da
// conta, trocar de aba ou fechar a página, pra última alteração não se perder.
function persistirAgora() {
  clearTimeout(_saveTimer);
  if (!_gravacaoPendente || !_docRef || !_dadosCarregados) return Promise.resolve();
  _gravacaoPendente = false;
  const destino = _docRef;
  // o Firestore desfaz localmente o que foi recusado, por isso guardo o conteúdo enviado
  const dados = _dadosNaoSalvos || dadosParaNuvem();
  _dadosNaoSalvos = null;
  return destino.set(dados, { mergeFields: Object.keys(dados) }) // troca cada lista inteira e preserva campos desconhecidos
    .then(() => { if (!_gravacaoPendente && destino === _docRef) pintarStatusSync('salvo'); })
    .catch(err => {
      console.error('Erro ao salvar no Firebase:', err);
      if (destino !== _docRef) return;
      if (!_gravacaoPendente) { _gravacaoPendente = true; _dadosNaoSalvos = dados; }
      pintarStatusSync('erro');
      showSyncError();
    });
}

function dadosParaNuvem() {
  return {
    clients: _clients,
    charges: _charges,
    meetings: _meetings,
    servicos: _servicos,
    orcamentos: _orcamentos,
    contratos: _contratos,
    mensalidades: _mensalidades,
    colaboradores: _colaboradores.map(c => c.uid),
    colaboradoresInfo: _colaboradores,
    negociacoes: _negociacoes,
    tickets: _tickets,
    saidas: _saidas,
    settings: _settings,
    orvyn: _orvyn,
    updatedAt: new Date().toISOString()
  };
}

// Indicador discreto no rodapé do menu: salvo, salvando, sem internet ou erro.
function pintarStatusSync(estado) {
  const el = qs('#syncStatus');
  if (!el) return;
  if (!navigator.onLine && estado !== 'erro') estado = 'offline';
  el.dataset.estado = estado;
  el.textContent = {
    carregando: 'Carregando dados…', salvando: 'Salvando…', salvo: 'Tudo salvo na nuvem',
    offline: 'Sem internet — salva ao voltar', erro: 'Falha ao salvar'
  }[estado] || '';
}

function showSyncError() {
  let el = qs('#syncError');
  if (!el) {
    el = document.createElement('div');
    el.id = 'syncError';
    el.className = 'sync-banner';
    document.body.appendChild(el);
  }
  el.textContent = _gravacaoPendente
    ? 'Não consegui salvar na nuvem agora. Confira sua internet e tente de novo antes de fechar.'
    : 'Não consegui buscar os dados na nuvem agora. Confira sua internet.';
  if (_gravacaoPendente) {
    const b = document.createElement('button');
    b.className = 'btn btn-sm sync-retry-btn';
    b.textContent = 'Tentar de novo';
    b.onclick = () => { el.classList.remove('show'); pintarStatusSync('salvando'); persistirAgora(); };
    el.appendChild(b);
  }
  el.classList.add('show');
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => el.classList.remove('show'), 12000);
}

// mantém a página onde o usuário estava, mesmo quando os dados
// chegam de novo pelo Firestore (própria escrita ou outro aparelho)
let currentDetailClientId = null;
let _orcamentoView = 'lista';
let _servicosTab = 'catalogo'; // catalogo | mensalidades | orcamentos
let _mensSubtab = 'planos';    // planos | recorrentes | indicacoes

let _recorrenciaTimer = null;
function startFirestoreSync(donoUid) {
  _syncTargetUid = donoUid;
  _dadosCarregados = false;
  pintarStatusSync('carregando');
  // se o app ficar aberto na virada do mês, lança a nova mensalidade sozinho
  if (!_recorrenciaTimer) _recorrenciaTimer = setInterval(() => { gerarMensalidadesRecorrentes(); }, 60 * 60 * 1000);
  _docRef = db.collection('users').doc(donoUid).collection('app').doc('data');
  _unsubscribeSnapshot = _docRef.onSnapshot(snap => {
    // Cache vazio não é o mesmo que conta vazia: sem internet, espera o servidor responder.
    if (!snap.exists && snap.metadata.fromCache && !_dadosCarregados) return;
    _dadosCarregados = true;
    if (!_gravacaoPendente) pintarStatusSync('salvo');
    const data = snap.data() || {};
    _clients = data.clients || [];
    _charges = data.charges || [];
    _meetings = data.meetings || [];
    _servicos = data.servicos || [];
    _orcamentos = data.orcamentos || [];
    _contratos = data.contratos || [];
    _mensalidades = data.mensalidades || [];
    _colaboradores = data.colaboradoresInfo || (data.colaboradores || []).map(uid => ({ uid, apelido: '' }));
    _negociacoes = data.negociacoes || [];
    _tickets = data.tickets || [];
    _saidas = data.saidas || [];
    _settings = data.settings || {};
    _orvyn = { clients: [], payments: [], expenses: [], transfers: [], settings: { partnerPercent: 50 }, ...(data.orvyn || {}) };
    _orvyn.clients = Array.isArray(_orvyn.clients) ? _orvyn.clients : [];
    _orvyn.payments = Array.isArray(_orvyn.payments) ? _orvyn.payments : [];
    _orvyn.expenses = Array.isArray(_orvyn.expenses) ? _orvyn.expenses : [];
    _orvyn.transfers = Array.isArray(_orvyn.transfers) ? _orvyn.transfers : [];
    // Migra cadastros criados no antigo formulário separado do Studio para a
    // carteira única de clientes, preservando os IDs usados nos recebimentos.
    if (!snap.metadata.fromCache && _orvyn.clients.length) {
      const ids = new Set(_clients.map(c => c.id));
      const migrados = _orvyn.clients.filter(c => !ids.has(c.id)).map(c => ({
        id: c.id, nome: c.nome || 'Cliente ORVYN', telefone: '', email: '', tipo: 'pj',
        cidade: c.segmento || '', endereco: '', pastaDocumentos: '', clienteDesde: c.criadoEm || todayISO(),
        planoId: null, plano: '', valorPlano: null, recorrente: false, projetos: [],
        origem: 'orvyn', obs: [
          c.contato ? `Contato: ${c.contato}` : '', c.projeto ? `Projeto: ${c.projeto}` : '',
          Number(c.contratoValor) ? `Valor de contratação: ${formatCurrency(c.contratoValor)}` : '',
          Number(c.mensalidade) ? `Mensalidade combinada: ${formatCurrency(c.mensalidade)}` : '',
          c.contratoStatus ? `Status do contrato: ${c.contratoStatus === 'assinado' ? 'assinado' : 'em aberto'}` : ''
        ].filter(Boolean).join('\n')
      }));
      if (migrados.length) _clients = [..._clients, ...migrados];
      _orvyn = { ..._orvyn, clients: [] };
      if (migrados.length || data.orvyn?.clients?.length) queuePersist();
    }
    if (_settings.tema) {
      localStorage.setItem('ca_tema', _settings.tema);
      applyTheme(_settings.tema);
    }
    refreshBrandBar();
    // lança as mensalidades recorrentes que faltam (só com dados vindos do servidor,
    // pra nunca gerar em cima de um cache desatualizado)
    if (!snap.metadata.fromCache) gerarMensalidadesRecorrentes();
    atualizarTelaPorSync();
  }, err => {
    console.error('Erro ao sincronizar com o Firebase:', err);
    if (err.code === 'permission-denied') {
      const estavaVinculado = _syncTargetUid && _meuUid && _syncTargetUid !== _meuUid;
      if (estavaVinculado) {
        avisar('Ainda não consigo acessar esses dados. Isso costuma acontecer quando o dono ainda não te adicionou como colaborador(a), ou quando as regras do Firestore ainda não foram atualizadas. O vínculo continua salvo — assim que isso for resolvido, é só recarregar a página que volta a funcionar sozinho. Por enquanto vou te mostrar seus próprios dados (vazios).');
        if (_unsubscribeSnapshot) _unsubscribeSnapshot();
        _unsubscribeSnapshot = null;
        _docRef = null;
        startFirestoreSync(_meuUid); // fallback só na tela, sem apagar o vínculo salvo no Firestore
      } else {
        showSyncError();
      }
    } else {
      showSyncError();
    }
  });
}

// Descobre se este usuário é "dono" dos próprios dados ou está vinculado
// como colaborador(a) de outra conta, e retorna o UID de quem sincronizar.
async function resolveSyncTarget(meuUid) {
  try {
    const linkDoc = await db.collection('users').doc(meuUid).collection('link').doc('dono').get();
    if (linkDoc.exists && linkDoc.data().donoUid) {
      return linkDoc.data().donoUid;
    }
  } catch (err) {
    console.error('Erro ao verificar vínculo:', err);
  }
  return meuUid;
}

async function vincularConta(donoUid) {
  await persistirAgora();
  donoUid = donoUid.trim();
  if (!donoUid) { avisar('Cole o UID da conta que você quer acompanhar.'); return; }
  if (donoUid === _meuUid) { avisar('Esse é o seu próprio UID — não precisa vincular.'); return; }
  try {
    await db.collection('users').doc(_meuUid).collection('link').doc('dono').set({ donoUid });
    stopFirestoreSync();
    startFirestoreSync(donoUid);
    avisar('Vinculado! Se os dados não aparecerem, confira se o dono já te adicionou como colaborador(a) nas Configurações dele.');
    navigate('config');
  } catch (err) {
    console.error(err);
    avisar('Não consegui vincular agora: ' + err.message);
  }
}

async function desvincularConta(silencioso) {
  await persistirAgora();
  try {
    await db.collection('users').doc(_meuUid).collection('link').doc('dono').delete();
  } catch (err) {
    console.error(err);
  }
  stopFirestoreSync();
  startFirestoreSync(_meuUid);
  if (!silencioso) navigate('config');
}

function stopFirestoreSync() {
  if (_unsubscribeSnapshot) _unsubscribeSnapshot();
  _unsubscribeSnapshot = null;
  // cancela gravação na fila: com as listas zeradas, ela apagaria os dados
  clearTimeout(_saveTimer);
  _gravacaoPendente = false;
  _dadosNaoSalvos = null;
  _dadosCarregados = false;
  _docRef = null;
  _clients = []; _charges = []; _meetings = []; _servicos = []; _orcamentos = []; _contratos = []; _mensalidades = []; _colaboradores = []; _negociacoes = []; _tickets = []; _saidas = []; _settings = {};
  _orvyn = { clients: [], payments: [], expenses: [], transfers: [], settings: { partnerPercent: 50 } };
}
