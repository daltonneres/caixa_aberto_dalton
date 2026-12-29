/* Backup completo: exportar, importar e apagar os dados da conta */

const BACKUP_VERSAO = 2;
// Tudo que entra no backup. Colaboradores ficam de fora de propósito: importar um
// arquivo antigo não pode devolver o acesso de alguém que já foi removido.
const BACKUP_LISTAS = {
  clients: 'clientes', charges: 'cobranças', meetings: 'reuniões', servicos: 'serviços', orcamentos: 'orçamentos',
  contratos: 'contratos', mensalidades: 'planos', negociacoes: 'negociações', tickets: 'tickets', saidas: 'saídas'
};

function montarBackup() {
  const d = dadosParaNuvem();
  const dados = { app: 'caixa-aberto', versao: BACKUP_VERSAO, exportedAt: new Date().toISOString() };
  Object.keys(BACKUP_LISTAS).forEach(k => { dados[k] = d[k]; });
  dados.settings = d.settings;
  dados.orvyn = d.orvyn;
  return dados;
}
function exportarBackup(sufixo = '') {
  const agora = new Date();
  const hora = `${String(agora.getHours()).padStart(2, '0')}h${String(agora.getMinutes()).padStart(2, '0')}`;
  baixarArquivo(new Blob([JSON.stringify(montarBackup(), null, 2)], { type: 'application/json' }), `caixa-aberto-backup-${todayISO()}-${hora}${sufixo}.json`);
  localStorage.setItem('ca_ultimo_backup', todayISO());
}
function diasDesdeBackup() {
  const d = localStorage.getItem('ca_ultimo_backup');
  return d ? -daysUntil(d) : null;
}
function resumoContagem(d) {
  return Object.keys(BACKUP_LISTAS).filter(k => Array.isArray(d[k]) && d[k].length).map(k => `${d[k].length} ${BACKUP_LISTAS[k]}`).join(', ') || 'nenhum registro';
}

// Confere o formato antes de mexer em qualquer coisa. Devolve o motivo ou null.
function erroNoBackup(d) {
  const objeto = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!objeto(d)) return 'o arquivo não é um backup do Caixa Aberto';
  if (Number(d.versao) > BACKUP_VERSAO) return 'o arquivo foi gerado por uma versão mais nova do aplicativo';
  if (!Array.isArray(d.clients) || !Array.isArray(d.charges)) return 'faltam as listas de clientes e cobranças';
  for (const k of Object.keys(BACKUP_LISTAS)) {
    if (d[k] === undefined) continue;
    if (!Array.isArray(d[k]) || d[k].some(x => !objeto(x) || !x.id)) return `a lista de ${BACKUP_LISTAS[k]} está danificada`;
  }
  if (d.settings !== undefined && !objeto(d.settings)) return 'as configurações estão danificadas';
  if (d.orvyn !== undefined) {
    if (!objeto(d.orvyn)) return 'os dados da ORVYN estão danificados';
    if (['clients', 'payments', 'expenses', 'transfers'].some(k => d.orvyn[k] !== undefined && !Array.isArray(d.orvyn[k]))) return 'os dados da ORVYN estão danificados';
  }
  return null;
}

async function importarBackup(arquivo) {
  let d;
  try { d = JSON.parse(await arquivo.text()); } catch (e) { avisar('Não consegui ler o arquivo: ele não é um backup válido.', { tipo: 'erro' }); return; }
  const erro = erroNoBackup(d);
  if (erro) { avisar(`Backup não importado: ${erro}.`, { tipo: 'erro' }); return; }
  const faltam = Object.keys(BACKUP_LISTAS).filter(k => d[k] === undefined).map(k => BACKUP_LISTAS[k]);
  if (d.orvyn === undefined) faltam.push('dados da ORVYN');
  const msg = `O arquivo${d.exportedAt ? ' de ' + formatDateBR(String(d.exportedAt).slice(0, 10)) : ''} tem ${resumoContagem(d)}.\n\n` +
    'Esses dados vão substituir os atuais.' +
    (faltam.length ? ` O arquivo não traz ${faltam.join(', ')}: isso continua como está.` : '') +
    '\n\nAntes de trocar, baixo uma cópia dos dados atuais.';
  if (!(await confirmar(msg, { ok: 'Importar', perigo: true }))) return;
  exportarBackup('-antes-de-importar');
  Object.keys(BACKUP_LISTAS).forEach(k => { if (d[k] !== undefined) definirLista(k, d[k]); });
  if (d.settings !== undefined) _settings = d.settings;
  if (d.orvyn !== undefined) _orvyn = { ..._orvyn, ...d.orvyn };
  queuePersist();
  refreshBrandBar();
  avisar('Backup importado com sucesso.');
  navigate('dashboard');
}
function definirLista(k, v) {
  ({
    clients: () => { _clients = v; }, charges: () => { _charges = v; }, meetings: () => { _meetings = v; }, servicos: () => { _servicos = v; },
    orcamentos: () => { _orcamentos = v; }, contratos: () => { _contratos = v; }, mensalidades: () => { _mensalidades = v; },
    negociacoes: () => { _negociacoes = v; }, tickets: () => { _tickets = v; }, saidas: () => { _saidas = v; }
  })[k]();
}

async function apagarTudo() {
  const msg = `Isso apaga ${resumoContagem(dadosParaNuvem())}, os lançamentos da ORVYN e as configurações, em todos os aparelhos.\n\nAntes de apagar, baixo um backup completo. Os colaboradores continuam com acesso.`;
  if (!(await confirmar(msg, { ok: 'Apagar tudo', perigo: true, digitar: 'APAGAR' }))) return;
  exportarBackup('-antes-de-apagar');
  Object.keys(BACKUP_LISTAS).forEach(k => definirLista(k, []));
  _settings = {};
  _orvyn = { clients: [], payments: [], expenses: [], transfers: [], settings: { partnerPercent: 50 } };
  queuePersist();
  refreshBrandBar();
  navigate('dashboard');
  avisar('Dados apagados. O backup está na sua pasta de downloads.', { tipo: 'ok' });
}

// O Firestore aceita até 1 MB por documento, e o app guarda tudo em um só.
const LIMITE_DOCUMENTO = 1048576;
function usoDaNuvem() {
  const bytes = new Blob([JSON.stringify(dadosParaNuvem())]).size;
  return { bytes, pct: Math.round(bytes / LIMITE_DOCUMENTO * 100) };
}

// Exclui com opção de desfazer: "restaurar" recebe de volta o que saiu.
function avisarExclusao(msg, restaurar) {
  const conta = _syncTargetUid;
  avisar(msg, { tipo: 'ok', acao: 'Desfazer', aoClicar: () => {
    if (conta !== _syncTargetUid || !_dadosCarregados) return;
    restaurar();
    atualizarTela();
  } });
}
