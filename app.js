/* =======================================================
   CAIXA ABERTO — controle financeiro de clientes
   Interface e regras de negócio aqui. Login e dados ficam
   no Firebase (Auth + Firestore) — veja firebase-config.js.
   ======================================================= */

/* Os dados agora vivem no Firebase (Firestore), não mais no localStorage.
   Veja a seção "cache local + sincronização" logo abaixo. */

// ---------- helpers gerais ----------
const qs = (sel, el = document) => el.querySelector(sel);
const qsa = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// data de HOJE no fuso do aparelho (não em UTC — senão, depois das 21h no Brasil, já viraria o dia seguinte)
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function formatCurrency(v) {
  const n = Number(v) || 0;
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function formatDateBR(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function formatDateLongPT(date = new Date()) {
  const str = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  return str.charAt(0).toUpperCase() + str.slice(1);
}
function getGreeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}
function daysUntil(dateISO) {
  const hoje = new Date(todayISO() + 'T00:00:00');
  const alvo = new Date(dateISO + 'T00:00:00');
  return Math.round((alvo - hoje) / 86400000);
}
function daysUntilLabel(d) {
  if (d == null || d < 0) return null;
  if (d === 0) return 'Hoje';
  if (d === 1) return 'Amanhã';
  return `Em ${d} dias`;
}
function vencimentoRelativoLabel(vencimentoISO) {
  const d = daysUntil(vencimentoISO);
  if (d === 0) return 'vence *hoje*';
  if (d === 1) return 'vence *amanhã*';
  if (d > 1) return `vence em *${d} dias*`;
  const atraso = Math.abs(d);
  return `venceu há *${atraso} dia${atraso > 1 ? 's' : ''}*`;
}
function meetingCountdownLabel(dateISO) {
  return daysUntilLabel(daysUntil(dateISO));
}
function daysUntilBirthday(dataNascimentoISO) {
  if (!dataNascimentoISO) return null;
  const hoje = new Date(todayISO() + 'T00:00:00');
  const [, m, d] = dataNascimentoISO.split('-').map(Number);
  let proximo = new Date(hoje.getFullYear(), m - 1, d);
  if (proximo < hoje) proximo = new Date(hoje.getFullYear() + 1, m - 1, d);
  return Math.round((proximo - hoje) / 86400000);
}
function formatDataAniversario(dataISO) {
  if (!dataISO) return '';
  const [, m, d] = dataISO.split('-');
  return `${d}/${m}`;
}
function aniversarioContrato(clienteDesdeISO) {
  if (!clienteDesdeISO) return null;
  const hoje = new Date(todayISO() + 'T00:00:00');
  const [anoInicio, m, d] = clienteDesdeISO.split('-').map(Number);
  const anos = hoje.getFullYear() - anoInicio;
  if (anos < 1) return null;
  let proximo = new Date(hoje.getFullYear(), m - 1, d);
  if (proximo < hoje) proximo = new Date(hoje.getFullYear() + 1, m - 1, d);
  const dias = Math.round((proximo - hoje) / 86400000);
  const anosCompletos = proximo.getFullYear() - anoInicio;
  return { dias, anos: anosCompletos };
}
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function onlyDigits(str) {
  return String(str || '').replace(/\D/g, '');
}

// ---------- MENSALIDADES (planos de suporte, editáveis pelo menu "Mensalidades") ----------
// Essa lista é só a sugestão inicial usada pra popular o catálogo na primeira vez.
// Os ids fixos (base/dominio/firebase/completo) mantêm compatibilidade com clientes
// que já tinham um desses planos escolhidos antes desse catálogo virar editável.
const MENSALIDADES_SUGERIDAS = [
  // Site com Painel Administrativo
  { id: 'base', nome: 'Site c/ Painel — Base', valor: 90.90, descricao: 'Site com painel administrativo. Hospedagem simples, Firebase gratuito, manutenção técnica e suporte.' },
  { id: 'dominio', nome: 'Site c/ Painel — Domínio', valor: 111.90, descricao: 'Tudo do Base, mais domínio personalizado incluso, registro, renovação e configuração de DNS.' },
  { id: 'firebase', nome: 'Site c/ Painel — Firebase', valor: 123.90, descricao: 'Tudo do Base, mais Firebase com maior capacidade e gerenciamento do banco de dados.' },
  { id: 'completo', nome: 'Site c/ Painel — Completo', valor: 140.90, descricao: 'Hospedagem completa, domínio, Firebase com gerenciamento completo, manutenção contínua e suporte prioritário.' },
  // Site Institucional
  { id: 'site-inst-base', nome: 'Site Institucional — Base', valor: 50.90, descricao: 'Indicado para sites institucionais e projetos de menor complexidade. Hospedagem simples, Firebase gratuito, manutenção e suporte.' },
  { id: 'site-inst-dominio', nome: 'Site Institucional — Domínio', valor: 82.90, descricao: 'Tudo do Base, mais domínio personalizado incluso, registro, renovação e configuração de DNS.' },
  { id: 'site-inst-firebase', nome: 'Site Institucional — Firebase', valor: 92.00, descricao: 'Tudo do Base, mais Firebase com maior capacidade e gerenciamento do banco de dados.' },
  { id: 'site-inst-completo', nome: 'Site Institucional — Completo', valor: 120.90, descricao: 'Hospedagem completa, domínio, Firebase com gerenciamento completo, manutenção contínua e suporte prioritário.' },
  // Landing Page
  { id: 'landing-page', nome: 'Landing Page — Base', valor: 29.90, descricao: 'Hospedagem simples, Firebase gratuito, manutenção técnica e suporte.' },
  { id: 'landing-dominio', nome: 'Landing Page — Domínio', valor: 60.90, descricao: 'Tudo do Base, mais domínio personalizado incluso, registro, renovação e configuração de DNS.' },
  { id: 'landing-firebase', nome: 'Landing Page — Firebase', valor: 70.90, descricao: 'Tudo do Base, mais Firebase com maior capacidade e gerenciamento do banco de dados.' },
  { id: 'landing-completo', nome: 'Landing Page — Completo', valor: 100.00, descricao: 'Hospedagem completa, domínio, Firebase com gerenciamento completo, manutenção contínua e suporte prioritário.' },
  // Sistema Web de Vendas
  { id: 'vendas-base', nome: 'Sistema Vendas — Base', valor: 56.90, descricao: 'Sem DBA e sem domínio — ideal para começar de forma simples. Hospedagem simples, manutenção e suporte técnico.' },
  { id: 'vendas-dominio', nome: 'Sistema Vendas — Domínio', valor: 116.60, descricao: 'Tudo do Base, mais domínio personalizado incluso, registro, renovação e configuração de DNS.' },
  { id: 'vendas-dba', nome: 'Sistema Vendas — DBA', valor: 131.50, descricao: 'Tudo do Base, mais gerenciamento do banco de dados, otimização de performance e monitoramento de recursos.' },
  { id: 'vendas-api', nome: 'Sistema Vendas — API', valor: 141.10, descricao: 'Tudo do Base, mais integração com APIs externas, webhooks e suporte à conexão com sistemas de terceiros.' },
  { id: 'vendas-completo', nome: 'Sistema Vendas — Completo', valor: 162.10, descricao: 'Domínio, banco de dados, APIs, hospedagem completa, manutenção contínua e suporte prioritário — tudo incluso.' },
  // E-Commerce
  { id: 'ecommerce-base', nome: 'E-Commerce — Base', valor: 79.90, descricao: 'Sem DBA e sem domínio — ideal para começar de forma simples. Hospedagem simples, manutenção e suporte técnico.' },
  { id: 'ecommerce-dominio', nome: 'E-Commerce — Domínio', valor: 149.90, descricao: 'Tudo do Base, mais domínio personalizado incluso, registro, renovação e configuração de DNS.' },
  { id: 'ecommerce-dba', nome: 'E-Commerce — DBA', valor: 179.90, descricao: 'Tudo do Base, mais gerenciamento do banco de dados, otimização de performance e monitoramento de recursos.' },
  { id: 'ecommerce-api', nome: 'E-Commerce — API', valor: 219.90, descricao: 'Tudo do Base, mais integração com APIs externas, ERP e gateways de pagamento.' },
  { id: 'ecommerce-marketplace', nome: 'E-Commerce — Marketplace', valor: 259.90, descricao: 'Tudo do Base, mais integração com marketplaces (Mercado Livre e outros), sincronização de catálogo e estoque entre canais.' },
  { id: 'ecommerce-completo', nome: 'E-Commerce — Completo', valor: 349.90, descricao: 'Domínio, DBA completo, APIs, ERP, gateways, marketplaces, hospedagem completa, manutenção contínua e suporte prioritário — tudo incluso.' }
];
function planoById(id) { return getMensalidades().find(p => p.id === id); }

// ---------- STATUS DE ACOMPANHAMENTO DO ORÇAMENTO ----------
const STATUS_ORCAMENTO = [
  { id: 'nao_enviado', label: 'Não enviado', classe: 'stamp-pausado' },
  { id: 'enviado', label: 'Enviado', classe: 'stamp-pendente' },
  { id: 'aguardando_retorno', label: 'Aguardando retorno', classe: 'stamp-pendente' },
  { id: 'sem_retorno', label: 'Sem retorno', classe: 'stamp-pausado' },
  { id: 'desistiu', label: 'Desistiu', classe: 'stamp-atrasado' },
  { id: 'fechado', label: 'Fechado (virou cliente)', classe: 'stamp-pago' }
];
function statusOrcamentoInfo(id) {
  return STATUS_ORCAMENTO.find(s => s.id === id) || STATUS_ORCAMENTO[0];
}
function updateOrcamentoStatus(id, status) {
  const list = getOrcamentos();
  const idx = list.findIndex(o => o.id === id);
  if (idx > -1) {
    list[idx] = { ...list[idx], status, atualizadoEm: todayISO() };
    saveOrcamentos(list);
  }
}

// ---------- DESCONTOS POR PERIODICIDADE (pagamento antecipado) ----------
const DESCONTOS_PERIODICIDADE = [
  { meses: 3, label: 'Trimestral', desconto: 0.02 },
  { meses: 6, label: 'Semestral', desconto: 0.04 },
  { meses: 12, label: 'Anual', desconto: 0.08 }
];
function calcularAntecipado(valorMensal, meses, desconto) {
  const semDesconto = valorMensal * meses;
  const comDesconto = semDesconto * (1 - desconto);
  return { semDesconto, comDesconto, economia: semDesconto - comDesconto };
}

// ---------- CATÁLOGO SUGERIDO DE SERVIÇOS ----------
// Os que já têm preço definido vêm preenchidos; os outros ficam com preço
// em branco pra você definir na hora de adicionar ao catálogo.
const SERVICOS_SUGERIDOS = [
  { nome: 'Site com Painel Administrativo', precoUnico: 400, precoMensal: null, descricao: 'Site completo com painel admin, área de login, integração com Firebase e chatbot. Mensalidade de suporte à parte — veja as opções na aba Mensalidades.' },
  { nome: 'Site Institucional', precoUnico: null, precoMensal: null, descricao: 'Site institucional sem painel administrativo, mais simples e direto. Mensalidade de suporte à parte — veja as opções na aba Mensalidades.' },
  { nome: 'Landing Page', precoUnico: 250, precoMensal: null, descricao: 'Página única e objetiva, focada em conversão (ex: divulgar um curso ou produto). Mensalidade de suporte à parte — veja as opções na aba Mensalidades.' },
  { nome: 'Sistema Web de Vendas', precoUnico: 380, precoMensal: null, descricao: 'Sistema de vendas sob medida (pagamento em 2x: 50% no início, 50% na entrega). Mensalidade de suporte à parte — veja as opções na aba Mensalidades.' },
  { nome: 'E-Commerce', precoUnico: 1490, precoMensal: null, descricao: 'Plataforma completa de e-commerce: loja virtual, pagamentos, estoque, integrações com ERP e marketplaces (pagamento em 2x: 50% no início, 50% na entrega). Mensalidade de suporte à parte — veja as opções na aba Mensalidades.' },
  { nome: 'Desenvolvimento de Sites', precoUnico: null, precoMensal: null, descricao: 'Sites modernos, rápidos e responsivos, focados em conversão e presença digital.' },
  { nome: 'Sistemas Web', precoUnico: null, precoMensal: null, descricao: 'APIs, dashboards e sistemas completos sob medida.' },
  { nome: 'Desenvolvimento de Games', precoUnico: null, precoMensal: null, descricao: 'Criação de jogos web e experiências interativas com foco em engajamento.' },
  { nome: 'Automação & Chatbots', precoUnico: null, precoMensal: null, descricao: 'Automação de atendimentos e processos com integração ao WhatsApp.' },
  { nome: 'Design & Identidade Visual', precoUnico: null, precoMensal: null, descricao: 'Criação de artes, banners, posts e identidade visual profissional.' },
  { nome: 'Banco de Dados', precoUnico: null, precoMensal: null, descricao: 'Estruturação, otimização e manutenção de bancos de dados seguros.' },
  { nome: 'Coleta de Leads', precoUnico: null, precoMensal: null, descricao: 'Captação inteligente com formulários, WhatsApp e automações.' },
  { nome: 'Recuperação de iPhone', precoUnico: null, precoMensal: null, descricao: 'Suporte para desbloqueio, recuperação de acesso e reset com segurança.' },
  { nome: 'Remoção de Vírus', precoUnico: null, precoMensal: null, descricao: 'Limpeza completa de vírus e malwares, com ou sem formatação.' },
  { nome: 'Desbloqueio Android', precoUnico: null, precoMensal: null, descricao: 'Recuperação de acesso em aparelhos bloqueados por conta Google.' },
  { nome: 'Formatação Completa', precoUnico: null, precoMensal: null, descricao: 'Instalação do Windows, drivers, Office e otimização total do sistema.' }
];
function formatDocumento(digits) {
  if (!digits) return '';
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (digits.length === 14) return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return digits;
}
function formatTelefoneBR(value) {
  const digits = onlyDigits(value).replace(/^55(?=\d{10,11}$)/, '');
  if (digits.length <= 2) return digits ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}
function validarCpf(digits) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const calc = limite => {
    let soma = 0;
    for (let i = 0; i < limite - 1; i++) soma += Number(digits[i]) * (limite - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return calc(10) === Number(digits[9]) && calc(11) === Number(digits[10]);
}
function validarCnpj(digits) {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false;
  const calc = posicao => {
    const pesos = posicao === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    const soma = pesos.reduce((total, peso, i) => total + Number(digits[i]) * peso, 0);
    return soma % 11 < 2 ? 0 : 11 - (soma % 11);
  };
  return calc(12) === Number(digits[12]) && calc(13) === Number(digits[13]);
}
function documentoValido(digits, tipo) {
  return tipo === 'pj' ? validarCnpj(digits) : validarCpf(digits);
}
function dataPorExtenso(iso) {
  if (!iso) return '';
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(ano, mes - 1, dia)));
}
function somarDias(iso, dias) {
  if (!iso || !Number.isFinite(dias)) return '';
  const [ano, mes, dia] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return data.toISOString().slice(0, 10);
}
function distribuirCronograma(inicio, totalDias) {
  if (!inicio || !Number.isFinite(totalDias) || totalDias < 0) return Array(8).fill('');
  return Array.from({ length: 8 }, (_, i) => formatDateBR(somarDias(inicio, Math.round(totalDias * i / 7))));
}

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


// ---------- PIX: chave, banco e titular (o QR Code é gerado no PDF da cobrança) ----------
const PIX_BANCO_PADRAO = 'Banco Inter';
const PIX_TITULAR_PADRAO = 'Dalton José Neres';
function pixConfigParaCliente() {
  const s = getSettings();
  return {
    chaveExibida: s.pix || '',
    chave: s.pix || '',
    banco: s.pixBanco || PIX_BANCO_PADRAO,
    titular: s.pixTitular || PIX_TITULAR_PADRAO
  };
}
function chargeAceitaPix(charge) {
  const f = charge.formasPagamento;
  return !f || f.includes('pix');
}

// ======================================================================
// NETBUG + PDF DE COBRANÇA + RECIBO NOVO (QR Code Pix, logo, rodapé Netbug)
// ======================================================================
const NETBUG_ASSINATURA = 'Netbug, agente virtual de IA de Dalton Neres | Developer';

// ---------- PIX "copia e cola" (BR Code / EMV) ----------
function pixSemAcento(s, max) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max);
}
// Telefone precisa do +55; e-mail, CPF/CNPJ e chave aleatória vão como estão.
function pixNormalizarChave(chave) {
  const c = String(chave || '').trim();
  if (!c) return '';
  if (c.includes('@')) return c.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return c.toLowerCase();
  const digitos = c.replace(/\D/g, '');
  if (c.startsWith('+')) return '+' + digitos;
  if (/[()]/.test(c)) return '+' + (digitos.startsWith('55') && digitos.length >= 12 ? digitos : '55' + digitos);
  return digitos || c;
}
function pixCampo(id, valor) { return id + String(valor.length).padStart(2, '0') + valor; }
function pixCrc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
function pixPayload({ chave, valor, nome, cidade }) {
  const conta = pixCampo('00', 'br.gov.bcb.pix') + pixCampo('01', chave);
  let p = pixCampo('00', '01') + pixCampo('26', conta) + pixCampo('52', '0000') + pixCampo('53', '986');
  if (valor > 0) p += pixCampo('54', Number(valor).toFixed(2));
  p += pixCampo('58', 'BR') + pixCampo('59', pixSemAcento(nome, 25) || 'RECEBEDOR')
    + pixCampo('60', pixSemAcento(cidade, 15) || 'BRASIL') + pixCampo('62', pixCampo('05', '***')) + '6304';
  return p + pixCrc16(p);
}

// ---------- valor por extenso (pra recibo) ----------
function valorPorExtenso(valor) {
  const unid = ['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','catorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
  const dez = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
  const cen = ['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
  const ate999 = (n) => {
    if (n === 100) return 'cem';
    const c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(cen[c]);
    if (r) p.push(r < 20 ? unid[r] : dez[Math.floor(r / 10)] + (r % 10 ? ' e ' + unid[r % 10] : ''));
    return p.join(' e ');
  };
  const inteiro = (n) => {
    if (n === 0) return 'zero';
    const mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), resto = n % 1000, partes = [];
    if (mi) partes.push(ate999(mi) + (mi === 1 ? ' milhão' : ' milhões'));
    if (mil) partes.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
    if (resto) partes.push(ate999(resto));
    if (partes.length === 1) return partes[0];
    const ultimaComE = resto ? (resto < 100 || resto % 100 === 0) : true;
    const ult = partes.pop();
    return partes.join(', ') + (ultimaComE ? ' e ' : ', ') + ult;
  };
  const total = Math.round((Number(valor) || 0) * 100);
  const reais = Math.floor(total / 100), cent = total % 100, out = [];
  if (reais) out.push(inteiro(reais) + (reais === 1 ? ' real' : (reais % 1e6 === 0 ? ' de reais' : ' reais')));
  if (cent) out.push(inteiro(cent) + (cent === 1 ? ' centavo' : ' centavos'));
  return out.length ? out.join(' e ') : 'zero reais';
}

// ---------- utilitários de desenho ----------
function pdfSeguro(s) { // Helvetica padrão não desenha emoji nem símbolos fora do WinAnsi
  return String(s == null ? '' : s).replace(/[^\x0A\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC]/g, '');
}
function pdfQuebrar(texto, font, size, largura) {
  const linhas = [];
  pdfSeguro(texto).split('\n').forEach(par => {
    let atual = '';
    par.split(/\s+/).filter(Boolean).forEach(palavra => {
      // palavra maior que a linha (ex.: código Pix): quebra por caractere
      while (font.widthOfTextAtSize(palavra, size) > largura) {
        let i = palavra.length;
        while (i > 1 && font.widthOfTextAtSize(palavra.slice(0, i), size) > largura) i--;
        if (atual) { linhas.push(atual); atual = ''; }
        linhas.push(palavra.slice(0, i));
        palavra = palavra.slice(i);
      }
      const teste = atual ? atual + ' ' + palavra : palavra;
      if (font.widthOfTextAtSize(teste, size) <= largura) atual = teste;
      else { linhas.push(atual); atual = palavra; }
    });
    linhas.push(atual);
  });
  return linhas;
}
function baixarArquivo(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function nomeArquivoSeguro(s) {
  return String(s || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'cliente';
}

// Base visual comum (cobrança e recibo): logo no topo, faixa azul, rodapé do Netbug.
// Marca do documento: clientes da carteira ORVYN saem com a identidade da agência.
function marcaPdfDoCliente(client) { return client && client.origem === 'orvyn' ? 'orvyn' : 'pessoal'; }
const ORVYN_SLOGAN = 'O mundo digital, já viu o suficiente!';

async function pdfCriarBase(tituloDoc, rotuloDireita, opcoes = {}) {
  const orvyn = opcoes.marca === 'orvyn';
  if (typeof PDFLib === 'undefined') throw new Error('A biblioteca pdf-lib não carregou. Confira sua internet.');
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle(tituloDoc);
  doc.setAuthor(orvyn ? 'ORVYN Studio' : 'Dalton Neres | Developer');
  const W = 595.28, H = 841.89, M = 48;
  const page = doc.addPage([W, H]);
  const f = {
    reg: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier)
  };
  // Paleta ORVYN: lavanda #A78BFA, tinta #1C1338, verde #B7FF44, claro #E8E5F0.
  // Texto em destaque usa um lavanda escuro (#6A51B1) porque o lavanda puro fica fraco sobre branco.
  const cor = orvyn ? {
    azul: rgb(106 / 255, 81 / 255, 177 / 255), tinta: rgb(28 / 255, 19 / 255, 56 / 255), suave: rgb(0.44, 0.40, 0.53),
    fundo: rgb(232 / 255, 229 / 255, 240 / 255), linha: rgb(0.85, 0.83, 0.91), alerta: rgb(0.99, 0.95, 0.85), alertaBorda: rgb(0.86, 0.63, 0.14),
    barra: rgb(167 / 255, 139 / 255, 250 / 255), lima: rgb(183 / 255, 255 / 255, 68 / 255)
  } : {
    azul: rgb(5 / 255, 89 / 255, 245 / 255), tinta: rgb(0.09, 0.10, 0.13), suave: rgb(0.38, 0.42, 0.48),
    fundo: rgb(0.955, 0.965, 0.98), linha: rgb(0.85, 0.87, 0.91), alerta: rgb(0.99, 0.95, 0.85), alertaBorda: rgb(0.86, 0.63, 0.14)
  };
  const logoArq = orvyn ? 'images/orvyn-logo-contract.png' : 'images/dalton-neres-colorida.png';
  const logoResp = await fetch(logoArq);
  if (!logoResp.ok) throw new Error(`Não consegui carregar a logo (${logoArq}).`);
  const logo = await doc.embedPng(await logoResp.arrayBuffer());
  const lw = orvyn ? 150 : 190, lh = lw * logo.height / logo.width;
  const topoY = H - M - lh;
  page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: orvyn ? cor.barra : cor.azul });
  if (orvyn) page.drawRectangle({ x: 0, y: H - 14, width: 96, height: 4, color: cor.lima });
  page.drawImage(logo, { x: M, y: topoY - 8, width: lw, height: lh });
  const rot = pdfSeguro(rotuloDireita);
  page.drawText(rot, { x: W - M - f.bold.widthOfTextAtSize(rot, 11), y: topoY + lh - 14, size: 11, font: f.bold, color: cor.azul });
  const em = pdfSeguro(emitidaEmLabel());
  page.drawText(em, { x: W - M - f.reg.widthOfTextAtSize(em, 8.5), y: topoY + lh - 28, size: 8.5, font: f.reg, color: cor.suave });
  page.drawLine({ start: { x: M, y: topoY - 20 }, end: { x: W - M, y: topoY - 20 }, thickness: 0.8, color: cor.linha });

  const rodapeTexto = orvyn ? 'Documento emitido pela ORVYN Studio.' : 'Documento gerado automaticamente pelo ' + NETBUG_ASSINATURA + '.';
  function rodape(textoExtra) {
    page.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.6, color: cor.linha });
    const t1 = pdfSeguro(rodapeTexto);
    page.drawText(t1, { x: M, y: 54, size: 8.5, font: f.reg, color: cor.suave });
    if (orvyn) {
      const sl = pdfSeguro(ORVYN_SLOGAN);
      page.drawText(sl, { x: W - M - f.bold.widthOfTextAtSize(sl, 8.5), y: 42, size: 8.5, font: f.bold, color: cor.azul });
    }
    if (textoExtra) page.drawText(pdfSeguro(textoExtra), { x: M, y: 42, size: 8.5, font: f.reg, color: cor.suave });
  }
  const texto = (t, x, y, size, font, color) => page.drawText(pdfSeguro(t), { x, y, size, font, color });
  return { doc, page, f, cor, W, H, M, yInicio: topoY - 20, rodape, texto, rgb, orvyn, rodapeTexto };
}

// ======================================================================
// PDF DA COBRANÇA — devolve { blob, filename }
// ======================================================================
async function gerarCobrancaPDF(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) throw new Error('Cobrança não encontrada.');
  const client = charge.clientId ? clientById(charge.clientId) : null;
  const nomeCliente = client ? client.nome : (charge.avulsoNome || 'Cliente');
  const settings = getSettings();
  const recorrente = clienteEhRecorrente(charge, client);
  const valor = Number(charge.valor) || 0;
  const { doc, page, f, cor, W, M, yInicio, rodape, texto } = await pdfCriarBase(`Cobrança — ${nomeCliente}`, 'COBRANÇA', { marca: marcaPdfDoCliente(client) });
  const largura = W - 2 * M;
  let y = yInicio - 34;

  texto(recorrente ? 'Mensalidade' : 'Cobrança', M, y, 24, f.bold, cor.tinta);
  y -= 20;
  const sub = recorrente
    ? `${client && client.plano ? client.plano + ' · ' : ''}Competência ${charge.competencia ? competenciaLabel(charge.competencia) : formatDateBR(charge.vencimento).slice(3)}`
    : charge.descricao;
  texto(sub, M, y, 11, f.reg, cor.suave);
  y -= 22;

  // Cartão com os dados principais
  const altCard = 118;
  page.drawRectangle({ x: M, y: y - altCard, width: largura, height: altCard, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.8 });
  const col2 = M + largura * 0.56;
  const campo = (rotulo, valorTxt, x, yy, size = 12) => {
    texto(rotulo, x, yy, 8, f.bold, cor.suave);
    const linhas = pdfQuebrar(valorTxt, f.reg, size, (x === M + 16 ? col2 - M - 28 : W - M - 16 - x));
    texto(linhas[0] || '', x, yy - 15, size, f.reg, cor.tinta);
    if (linhas[1]) texto(linhas[1], x, yy - 15 - size - 2, size, f.reg, cor.tinta);
  };
  campo('CLIENTE', nomeCliente, M + 16, y - 22);
  campo('VENCIMENTO', formatDateBR(charge.vencimento), col2, y - 22);
  campo('REFERENTE A', charge.descricao || (recorrente ? 'Mensalidade' : 'Cobrança'), M + 16, y - 70);
  texto('VALOR', col2, y - 70, 8, f.bold, cor.suave);
  texto(charge.isenta ? 'Isenta' : formatCurrency(valor), col2, y - 94, 22, f.bold, cor.azul);
  y -= altCard + 22;

  if (charge.isenta) {
    texto('Mensalidade isenta — não há nada a pagar neste mês.', M, y, 11, f.reg, cor.tinta);
    y -= 26;
  }

  // Cobrança dividida
  if (client && client.cobrancaDividida && client.divisao && valor > 0 && !charge.isenta) {
    const d = client.divisao;
    const p1 = Math.round(valor * (Number(d.pct1) || 50)) / 100;
    const p2 = Math.round((valor - p1) * 100) / 100;
    texto('COBRANÇA DIVIDIDA', M, y, 8, f.bold, cor.suave);
    texto(`${d.nome1}: ${formatCurrency(p1)}     ${d.nome2}: ${formatCurrency(p2)}`, M, y - 14, 10.5, f.reg, cor.tinta);
    y -= 38;
  }

  // Bloco Pix com QR Code
  const chavePix = pixNormalizarChave(settings.pix);
  if (!charge.isenta && valor > 0 && chargeAceitaPix(charge, client) && chavePix) {
    const cfg = pixConfigParaCliente(client);
    const payload = pixPayload({ chave: chavePix, valor, nome: cfg.titular, cidade: settings.pixCidade });
    if (typeof qrcode === 'undefined') throw new Error('A biblioteca de QR Code não carregou. Confira sua internet.');
    const qr = qrcode(0, 'M'); qr.addData(payload); qr.make();
    const n = qr.getModuleCount(), tam = 150, mod = tam / n, quiet = 8;
    const topoBloco = y;
    texto('PAGUE COM PIX', M, y, 11, f.bold, cor.azul);
    y -= 14;
    const qx = M, qy = y - tam - 2 * quiet;
    page.drawRectangle({ x: qx, y: qy, width: tam + 2 * quiet, height: tam + 2 * quiet, color: PDFLib.rgb(1, 1, 1), borderColor: cor.linha, borderWidth: 0.8 });
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) page.drawRectangle({ x: qx + quiet + c * mod, y: qy + quiet + (n - 1 - r) * mod, width: mod + 0.15, height: mod + 0.15, color: cor.tinta });
    }
    const tx = qx + tam + 2 * quiet + 22;
    let ty = y - 10;
    texto('Abra o app do seu banco, escolha Pix e', tx, ty, 10, f.reg, cor.suave); ty -= 13;
    texto('leia o QR Code (o valor já vem preenchido).', tx, ty, 10, f.reg, cor.suave); ty -= 26;
    const info = (rotulo, v) => {
      texto(rotulo, tx, ty, 8, f.bold, cor.suave); ty -= 14;
      pdfQuebrar(v, f.reg, 11, W - M - tx).slice(0, 2).forEach(l => { texto(l, tx, ty, 11, f.reg, cor.tinta); ty -= 14; });
      ty -= 8;
    };
    info(pixChaveRotulo(cfg.chaveExibida).toUpperCase(), cfg.chaveExibida);
    info('BANCO', cfg.banco);
    info('TITULAR', cfg.titular);
    y = qy - 18;
    texto('PIX COPIA E COLA', M, y, 8, f.bold, cor.suave);
    const linhasCod = pdfQuebrar(payload, f.mono, 7.5, largura - 20);
    const altCod = linhasCod.length * 9.5 + 14;
    page.drawRectangle({ x: M, y: y - 6 - altCod, width: largura, height: altCod, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.6 });
    linhasCod.forEach((l, i) => texto(l, M + 10, y - 17 - i * 9.5, 7.5, f.mono, cor.tinta));
    y -= altCod + 26;
  }

  // Outras formas (boleto / cartão), quando houver
  const outras = [];
  if (charge.boletoLink) outras.push('Boleto: ' + charge.boletoLink);
  if (charge.boletoCodigo) outras.push('Código de barras: ' + charge.boletoCodigo);
  if (charge.linkPagamentoCartao) outras.push('Pagar no cartão: ' + charge.linkPagamentoCartao);
  if (outras.length) {
    texto('OUTRAS FORMAS DE PAGAMENTO', M, y, 8, f.bold, cor.suave); y -= 14;
    outras.forEach(o => pdfQuebrar(o, f.reg, 9.5, largura).forEach(l => { texto(l, M, y, 9.5, f.reg, cor.tinta); y -= 12.5; }));
    y -= 14;
  }

  // Aviso de bloqueio
  const aviso = `Importante: realize o pagamento até o dia do vencimento (${formatDateBR(charge.vencimento)}). Caso o pagamento não seja identificado, o sistema é automaticamente bloqueado, sendo liberado somente após a identificação do pagamento.`;
  const linhasAviso = pdfQuebrar(aviso, f.reg, 10, largura - 28);
  const altAviso = linhasAviso.length * 13.5 + 20;
  page.drawRectangle({ x: M, y: y - altAviso, width: largura, height: altAviso, color: cor.alerta, borderColor: cor.alertaBorda, borderWidth: 0.9 });
  linhasAviso.forEach((l, i) => texto(l, M + 14, y - 20 - i * 13.5, 10, i === 0 ? f.bold : f.reg, cor.tinta));
  y -= altAviso + 12;
  texto('Se você já pagou, pode desconsiderar este documento.', M, y, 9, f.reg, cor.suave);

  rodape();
  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `cobranca-${nomeArquivoSeguro(nomeCliente)}-${charge.vencimento || todayISO()}.pdf`
  };
}

// ======================================================================
// RECIBO — novo layout (A4, logo, valor por extenso, assinatura, Netbug)
// ======================================================================
// Monta o PDF do recibo e devolve { blob, filename } (serve para baixar e para enviar no WhatsApp)
async function montarReciboPDF(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) throw new Error('Cobrança não encontrada.');
  const client = charge.clientId ? clientById(charge.clientId) : null;
  const nomeCliente = client ? client.nome : (charge.avulsoNome || 'Cliente avulso');
  const settings = getSettings();
  const { doc, page, f, cor, W, M, yInicio, rodape, texto, orvyn } = await pdfCriarBase(`Recibo — ${nomeCliente}`, 'RECIBO DE PAGAMENTO', { marca: marcaPdfDoCliente(client) });
  const largura = W - 2 * M;
  const valor = Number(charge.valor) || 0;
  const numero = String(charge.id || '').slice(-6).toUpperCase() || '000000';
  const dataPag = charge.dataPagamento || todayISO();
  let y = yInicio - 36;

  texto('Recibo', M, y, 26, f.bold, cor.tinta);
  texto(`Nº ${numero}`, M + 100, y + 2, 12, f.reg, cor.suave);
  y -= 34;

  // Valor em destaque
  page.drawRectangle({ x: M, y: y - 62, width: largura, height: 62, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.8 });
  texto('VALOR RECEBIDO', M + 16, y - 20, 8, f.bold, cor.suave);
  texto(formatCurrency(valor), M + 16, y - 48, 24, f.bold, cor.azul);
  y -= 62 + 28;

  // Texto corrido
  const extenso = valorPorExtenso(valor);
  const corpo = `Recebemos de ${nomeCliente} a importância de ${formatCurrency(valor)} (${extenso}), referente a ${charge.descricao || 'prestação de serviços'}.`;
  pdfQuebrar(corpo, f.reg, 12, largura).forEach(l => { texto(l, M, y, 12, f.reg, cor.tinta); y -= 18; });
  y -= 10;

  const par = (rotulo, v, x, yy) => { texto(rotulo, x, yy, 8, f.bold, cor.suave); texto(v, x, yy - 15, 11.5, f.reg, cor.tinta); };
  const col2 = M + largura * 0.5;
  par('DATA DO PAGAMENTO', formatDateBR(dataPag), M, y);
  par('FORMA DE PAGAMENTO', charge.formaPagamentoUsada ? formaPagamentoLabel(charge.formaPagamentoUsada) : 'Pix', col2, y);
  y -= 46;
  par('VENCIMENTO ORIGINAL', formatDateBR(charge.vencimento), M, y);
  if (charge.competencia) par('COMPETÊNCIA', competenciaLabel(charge.competencia), col2, y);
  y -= 46;
  texto('Pagamento identificado e confirmado. Obrigado pela confiança!', M, y, 10.5, f.reg, cor.suave);
  y -= 70;

  // Assinatura
  const titular = settings.pixTitular || PIX_TITULAR_PADRAO;
  page.drawLine({ start: { x: M, y }, end: { x: M + 240, y }, thickness: 0.7, color: cor.suave });
  texto(titular, M, y - 14, 11, f.bold, cor.tinta);
  texto(orvyn ? 'ORVYN Studio' : 'Dalton Neres | Developer', M, y - 28, 9.5, f.reg, cor.suave);

  rodape(`Recibo emitido em ${formatDateBR(todayISO())}.`);
  const bytes = await doc.save();
  return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: `recibo-${nomeArquivoSeguro(nomeCliente)}-${dataPag}.pdf` };
}

async function gerarReciboPDF(chargeId) {
  try {
    const r = await montarReciboPDF(chargeId);
    baixarArquivo(r.blob, r.filename);
  } catch (err) {
    console.error(err);
    alert('Não consegui gerar o recibo agora.\n\nErro técnico: ' + (err && err.message ? err.message : err));
  }
}

// ---------- MENSALIDADES RECORRENTES + INDICAÇÕES ----------
// Cliente com "recorrente = true" ganha uma cobrança de mensalidade lançada
// sozinha a cada mês (valor = valorPlano, vence no diaVencimento).
// Indicação: quando o cliente INDICADO paga a 1ª mensalidade, quem indicou
// ganha 1 mensalidade isenta, que é usada na próxima cobrança recorrente
// gerada (ou manualmente, no botão "Isentar" de uma mensalidade em aberto).
function proximoMesISO(mes) {
  let [a, m] = mes.split('-').map(Number);
  m++;
  if (m > 12) { m = 1; a++; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
function competenciaLabel(mes) {
  const [a, m] = mes.split('-');
  return `${m}/${a}`;
}
function diaVencimentoValido(d) {
  const n = Math.round(Number(d));
  return Number.isFinite(n) ? Math.min(28, Math.max(1, n)) : 5;
}

// ---------- SUSPENSÃO DE CLIENTE ----------
// O cliente continua na base, mas para de gerar mensalidades. Cada suspensão é
// um período { inicio, fim, motivo } (fim = null enquanto estiver suspenso).
// Regra da mensalidade de um mês (vencimento = V):
//   suspendeu ANTES de V  -> não paga esse mês;  suspendeu em V ou depois -> paga
//   voltou EM V ou antes  -> paga esse mês;      voltou DEPOIS de V -> não paga
function clienteSuspenso(c) {
  const s = c && c.suspensoes;
  return !!(s && s.length && !s[s.length - 1].fim);
}
function suspensaoAtual(c) {
  return clienteSuspenso(c) ? c.suspensoes[c.suspensoes.length - 1] : null;
}
function vencimentoEmSuspensao(cli, vencISO) {
  return (cli.suspensoes || []).some(s => s.inicio < vencISO && (!s.fim || vencISO < s.fim));
}
// Cliente com mensalidade automática E ativo (não suspenso).
function recorrenteAtivo(c) { return !!(c && c.recorrente && !clienteSuspenso(c)); }

// Mensalidades automáticas em aberto que seriam canceladas ao suspender nessa data.
function mensalidadesACancelar(clientId, dataISO) {
  return getCharges().filter(ch => ch.clientId === clientId && ch.recorrente && !ch.isenta &&
    chargeStatus(ch) !== 'pago' && String(ch.vencimento || '') > dataISO);
}
function suspenderCliente(clientId, dataISO, motivo) {
  const cancelar = new Set(mensalidadesACancelar(clientId, dataISO).map(ch => ch.id));
  if (cancelar.size) saveCharges(getCharges().filter(ch => !cancelar.has(ch.id)));
  saveClients(getClients().map(c => c.id !== clientId ? c : {
    ...c, suspensoes: [...(c.suspensoes || []), { inicio: dataISO, fim: null, motivo: motivo || '' }]
  }));
  return cancelar.size;
}
function reativarCliente(clientId, dataISO) {
  saveClients(getClients().map(c => {
    if (c.id !== clientId || !clienteSuspenso(c)) return c;
    const lista = c.suspensoes.slice();
    const ult = lista[lista.length - 1];
    lista[lista.length - 1] = { ...ult, fim: dataISO < ult.inicio ? ult.inicio : dataISO };
    const cli = { ...c, suspensoes: lista };
    // reabre o mês do retorno: se voltou até o vencimento, a mensalidade daquele mês é lançada
    const mesRet = dataISO.slice(0, 7);
    if (cli.recorrenciaUltimoMes && cli.recorrenciaUltimoMes >= mesRet) cli.recorrenciaUltimoMes = mesAnteriorISO(mesRet);
    return cli;
  }));
  gerarMensalidadesRecorrentes();
}
function openSuspensaoModal(clientId, onDone) {
  const cli = clientById(clientId);
  if (!cli) return;
  const suspenso = clienteSuspenso(cli);
  const hoje = todayISO();
  const diaV = diaVencimentoValido(cli.diaVencimento);
  const regra = cli.recorrente
    ? `<div class="view-desc" style="margin-bottom:12px;">Vencimento da mensalidade: dia ${diaV}. ${suspenso
        ? 'Se voltar <b>até</b> o dia do vencimento, a mensalidade daquele mês é lançada; se voltar <b>depois</b>, só começa a cobrar no mês seguinte.'
        : 'Se suspender <b>antes</b> do dia do vencimento, a mensalidade do mês é cancelada; se suspender <b>no dia ou depois</b>, ela continua valendo.'}</div>`
    : '';
  openModal(`
    <div class="modal-title">${suspenso ? '▶ Reativar cliente' : '⏸ Suspender cliente'} — ${escapeHtml(cli.nome)}</div>
    ${suspenso ? `<div class="view-desc" style="margin-bottom:12px;">Suspenso desde ${formatDateBR(suspensaoAtual(cli).inicio)}${suspensaoAtual(cli).motivo ? ' · ' + escapeHtml(suspensaoAtual(cli).motivo) : ''}</div>` : `
      <div class="view-desc" style="margin-bottom:12px;">O cadastro, os projetos e o histórico continuam guardados. Nenhuma mensalidade nova é lançada enquanto estiver suspenso.</div>`}
    ${regra}
    <div class="field">
      <label class="field-label">${suspenso ? 'Data da volta' : 'Data da suspensão'}</label>
      <input class="input" type="date" id="susData" value="${hoje}">
    </div>
    ${suspenso ? '' : `<div class="field"><label class="field-label">Motivo (opcional)</label><input class="input" id="susMotivo" placeholder="Ex.: saiu do pacote, pretende voltar"></div>`}
    <div class="modal-actions">
      <button class="btn btn-ghost" id="susCancelar">Cancelar</button>
      <button class="btn btn-primary" id="susConfirmar">${suspenso ? 'Reativar' : 'Suspender'}</button>
    </div>
  `);
  qs('#susCancelar').onclick = closeModal;
  qs('#susConfirmar').onclick = () => {
    const data = qs('#susData').value;
    if (!data) { alert('Informe a data.'); return; }
    if (suspenso) {
      reativarCliente(clientId, data);
      closeModal();
    } else {
      const n = mensalidadesACancelar(clientId, data).length;
      if (n && !confirm(`${n} mensalidade${n > 1 ? 's' : ''} em aberto (vencimento depois de ${formatDateBR(data)}) ${n > 1 ? 'serão canceladas' : 'será cancelada'}. Confirma?`)) return;
      suspenderCliente(clientId, data, (qs('#susMotivo').value || '').trim());
      closeModal();
    }
    if (onDone) onDone();
  };
}

// Como cada cliente recorrente paga a mensalidade: 'pix' (padrão), 'boleto' ou 'cartao'.
// Boleto e cartão são gerados por você a cada ciclo (depois que o anterior foi pago),
// então a cobrança nasce sozinha, mas "sem os dados" até você anexar o boleto/link.
function formaRecorrenciaDoCliente(c) {
  const f = c && c.formaPagamentoRecorrente;
  return ['pix', 'boleto', 'cartao'].includes(f) ? f : 'pix';
}
function formasDaRecorrencia(cli, settings) {
  const f = formaRecorrenciaDoCliente(cli);
  if (f === 'boleto') return ['boleto'];
  if (f === 'cartao') return ['cartao'];
  return settings.pix ? ['pix'] : [];
}
// Quais dados de pagamento ainda faltam anexar numa cobrança em aberto.
function chargeFaltaDados(c) {
  if (!c || c.status === 'pago' || c.isenta || !(Number(c.valor) > 0)) return [];
  const f = c.formasPagamento || [];
  const falta = [];
  if (f.includes('boleto') && !c.boletoLink && !c.boletoCodigo) falta.push('boleto');
  if (f.includes('cartao') && !c.linkPagamentoCartao) falta.push('cartao');
  return falta;
}
const FALTA_LABEL = { boleto: 'boleto', cartao: 'link do cartão' };

// Lança as mensalidades que faltam (do mês de início até o mês atual).
// É idempotente: o id da cobrança é fixo (rec-<cliente>-<mês>), então rodar
// várias vezes nunca duplica. Retorna quantas cobranças foram criadas.
function gerarMensalidadesRecorrentes() {
  if (!_docRef) return 0;
  const mesHoje = todayISO().slice(0, 7);
  const settings = getSettings();
  const charges = getCharges().slice();
  const ids = new Set(charges.map(c => c.id));
  let criadas = 0;
  let mudouClientes = false;

  const clients = getClients().map(c => {
    if (!c.recorrente || !(Number(c.valorPlano) > 0)) return c;
    let mes = c.recorrenciaInicio || mesHoje;
    if (c.recorrenciaUltimoMes && proximoMesISO(c.recorrenciaUltimoMes) > mes) mes = proximoMesISO(c.recorrenciaUltimoMes);
    if (mes > mesHoje) return c;

    let cli = { ...c };
    let guard = 0;
    while (mes <= mesHoje && guard++ < 36) {
      const id = `rec-${cli.id}-${mes}`;
      const venc = `${mes}-${String(diaVencimentoValido(cli.diaVencimento)).padStart(2, '0')}`;
      if (!ids.has(id) && !cobMensalidadeNoMes(charges, cli.id, mes) && !vencimentoEmSuspensao(cli, venc)) {
        const planoTxt = cli.plano || 'plano';
        const base = {
          id, clientId: cli.id, avulsoNome: null, avulsoTelefone: null,
          tipo: 'mensalidade', competencia: mes, recorrente: true,
          vencimento: venc, createdAt: todayISO(), linkPagamentoCartao: null, boletoLink: null, boletoCodigo: null
        };
        const prog = (cli.isencoesProgramadas || []).find(p => p.mes === mes && !p.aplicadaEm);
        if (prog || (Number(cli.isencoesDisponiveis) || 0) > 0) {
          charges.push({
            ...base,
            descricao: `Mensalidade ${competenciaLabel(mes)} — ${planoTxt} (isenta por indicação)`,
            valor: 0, valorOriginal: Number(cli.valorPlano),
            status: 'pago', dataPagamento: todayISO(), isenta: true, formasPagamento: []
          });
          if (prog) cli.isencoesProgramadas = cli.isencoesProgramadas.map(p => p === prog ? { ...p, aplicadaEm: todayISO() } : p);
          else cli.isencoesDisponiveis = Number(cli.isencoesDisponiveis) - 1;
          cli.isencoesUsadas = (Number(cli.isencoesUsadas) || 0) + 1;
        } else {
          const nova = {
            ...base,
            descricao: `Mensalidade ${competenciaLabel(mes)} — ${planoTxt}`,
            valor: Number(cli.valorPlano),
            status: 'pendente', dataPagamento: null,
            formasPagamento: formasDaRecorrencia(cli, settings)
          };
          charges.push(nova);
        }
        ids.add(id);
        criadas++;
      }
      cli.recorrenciaUltimoMes = mes;
      mes = proximoMesISO(mes);
    }
    mudouClientes = true;
    return cli;
  });

  if (criadas > 0 || mudouClientes) {
    _clients = clients;
    _charges = charges;
    queuePersist();
  }
  return criadas;
}

// Chamado quando uma cobrança é marcada como paga. Se for a 1ª mensalidade
// paga de um cliente indicado por outro cliente, premia quem indicou.
// Retorna o nome de quem ganhou a isenção (ou null).
function concederIsencaoPorIndicacao(charge) {
  if (!charge || !charge.clientId || charge.tipo !== 'mensalidade' || charge.isenta) return null;
  const indicado = clientById(charge.clientId);
  if (!indicado || !indicado.indicadoPor || indicado.indicacaoPremiada) return null;
  const indicador = clientById(indicado.indicadoPor);
  if (!indicador) return null;
  const jaPagouAntes = getCharges().some(ch =>
    ch.id !== charge.id && ch.clientId === indicado.id && ch.tipo === 'mensalidade' && !ch.isenta && ch.status === 'pago');
  if (jaPagouAntes) return null;

  saveClients(getClients().map(c => {
    if (c.id === indicador.id) {
      return { ...c, isencoesDisponiveis: (Number(c.isencoesDisponiveis) || 0) + 1, isencoesGanhas: (Number(c.isencoesGanhas) || 0) + 1 };
    }
    if (c.id === indicado.id) {
      return { ...c, indicacaoPremiada: true, indicacaoPremiadaEm: todayISO() };
    }
    return c;
  }));
  return indicador.nome;
}

// Troca uma mensalidade em aberto por isenta, gastando 1 isenção do cliente.
function isentarCobranca(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge || !charge.clientId) return;
  const cli = clientById(charge.clientId);
  if (!cli || (Number(cli.isencoesDisponiveis) || 0) < 1) { alert('Esse cliente não tem mensalidade isenta disponível.'); return; }
  if (!confirm(`Usar 1 mensalidade isenta de ${cli.nome} nesta cobrança (${formatCurrency(charge.valor)})? Ela vai ficar como paga, com valor zero.`)) return;
  saveCharges(getCharges().map(c => c.id !== chargeId ? c : {
    ...c, valorOriginal: Number(c.valor), valor: 0, status: 'pago', dataPagamento: todayISO(), isenta: true,
    descricao: c.descricao + ' (isenta por indicação)'
  }));
  saveClients(getClients().map(c => c.id !== cli.id ? c : {
    ...c, isencoesDisponiveis: Number(c.isencoesDisponiveis) - 1, isencoesUsadas: (Number(c.isencoesUsadas) || 0) + 1
  }));
  navigate(currentView);
}

// agrupa várias mudanças rápidas seguidas numa única escrita no Firestore
function queuePersist() {
  if (!_docRef) return;
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    _docRef.set({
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
    }, { merge: true }).catch(err => {
      console.error('Erro ao salvar no Firebase:', err);
      showSyncError();
    });
  }, 300);
}

function showSyncError() {
  let el = qs('#syncError');
  if (!el) {
    el = document.createElement('div');
    el.id = 'syncError';
    el.className = 'sync-banner';
    document.body.appendChild(el);
  }
  el.textContent = 'Não consegui salvar na nuvem agora. Confira sua internet — a última alteração pode não ter sido salva.';
  el.classList.add('show');
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => el.classList.remove('show'), 6000);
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
  // se o app ficar aberto na virada do mês, lança a nova mensalidade sozinho
  if (!_recorrenciaTimer) _recorrenciaTimer = setInterval(() => { gerarMensalidadesRecorrentes(); }, 60 * 60 * 1000);
  _docRef = db.collection('users').doc(donoUid).collection('app').doc('data');
  _unsubscribeSnapshot = _docRef.onSnapshot(snap => {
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
    if (currentDetailClientId && clientById(currentDetailClientId)) {
      renderClienteDetalhe(currentDetailClientId);
    } else {
      navigate(currentView);
    }
  }, err => {
    console.error('Erro ao sincronizar com o Firebase:', err);
    if (err.code === 'permission-denied') {
      const estavaVinculado = _syncTargetUid && _meuUid && _syncTargetUid !== _meuUid;
      if (estavaVinculado) {
        alert('Ainda não consigo acessar esses dados. Isso costuma acontecer quando o dono ainda não te adicionou como colaborador(a), ou quando as regras do Firestore ainda não foram atualizadas. O vínculo continua salvo — assim que isso for resolvido, é só recarregar a página que volta a funcionar sozinho. Por enquanto vou te mostrar seus próprios dados (vazios).');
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
  donoUid = donoUid.trim();
  if (!donoUid) { alert('Cole o UID da conta que você quer acompanhar.'); return; }
  if (donoUid === _meuUid) { alert('Esse é o seu próprio UID — não precisa vincular.'); return; }
  try {
    await db.collection('users').doc(_meuUid).collection('link').doc('dono').set({ donoUid });
    stopFirestoreSync();
    startFirestoreSync(donoUid);
    alert('Vinculado! Se os dados não aparecerem, confira se o dono já te adicionou como colaborador(a) nas Configurações dele.');
    navigate('config');
  } catch (err) {
    console.error(err);
    alert('Não consegui vincular agora: ' + err.message);
  }
}

async function desvincularConta(silencioso) {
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
  _docRef = null;
  _clients = []; _charges = []; _meetings = []; _servicos = []; _orcamentos = []; _contratos = []; _mensalidades = []; _colaboradores = []; _negociacoes = []; _tickets = []; _saidas = []; _settings = {};
  _orvyn = { clients: [], payments: [], expenses: [], transfers: [], settings: { partnerPercent: 50 } };
}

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
  iniciarMonitorBloqueios();
}

function showLockScreen() {
  qs('#app').classList.add('hidden');
  qs('#lockScreen').classList.remove('hidden');
  initLockScreen();
}

// ---------- MODAL genérico ----------
function openModal(html) {
  const root = qs('#modalRoot');
  root.innerHTML = `<div class="modal-backdrop" id="modalBackdrop"><div class="modal">${html}</div></div>`;
  qs('#modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });
}
function closeModal() { qs('#modalRoot').innerHTML = ''; }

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
  if (view === 'contratos') _contratosOrigemFiltro = options.origem || 'orvyn';
  applyDashboardValuesVisibility(view === 'dashboard' && _dashboardValuesHidden);
  qsa('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === (view === 'mensalidades' ? 'servicos' : view === 'recorrencias' ? 'cobrancas' : view)));
  const navAtivo = qs('.nav-btn.active');
  if (navAtivo && navAtivo.scrollIntoView) navAtivo.scrollIntoView({ block: 'nearest' });
  const renderers = {
    dashboard: renderDashboard,
    clientes: renderClientes,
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
    config: renderConfig
  };
  (renderers[view] || renderDashboard)();
  atualizarBadgesMenu();
}

function refreshBrandBar() {
  qs('#brandEmpresa').textContent = 'Dalton Neres | Developer';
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

// ---------- CALCULADORA ----------
let calc = { display: '0', prev: null, operator: null, waitingForOperand: false };

function calcParse(str) {
  const n = parseFloat(String(str).replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function calcFormatDisplay(str) {
  if (str === 'Erro') return 'Erro';
  // enquanto digita, só troca o ponto por vírgula (padrão BR), sem mexer no resto
  return String(str).replace('.', ',');
}

function calcCompute(a, b, op) {
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? NaN : a / b;
    default: return b;
  }
}

function calcRefresh() {
  const el = qs('#calcDisplay');
  if (el) el.textContent = calcFormatDisplay(calc.display);
  const opEl = qs('#calcPendente');
  if (opEl) {
    opEl.textContent = (calc.operator && calc.prev != null)
      ? `${calc.prev.toLocaleString('pt-BR', { maximumFractionDigits: 8 })} ${calc.operator}`
      : '';
  }
}

function calcInputDigit(d) {
  if (calc.display === 'Erro' || calc.waitingForOperand) {
    calc.display = d === ',' ? '0,' : d;
    calc.waitingForOperand = false;
  } else {
    calc.display = calc.display === '0' ? d : calc.display + d;
  }
  calcRefresh();
}

function calcInputDot() {
  if (calc.display === 'Erro' || calc.waitingForOperand) {
    calc.display = '0.';
    calc.waitingForOperand = false;
  } else if (!calc.display.includes('.')) {
    calc.display += '.';
  }
  calcRefresh();
}

function calcToggleSign() {
  if (calc.display === 'Erro') return;
  calc.display = calc.display.startsWith('-') ? calc.display.slice(1) : (calc.display === '0' ? '0' : '-' + calc.display);
  calcRefresh();
}

function calcPercent() {
  if (calc.display === 'Erro') return;
  const cur = calcParse(calc.display);
  if (calc.operator && calc.prev != null && (calc.operator === '+' || calc.operator === '-')) {
    calc.display = String(calc.prev * (cur / 100));
  } else {
    calc.display = String(cur / 100);
  }
  calc.waitingForOperand = false;
  calcRefresh();
}

function calcClear() {
  calc = { display: '0', prev: null, operator: null, waitingForOperand: false };
  calcRefresh();
}

function calcBackspace() {
  if (calc.display === 'Erro' || calc.waitingForOperand) { calcClear(); return; }
  calc.display = calc.display.length > 1 ? calc.display.slice(0, -1) : '0';
  calcRefresh();
}

function calcInputOperator(op) {
  if (calc.display === 'Erro') return;
  const cur = calcParse(calc.display);
  if (calc.operator && !calc.waitingForOperand) {
    const result = calcCompute(calc.prev, cur, calc.operator);
    calc.prev = result;
    calc.display = isFinite(result) ? String(result) : 'Erro';
  } else {
    calc.prev = cur;
  }
  calc.operator = op;
  calc.waitingForOperand = true;
  calcRefresh();
}

function calcEquals() {
  if (calc.operator == null || calc.prev == null) return;
  const cur = calcParse(calc.display);
  const result = calcCompute(calc.prev, cur, calc.operator);
  calc.display = isFinite(result) ? String(result) : 'Erro';
  calc.prev = null;
  calc.operator = null;
  calc.waitingForOperand = true;
  calcRefresh();
}

function calcHandleKey(key) {
  if (/^[0-9]$/.test(key)) return calcInputDigit(key);
  switch (key) {
    case ',': case '.': return calcInputDot();
    case '+': case '-': case '×': case '÷': return calcInputOperator(key);
    case '=': return calcEquals();
    case 'C': return calcClear();
    case '⌫': return calcBackspace();
    case '%': return calcPercent();
    case '±': return calcToggleSign();
  }
}

function renderCalculadora() {
  calc = { display: '0', prev: null, operator: null, waitingForOperand: false };

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Calculadora</div>
        <div class="view-desc">Contas rápidas, porcentagem, descontos e parcelas</div>
      </div>
    </div>

    <div class="calc-layout">
      <div class="calc-card">
        <div class="calc-pendente" id="calcPendente"></div>
        <div class="calc-display" id="calcDisplay">0</div>
        <div class="calc-grid">
          <button class="calc-btn calc-btn-fn" data-calc-key="C">C</button>
          <button class="calc-btn calc-btn-fn" data-calc-key="±">±</button>
          <button class="calc-btn calc-btn-fn" data-calc-key="%">%</button>
          <button class="calc-btn calc-btn-op" data-calc-key="÷">÷</button>

          <button class="calc-btn" data-calc-key="7">7</button>
          <button class="calc-btn" data-calc-key="8">8</button>
          <button class="calc-btn" data-calc-key="9">9</button>
          <button class="calc-btn calc-btn-op" data-calc-key="×">×</button>

          <button class="calc-btn" data-calc-key="4">4</button>
          <button class="calc-btn" data-calc-key="5">5</button>
          <button class="calc-btn" data-calc-key="6">6</button>
          <button class="calc-btn calc-btn-op" data-calc-key="-">−</button>

          <button class="calc-btn" data-calc-key="1">1</button>
          <button class="calc-btn" data-calc-key="2">2</button>
          <button class="calc-btn" data-calc-key="3">3</button>
          <button class="calc-btn calc-btn-op" data-calc-key="+">+</button>

          <button class="calc-btn calc-btn-zero" data-calc-key="0">0</button>
          <button class="calc-btn" data-calc-key=",">,</button>
          <button class="calc-btn calc-btn-eq" data-calc-key="=">=</button>
        </div>
      </div>

      <div class="quick-calc-col">
        <div class="section-title" style="font-size:15px;">Ferramentas rápidas</div>

        <div class="quick-calc-card">
          <div class="quick-calc-title">Porcentagem de um valor</div>
          <div class="field-row">
            <div class="field">
              <label class="field-label">Percentual (%)</label>
              <input class="input" id="qcPctA" type="number" step="any" placeholder="Ex: 10">
            </div>
            <div class="field">
              <label class="field-label">Valor</label>
              <input class="input" id="qcPctB" type="number" step="any" placeholder="Ex: 500">
            </div>
          </div>
          <div class="quick-calc-result" id="qcPctResultado">Resultado: —</div>
        </div>

        <div class="quick-calc-card">
          <div class="quick-calc-title">Acréscimo ou desconto</div>
          <div class="field-row">
            <div class="field">
              <label class="field-label">Valor base</label>
              <input class="input" id="qcAdBase" type="number" step="any" placeholder="Ex: 1000">
            </div>
            <div class="field">
              <label class="field-label">Percentual (%)</label>
              <input class="input" id="qcAdPct" type="number" step="any" placeholder="Ex: 15">
            </div>
            <div class="field">
              <label class="field-label">Tipo</label>
              <select class="input" id="qcAdTipo">
                <option value="acrescimo">Acréscimo (+)</option>
                <option value="desconto">Desconto (−)</option>
              </select>
            </div>
          </div>
          <div class="quick-calc-result" id="qcAdResultado">Resultado: —</div>
        </div>

        <div class="quick-calc-card">
          <div class="quick-calc-title">Qual % um valor representa</div>
          <div class="field-row">
            <div class="field">
              <label class="field-label">Parte</label>
              <input class="input" id="qcRepParte" type="number" step="any" placeholder="Ex: 150">
            </div>
            <div class="field">
              <label class="field-label">Total</label>
              <input class="input" id="qcRepTotal" type="number" step="any" placeholder="Ex: 1000">
            </div>
          </div>
          <div class="quick-calc-result" id="qcRepResultado">Resultado: —</div>
        </div>

        <div class="quick-calc-card">
          <div class="quick-calc-title">Dividir em parcelas</div>
          <div class="field-row">
            <div class="field">
              <label class="field-label">Valor total</label>
              <input class="input" id="qcParTotal" type="number" step="any" placeholder="Ex: 1200">
            </div>
            <div class="field">
              <label class="field-label">Nº de parcelas</label>
              <input class="input" id="qcParN" type="number" step="1" min="1" placeholder="Ex: 12">
            </div>
          </div>
          <div class="quick-calc-result" id="qcParResultado">Resultado: —</div>
        </div>
      </div>
    </div>
  `;

  qsa('[data-calc-key]').forEach(b => b.addEventListener('click', () => calcHandleKey(b.dataset.calcKey)));
  calcRefresh();

  const qcOn = (ids, fn) => ids.forEach(id => qs('#' + id).addEventListener('input', fn));

  qcOn(['qcPctA', 'qcPctB'], () => {
    const pct = parseFloat(qs('#qcPctA').value);
    const base = parseFloat(qs('#qcPctB').value);
    const out = qs('#qcPctResultado');
    if (isNaN(pct) || isNaN(base)) { out.textContent = 'Resultado: —'; return; }
    out.textContent = `Resultado: ${pct}% de ${formatCurrency(base)} = ${formatCurrency(base * pct / 100)}`;
  });

  qcOn(['qcAdBase', 'qcAdPct', 'qcAdTipo'], () => {
    const base = parseFloat(qs('#qcAdBase').value);
    const pct = parseFloat(qs('#qcAdPct').value);
    const tipo = qs('#qcAdTipo').value;
    const out = qs('#qcAdResultado');
    if (isNaN(base) || isNaN(pct)) { out.textContent = 'Resultado: —'; return; }
    const diferenca = base * pct / 100;
    const final = tipo === 'acrescimo' ? base + diferenca : base - diferenca;
    out.textContent = `Resultado: ${formatCurrency(base)} ${tipo === 'acrescimo' ? '+' : '−'} ${pct}% (${formatCurrency(diferenca)}) = ${formatCurrency(final)}`;
  });

  qcOn(['qcRepParte', 'qcRepTotal'], () => {
    const parte = parseFloat(qs('#qcRepParte').value);
    const total = parseFloat(qs('#qcRepTotal').value);
    const out = qs('#qcRepResultado');
    if (isNaN(parte) || isNaN(total) || total === 0) { out.textContent = 'Resultado: —'; return; }
    out.textContent = `Resultado: ${formatCurrency(parte)} é ${(parte / total * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% de ${formatCurrency(total)}`;
  });

  qcOn(['qcParTotal', 'qcParN'], () => {
    const total = parseFloat(qs('#qcParTotal').value);
    const n = parseInt(qs('#qcParN').value, 10);
    const out = qs('#qcParResultado');
    if (isNaN(total) || !n || n < 1) { out.textContent = 'Resultado: —'; return; }
    out.textContent = `Resultado: ${n}x de ${formatCurrency(total / n)}`;
  });
}

// ---------- DASHBOARD ----------
function renderDashboard() {
  const clients = getClients();
  const charges = getCharges();
  const meetings = getMeetings();
  const settings = getSettings();

  const mesAtual = todayISO().slice(0, 7);
  // "A receber" e a lista de cobranças em aberto contam só o que vence NESTE mês.
  // Atrasos de meses anteriores continuam visíveis no card "Atrasado".
  const abertasMes = charges.filter(c => chargeStatus(c) !== 'pago' && (c.vencimento || '').slice(0, 7) === mesAtual);
  const aReceber = abertasMes.reduce((sum, c) => sum + Number(c.valor), 0);
  const atrasado = charges.filter(c => chargeStatus(c) === 'atrasado')
    .reduce((sum, c) => sum + Number(c.valor), 0);
  const recebidoMes = charges.filter(c => c.status === 'pago' && (c.dataPagamento || '').slice(0, 7) === mesAtual)
    .reduce((sum, c) => sum + Number(c.valor), 0);

  const pendentes = abertasMes
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .slice(0, 8);

  const reunioesHoje = meetings.filter(m => m.data === todayISO() && m.status === 'agendada')
    .sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  const proximasReunioes = meetings.filter(m => m.status === 'agendada' && m.data >= todayISO())
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))
    .slice(0, 5);

  const aniversariantesHoje = clients.filter(c => daysUntilBirthday(c.dataNascimento) === 0);
  const contratosHoje = clients
    .map(c => ({ c, info: aniversarioContrato(c.clienteDesde) }))
    .filter(x => x.info && x.info.dias === 0);

  const nomeUsuario = getNomeSaudacao() ? `, ${escapeHtml(getNomeSaudacao())}` : '';
  const proximaReuniao = proximasReunioes[0] || null;

  const abertas = charges.filter(c => chargeStatus(c) !== 'pago');
  const nAtrasadas = abertas.filter(c => chargeStatus(c) === 'atrasado').length;
  const recorrenteMes = clients.filter(recorrenteAtivo).reduce((s, c) => s + (Number(c.valorPlano) || 0), 0);
  const nRecorrentes = clients.filter(recorrenteAtivo).length;
  const orcAndamento = getOrcamentos().filter(o => ['enviado', 'aguardando_retorno'].includes(o.status || 'nao_enviado'));
  const orcSemNovidade = orcAndamento.filter(o => daysUntil(o.atualizadoEm || o.criadoEm) <= -3).length;
  const nNegociacoes = getNegociacoes();
  const comissoesPendentes =
    nNegociacoes.filter(n => !n.contratacaoPaga).reduce((s, n) => s + comissaoContratacao(n), 0) +
    nNegociacoes.filter(n => Number(n.valorMensalidade) > 0 && !mensalidadeEstaPagaEsteMes(n)).reduce((s, n) => s + comissaoMensal(n), 0);

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">${getGreeting()}${nomeUsuario} 👋</div>
        <div class="view-desc">${formatDateLongPT()}</div>
      </div>
      <div class="tab-actions">
        <button class="btn btn-ghost btn-sm dashboard-privacy-toggle" id="toggleDashboardValues" type="button" aria-label="${_dashboardValuesHidden ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}" aria-pressed="${_dashboardValuesHidden}" title="${_dashboardValuesHidden ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}">${_dashboardValuesHidden ? '🙈' : '👁️'}</button>
        <button class="btn btn-primary btn-sm" id="qaCobranca">+ Cobrança</button>
        <button class="btn btn-ghost btn-sm" id="qaCliente">+ Cliente</button>
        <button class="btn btn-ghost btn-sm" id="qaReuniao">+ Reunião</button>
        <button class="btn btn-ghost btn-sm" id="qaOrcamento">+ Orçamento</button>
      </div>
    </div>

    ${blocoAvisosHoje()}

    ${aniversariantesHoje.length > 0 ? `
      <div class="today-banner birthday-banner">
        <strong>🎂 Aniversário hoje:</strong>
        ${aniversariantesHoje.map(c => `<span class="today-item"><a href="#" data-view-client="${c.id}">${escapeHtml(c.nome)}</a></span>`).join('')}
      </div>
    ` : ''}

    ${contratosHoje.length > 0 ? `
      <div class="today-banner contract-banner">
        <strong>🎉 Aniversário de contrato hoje:</strong>
        ${contratosHoje.map(x => `<span class="today-item"><a href="#" data-view-client="${x.c.id}">${escapeHtml(x.c.nome)} — ${x.info.anos} ano${x.info.anos > 1 ? 's' : ''}</a></span>`).join('')}
      </div>
    ` : ''}

    ${reunioesHoje.length > 0 ? `
      <div class="today-banner">
        <strong>Você tem ${reunioesHoje.length} reunião${reunioesHoje.length > 1 ? 'ões' : ''} hoje:</strong>
        ${reunioesHoje.map(m => {
          const cli = m.clientId ? clientById(m.clientId) : null;
          return `<span class="today-item">${m.hora ? m.hora + ' — ' : ''}${escapeHtml(m.titulo)}${cli ? ' (' + escapeHtml(cli.nome) + ')' : ''}</span>`;
        }).join('')}
      </div>
    ` : (proximaReuniao ? `
      <div class="countdown-banner">
        <div class="countdown-number">${daysUntil(proximaReuniao.data)}</div>
        <div class="countdown-text">
          <strong>${meetingCountdownLabel(proximaReuniao.data)}</strong> para sua próxima reunião
          <div class="countdown-sub">${escapeHtml(proximaReuniao.titulo)}${proximaReuniao.clientId && clientById(proximaReuniao.clientId) ? ' · ' + escapeHtml(clientById(proximaReuniao.clientId).nome) : ''} — ${formatDateBR(proximaReuniao.data)}${proximaReuniao.hora ? ' às ' + proximaReuniao.hora : ''}</div>
        </div>
      </div>
    ` : '')}

    <div class="cards-grid">
      <div class="stat-card stat-link" data-go="cobrancas">
        <div class="stat-label">A receber</div>
        <div class="stat-value dashboard-money-value">${formatCurrency(aReceber)}</div>
        <div class="stat-sub">${abertasMes.length} cobrança${abertasMes.length === 1 ? '' : 's'} em aberto · ${mesAnoLabel(mesAtual)}</div>
      </div>
      <div class="stat-card stat-link" data-go="cobrancas">
        <div class="stat-label">Recebido no mês</div>
        <div class="stat-value emerald dashboard-money-value">${formatCurrency(recebidoMes)}</div>
        <div class="stat-sub">${mesAnoLabel(mesAtual)}</div>
      </div>
      <div class="stat-card stat-link" data-go="cobrancas">
        <div class="stat-label">Atrasado</div>
        <div class="stat-value brick dashboard-money-value">${formatCurrency(atrasado)}</div>
        <div class="stat-sub">${nAtrasadas === 0 ? 'nada atrasado 👏' : nAtrasadas + ' cobrança' + (nAtrasadas === 1 ? '' : 's')}</div>
      </div>
      <div class="stat-card stat-link" data-go="clientes">
        <div class="stat-label">Recorrente / mês</div>
        <div class="stat-value dashboard-money-value">${formatCurrency(recorrenteMes)}</div>
        <div class="stat-sub">${nRecorrentes} de ${clients.length} cliente${clients.length === 1 ? '' : 's'}</div>
      </div>
    </div>

    <div class="dashboard-split">
      <div>
        <div class="section-title section-title-row"><span>Cobranças em aberto · ${mesAnoLabel(mesAtual)}</span><a href="#" class="section-link" data-go="cobrancas">ver todas →</a></div>
        ${renderChargeLedger(pendentes, { compact: true })}
      </div>
      <div>
        <div class="section-title section-title-row"><span>Próximas reuniões</span><a href="#" class="section-link" data-go="agenda">abrir agenda →</a></div>
        ${proximasReunioes.length === 0 ? emptyState('Nada marcado', 'Sua agenda está livre por enquanto.') : `
          <div class="ledger">
            ${proximasReunioes.map(m => {
              const cli = m.clientId ? clientById(m.clientId) : null;
              return `
              <div class="ledger-row">
                <div class="ledger-main">
                  <div class="ledger-title">${escapeHtml(m.titulo)}</div>
                  <div class="ledger-sub">${formatDateBR(m.data)}${m.hora ? ' às ' + m.hora : ''}${cli ? ' · ' + escapeHtml(cli.nome) : ''}</div>
                </div>
                <span class="stamp-badge stamp-pendente">${meetingCountdownLabel(m.data)}</span>
              </div>`;
            }).join('')}
          </div>
        `}
      </div>
    </div>

    ${(orcAndamento.length > 0 || comissoesPendentes > 0) ? `
      <div class="section-title" style="margin-top:30px;">De olho</div>
      <div class="cards-grid cards-grid-3 cards-grid-tight">
        ${orcAndamento.length > 0 ? `
        <div class="stat-card stat-link" data-go-orc="1">
          <div class="stat-label">Orçamentos esperando resposta</div>
          <div class="stat-value amber">${orcAndamento.length}</div>
          <div class="stat-sub">${orcSemNovidade > 0 ? `🔔 ${orcSemNovidade} sem novidade há 3+ dias` : 'todos recentes'}</div>
        </div>` : ''}
        ${comissoesPendentes > 0 ? `
        <div class="stat-card stat-link" data-go="negociacoes">
          <div class="stat-label">Comissões a pagar (parcerias)</div>
          <div class="stat-value brick dashboard-money-value">${formatCurrency(comissoesPendentes)}</div>
          <div class="stat-sub">contratação + mensalidades do mês</div>
        </div>` : ''}
      </div>
    ` : ''}
  `;

  applyDashboardValuesVisibility(_dashboardValuesHidden);
  bindChargeActions();
  bindAvisosHoje();
  qsa('[data-view-client]').forEach(a => a.onclick = (e) => { e.preventDefault(); renderClienteDetalhe(a.dataset.viewClient); });
  qsa('[data-go-orc]').forEach(el => el.onclick = () => { _servicosTab = 'orcamentos'; navigate('servicos'); });
  qsa('[data-go]').forEach(el => el.onclick = (e) => { e.preventDefault(); navigate(el.dataset.go); });
  qs('#qaCobranca').onclick = () => openChargeModal();
  qs('#qaCliente').onclick = () => openClientModal();
  qs('#qaReuniao').onclick = () => openMeetingModal(null, null, () => renderDashboard());
  qs('#qaOrcamento').onclick = () => { _servicosTab = 'orcamentos'; navigate('servicos'); };
  qs('#toggleDashboardValues').onclick = () => {
    _dashboardValuesHidden = !_dashboardValuesHidden;
    localStorage.setItem('ca_hide_dashboard_values', String(_dashboardValuesHidden));
    applyDashboardValuesVisibility(_dashboardValuesHidden);
    const button = qs('#toggleDashboardValues');
    const label = _dashboardValuesHidden ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros';
    button.textContent = _dashboardValuesHidden ? '🙈' : '👁️';
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(_dashboardValuesHidden));
  };
}

// ---------- CLIENTES ----------
let _clientesFiltro = { busca: '', status: 'todos', ordem: 'nome', origem: 'todos' };

function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function iniciaisNome(nome) {
  const p = String(nome || '?').trim().split(/\s+/).filter(Boolean);
  return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

function renderClientes() {
  const clients = getClients();
  const charges = getCharges();

  const aberto = {};
  const atrasados = new Set();
  charges.forEach(ch => {
    if (!ch.clientId || chargeStatus(ch) === 'pago') return;
    aberto[ch.clientId] = (aberto[ch.clientId] || 0) + Number(ch.valor || 0);
    if (chargeStatus(ch) === 'atrasado') atrasados.add(ch.clientId);
  });
  const nComAberto = clients.filter(c => aberto[c.id] > 0).length;
  const nRecorrentes = clients.filter(recorrenteAtivo).length;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Clientes</div>
        <div class="view-desc">Quem você atende e cobra</div>
      </div>
      <button class="btn btn-primary" id="btnNovoCliente">+ Novo cliente</button>
    </div>

    ${clients.length === 0 ? emptyState('Nenhum cliente ainda', 'Cadastre o primeiro cliente para começar a lançar cobranças.') : `
      <div class="cards-grid">
        <div class="stat-card">
          <div class="stat-label">Clientes</div>
          <div class="stat-value">${clients.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Em dia</div>
          <div class="stat-value emerald">${clients.length - nComAberto}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Com valor em aberto</div>
          <div class="stat-value brick">${nComAberto}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Mensalidade automática</div>
          <div class="stat-value">${nRecorrentes}</div>
        </div>
      </div>

      <div class="filter-bar">
        <input class="input filter-search" id="cliBusca" type="search" placeholder="🔍 Buscar por nome, telefone, e-mail ou cidade" value="${escapeHtml(_clientesFiltro.busca)}">
        <select class="input filter-select" id="cliStatus">
          <option value="todos" ${_clientesFiltro.status === 'todos' ? 'selected' : ''}>Todos</option>
          <option value="aberto" ${_clientesFiltro.status === 'aberto' ? 'selected' : ''}>Com valor em aberto</option>
          <option value="atrasado" ${_clientesFiltro.status === 'atrasado' ? 'selected' : ''}>Com atraso</option>
          <option value="emdia" ${_clientesFiltro.status === 'emdia' ? 'selected' : ''}>Em dia</option>
          <option value="recorrente" ${_clientesFiltro.status === 'recorrente' ? 'selected' : ''}>Mensalidade automática</option>
          <option value="suspenso" ${_clientesFiltro.status === 'suspenso' ? 'selected' : ''}>Suspensos</option>
        </select>
        <select class="input filter-select" id="cliOrigem">
          <option value="todos" ${_clientesFiltro.origem === 'todos' ? 'selected' : ''}>Todas as carteiras</option>
          <option value="pessoal" ${_clientesFiltro.origem === 'pessoal' ? 'selected' : ''}>Dalton Neres Developer</option>
          <option value="orvyn" ${_clientesFiltro.origem === 'orvyn' ? 'selected' : ''}>ORVYN</option>
        </select>
        <select class="input filter-select" id="cliOrdem">
          <option value="nome" ${_clientesFiltro.ordem === 'nome' ? 'selected' : ''}>Ordem: nome (A–Z)</option>
          <option value="aberto" ${_clientesFiltro.ordem === 'aberto' ? 'selected' : ''}>Ordem: maior valor em aberto</option>
        </select>
      </div>

      <div id="clientesLista"></div>
    `}
  `;

  qs('#btnNovoCliente').onclick = () => openClientModal();
  if (clients.length === 0) return;

  function pintarLista() {
    const termo = semAcento(_clientesFiltro.busca.trim());
    let lista = clients.filter(c => {
      if (_clientesFiltro.origem === 'orvyn' && c.origem !== 'orvyn') return false;
      if (_clientesFiltro.origem === 'pessoal' && c.origem === 'orvyn') return false;
      if (termo) {
        const alvo = semAcento([c.nome, c.telefone, c.email, c.cidade, c.plano].join(' '));
        if (!alvo.includes(termo)) return false;
      }
      const v = aberto[c.id] || 0;
      switch (_clientesFiltro.status) {
        case 'aberto': return v > 0;
        case 'atrasado': return atrasados.has(c.id);
        case 'emdia': return v === 0;
        case 'recorrente': return recorrenteAtivo(c);
        case 'suspenso': return clienteSuspenso(c);
        default: return true;
      }
    });
    lista = lista.slice().sort((a, b) => _clientesFiltro.ordem === 'aberto'
      ? ((aberto[b.id] || 0) - (aberto[a.id] || 0)) || a.nome.localeCompare(b.nome, 'pt-BR')
      : a.nome.localeCompare(b.nome, 'pt-BR'));

    qs('#clientesLista').innerHTML = lista.length === 0
      ? emptyState('Nenhum cliente encontrado', 'Tente outra busca ou mude o filtro.')
      : `
      <div class="ledger">
        ${lista.map(c => {
          const v = aberto[c.id] || 0;
          const contato = [c.telefone, c.email, c.cidade].filter(Boolean).map(escapeHtml).join(' · ') || 'sem contato';
          return `
          <div class="ledger-row client-row client-row-click" data-row-client="${c.id}">
            <div class="client-avatar">${escapeHtml(iniciaisNome(c.nome))}</div>
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}${c.origem === 'orvyn' ? ' <span class="orvyn-client-tag">ORVYN</span>' : ''}${c.plano ? ` <span class="avulso-tag">${escapeHtml(c.plano)}</span>` : ''}</div>
              <div class="ledger-sub">${contato}</div>
            </div>
            <div class="client-status">
              ${clienteSuspenso(c) ? `<span class="stamp-badge stamp-pausado">⏸ Suspenso</span>` : c.recorrente ? `<span class="stamp-badge stamp-pausado">🔁 dia ${diaVencimentoValido(c.diaVencimento)}</span>` : ''}
              ${v > 0
                ? `<span class="stamp-badge ${atrasados.has(c.id) ? 'stamp-atrasado' : 'stamp-pendente'}">${formatCurrency(v)} em aberto</span>`
                : `<span class="stamp-badge stamp-pago">Em dia</span>`}
            </div>
            <div class="ledger-actions">
              <button class="btn btn-primary btn-sm" data-view-client="${c.id}">Ver</button>
              <button class="btn btn-ghost btn-sm" data-edit-client="${c.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-client="${c.id}">Excluir</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="view-desc" style="margin-top:10px;">${lista.length} de ${clients.length} cliente${clients.length > 1 ? 's' : ''}</div>
    `;

    qsa('[data-view-client]').forEach(b => b.onclick = (e) => { e.stopPropagation(); renderClienteDetalhe(b.dataset.viewClient); });
    qsa('[data-edit-client]').forEach(b => b.onclick = (e) => { e.stopPropagation(); openClientModal(b.dataset.editClient); });
    qsa('[data-del-client]').forEach(b => b.onclick = (e) => {
      e.stopPropagation();
      const id = b.dataset.delClient;
      const temCobranca = getCharges().some(ch => ch.clientId === id);
      const msg = temCobranca
        ? 'Este cliente tem cobranças lançadas. Excluir o cliente também vai apagar as cobranças dele. Confirma?'
        : 'Excluir este cliente?';
      if (confirm(msg)) {
        saveClients(getClients().filter(c => c.id !== id));
        saveCharges(getCharges().filter(ch => ch.clientId !== id));
        renderClientes();
      }
    });
    qsa('[data-row-client]').forEach(row => row.onclick = () => renderClienteDetalhe(row.dataset.rowClient));
  }

  qs('#cliBusca').oninput = (e) => { _clientesFiltro.busca = e.target.value; pintarLista(); };
  qs('#cliStatus').onchange = (e) => { _clientesFiltro.status = e.target.value; pintarLista(); };
  qs('#cliOrigem').onchange = (e) => { _clientesFiltro.origem = e.target.value; pintarLista(); };
  qs('#cliOrdem').onchange = (e) => { _clientesFiltro.ordem = e.target.value; pintarLista(); };
  pintarLista();
}

function openClientModal(id, onSaved) {
  const editing = id ? clientById(id) : null;
  const outrosClientes = getClients().filter(c => !editing || c.id !== editing.id);

  openModal(`
    <div class="modal-title">${editing ? 'Editar cliente' : 'Novo cliente'}</div>
    <form id="clientForm">
      <div class="field"><label class="field-label">Carteira / origem</label><select class="input" id="cOrigem"><option value="pessoal" ${editing?.origem !== 'orvyn' ? 'selected' : ''}>Dalton Neres Developer</option><option value="orvyn" ${editing?.origem === 'orvyn' ? 'selected' : ''}>ORVYN</option></select><div class="view-desc" style="margin-top:5px;">Clientes, projetos e contratos ficam nesta carteira. O Studio acompanha o financeiro dos clientes ORVYN.</div></div>
      <div class="field">
        <label class="field-label">Nome</label>
        <input class="input" id="cNome" required value="${editing ? escapeHtml(editing.nome) : ''}">
      </div>
      <div class="field">
        <label class="field-label">WhatsApp (com DDD e código do país)</label>
        <input class="input" id="cTelefone" placeholder="Ex: 55 45 99999-8888" required value="${editing ? escapeHtml(editing.telefone) : ''}">
      </div>
      <div class="field">
        <label class="field-label">E-mail (opcional)</label>
        <input class="input" type="email" id="cEmail" value="${editing ? escapeHtml(editing.email || '') : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Tipo</label>
          <select class="input" id="cTipo">
            <option value="pf" ${editing && editing.tipo === 'pf' ? 'selected' : ''}>Pessoa física</option>
            <option value="pj" ${editing && editing.tipo === 'pj' ? 'selected' : ''}>Pessoa jurídica</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">CPF / CNPJ (opcional)</label>
          <input class="input" id="cDocumento" placeholder="Só números" value="${editing ? escapeHtml(formatDocumento(editing.documento || '')) : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Cidade / UF (opcional)</label>
          <input class="input" id="cCidade" placeholder="Ex: Salto do Lontra/PR" value="${editing ? escapeHtml(editing.cidade || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Cliente desde</label>
          <input class="input" type="date" id="cDesde" value="${editing ? (editing.clienteDesde || '') : todayISO()}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Endereço (opcional)</label>
        <input class="input" id="cEndereco" placeholder="Rua, número, bairro" value="${editing ? escapeHtml(editing.endereco || '') : ''}">
      </div>
      <div class="field">
        <label class="field-label">Pasta de documentos (link, opcional)</label>
        <input class="input" type="url" id="cPasta" placeholder="Ex: link do Google Drive, Dropbox..." value="${editing ? escapeHtml(editing.pastaDocumentos || '') : ''}">
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field-label">Data de nascimento (opcional)</label>
          <input class="input" type="date" id="cNascimento" value="${editing ? (editing.dataNascimento || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Contato de emergência — nome (opcional)</label>
          <input class="input" id="cEmergenciaNome" value="${editing ? escapeHtml(editing.emergenciaNome || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Contato de emergência — telefone (opcional)</label>
          <input class="input" id="cEmergenciaTelefone" placeholder="Com DDD" value="${editing ? escapeHtml(editing.emergenciaTelefone || '') : ''}">
        </div>
      </div>

      <div class="field">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer;">
          <input type="checkbox" id="cUsaSistema" ${editing ? (clienteUsaSistema(editing) ? 'checked' : '') : ''}>
          <span>🖥️ Cliente usa sistema (se não pagar, o sistema é bloqueado)</span>
        </label>
        <div class="view-desc" style="margin-top:4px;">Só quem usa sistema recebe o aviso de bloqueio na mensagem de cobrança.</div>
      </div>
      <div class="field">
        <label class="field-label">Plano contratado</label>
        <select class="input" id="cPlanoId">
          <option value="">— nenhum —</option>
          ${getMensalidades().map(p => `<option value="${p.id}" ${editing && editing.planoId === p.id ? 'selected' : ''}>${p.nome} — ${formatCurrency(p.valor)}/mês</option>`).join('')}
          <option value="personalizado" ${editing && editing.planoId === 'personalizado' ? 'selected' : ''}>Personalizado</option>
        </select>
      </div>
      <div class="field-row" id="cPlanoPersonalizadoRow" style="${editing && editing.planoId === 'personalizado' ? '' : 'display:none;'}">
        <div class="field">
          <label class="field-label">Nome do plano personalizado</label>
          <input class="input" id="cPlanoPersonalizado" value="${editing && editing.planoId === 'personalizado' ? escapeHtml(editing.plano || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor do plano (R$/mês)</label>
          <input class="input" type="number" min="0" step="0.01" id="cValorPlano" value="${editing && editing.valorPlano != null ? editing.valorPlano : ''}">
        </div>
      </div>

      <div class="field">
        <label class="field-label">Cobrança</label>
        <select class="input" id="cTipoCobranca">
          <option value="unitaria" ${editing && editing.cobrancaDividida ? '' : 'selected'}>Unitária (um só responsável)</option>
          <option value="dividida" ${editing && editing.cobrancaDividida ? 'selected' : ''}>Dividida (duas pessoas dividem o valor)</option>
        </select>
      </div>
      <div id="cDivisaoRow" style="${editing && editing.cobrancaDividida ? '' : 'display:none;'}">
        <div class="field-row">
          <div class="field">
            <label class="field-label">Nome da 1ª pessoa</label>
            <input class="input" id="cDivNome1" value="${editing && editing.divisao ? escapeHtml(editing.divisao.nome1 || '') : ''}">
          </div>
          <div class="field">
            <label class="field-label">Parte da 1ª (%)</label>
            <input class="input" type="number" min="1" max="99" step="0.01" id="cDivPct1" value="${editing && editing.divisao && editing.divisao.pct1 != null ? editing.divisao.pct1 : 50}">
          </div>
        </div>
        <div class="field">
          <label class="field-label">Nome da 2ª pessoa (fica com o restante)</label>
          <input class="input" id="cDivNome2" value="${editing && editing.divisao ? escapeHtml(editing.divisao.nome2 || '') : ''}">
          <div class="view-desc" style="margin-top:4px;">A mensagem sai igual, só com a parte de cada uma discriminada abaixo do valor.</div>
        </div>
      </div>

      <div class="field">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer;">
          <input type="checkbox" id="cRecorrente" ${editing && editing.recorrente ? 'checked' : ''}>
          <span>🔁 Lançar a mensalidade automaticamente todo mês</span>
        </label>
      </div>
      <div class="field-row" id="cRecorrenciaRow" style="${editing && editing.recorrente ? '' : 'display:none;'}">
        <div class="field">
          <label class="field-label">Dia do vencimento (1 a 28)</label>
          <input class="input" type="number" min="1" max="28" id="cDiaVenc" value="${editing && editing.diaVencimento ? editing.diaVencimento : 5}">
        </div>
        <div class="field">
          <label class="field-label">Começar a lançar em</label>
          <input class="input" type="month" id="cRecInicio" value="${editing && editing.recorrenciaInicio ? editing.recorrenciaInicio : todayISO().slice(0, 7)}">
        </div>
      </div>

      <div class="field" id="cFormaRecRow" style="${editing && editing.recorrente ? '' : 'display:none;'}">
        <label class="field-label">Como este cliente paga a mensalidade</label>
        <select class="input" id="cFormaRec">
          <option value="pix" ${formaRecorrenciaDoCliente(editing) === 'pix' ? 'selected' : ''}>Pix (chave principal)</option>
          <option value="boleto" ${formaRecorrenciaDoCliente(editing) === 'boleto' ? 'selected' : ''}>Boleto (eu gero e anexo a cada mês)</option>
          <option value="cartao" ${formaRecorrenciaDoCliente(editing) === 'cartao' ? 'selected' : ''}>Cartão (link de pagamento a cada mês)</option>
        </select>
        <div class="view-desc" style="margin-top:4px;">Boleto e cartão: a mensalidade é lançada sozinha, mas fica marcada como "falta boleto/link" até você anexar. Aí a mensagem sai com os dados certos.</div>
      </div>

      <div class="field">
        <label class="field-label">Indicado por (opcional)</label>
        <select class="input" id="cIndicadoPor">
          <option value="">— ninguém / indicação externa —</option>
          ${outrosClientes.map(c => `<option value="${c.id}" ${editing && editing.indicadoPor === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-label">Ou nome de quem indicou (se não for um cliente cadastrado)</label>
        <input class="input" id="cIndicadoPorTexto" placeholder="Ex: indicação de um amigo" value="${editing ? escapeHtml(editing.indicadoPorTexto || '') : ''}">
      </div>

      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="cObs" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.obs || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelClient">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="clientSubmit">${editing ? 'Salvar' : 'Cadastrar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelClient').onclick = closeModal;

  qs('#cTelefone').addEventListener('input', e => { e.target.value = formatTelefoneBR(e.target.value); });
  qs('#cEmergenciaTelefone').addEventListener('input', e => { e.target.value = formatTelefoneBR(e.target.value); });
  qs('#cDocumento').addEventListener('input', e => { e.target.value = formatDocumento(onlyDigits(e.target.value).slice(0, 14)); });
  qs('#cTipo').onchange = () => {
    const tipo = qs('#cTipo').value;
    const doc = qs('#cDocumento');
    doc.placeholder = tipo === 'pj' ? '00.000.000/0000-00' : '000.000.000-00';
    doc.value = formatDocumento(onlyDigits(doc.value).slice(0, tipo === 'pj' ? 14 : 11));
  };
  qs('#cTipo').dispatchEvent(new Event('change'));

  qs('#cPlanoId').onchange = () => {
    const id = qs('#cPlanoId').value;
    qs('#cPlanoPersonalizadoRow').style.display = id === 'personalizado' ? '' : 'none';
    const plano = planoById(id);
    if (plano) qs('#cValorPlano').value = plano.valor;
  };
  const atualizarRecVisivel = () => {
    const rec = qs('#cRecorrente').checked;
    qs('#cRecorrenciaRow').style.display = rec ? '' : 'none';
    qs('#cFormaRecRow').style.display = rec ? '' : 'none';
  };
  qs('#cRecorrente').onchange = atualizarRecVisivel;
  qs('#cTipoCobranca').onchange = () => {
    qs('#cDivisaoRow').style.display = qs('#cTipoCobranca').value === 'dividida' ? '' : 'none';
  };
  qs('#cFormaRec').onchange = atualizarRecVisivel;
  qs('#clientForm').onsubmit = (e) => {
    e.preventDefault();

    const nome = qs('#cNome').value.trim();
    if (nome.length < 2) {
      alert('Digite o nome completo do cliente.');
      return;
    }

    const telefoneDigits = onlyDigits(qs('#cTelefone').value);
    if (telefoneDigits.length !== 10 && telefoneDigits.length !== 11) {
      alert('Confira o telefone: informe DDD + número (ex.: (45) 99999-8888).');
      return;
    }

    const emailVal = qs('#cEmail').value.trim();
    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      alert('Esse e-mail não parece válido. Confira ou deixe em branco.');
      return;
    }

    const documentoDigits = onlyDigits(qs('#cDocumento').value);
    const tipoCliente = qs('#cTipo').value;
    if (documentoDigits && !documentoValido(documentoDigits, tipoCliente)) {
      alert(tipoCliente === 'pj' ? 'Informe um CNPJ válido.' : 'Informe um CPF válido.');
      return;
    }

    let pastaDocumentos = qs('#cPasta').value.trim();
    if (pastaDocumentos && !/^https?:\/\//i.test(pastaDocumentos)) {
      pastaDocumentos = 'https://' + pastaDocumentos;
    }

    const planoId = qs('#cPlanoId').value;
    let planoNome = '';
    if (planoId === 'personalizado') {
      planoNome = qs('#cPlanoPersonalizado').value.trim();
      if (!planoNome) {
        alert('Digite o nome do plano personalizado.');
        return;
      }
    } else if (planoId) {
      planoNome = planoById(planoId).nome;
    }

    const valorPlanoRaw = qs('#cValorPlano').value;
    if (valorPlanoRaw !== '' && Number(valorPlanoRaw) < 0) {
      alert('O valor do plano não pode ser negativo.');
      return;
    }

    const recorrente = qs('#cRecorrente').checked;
    if (recorrente && !(Number(valorPlanoRaw) > 0)) {
      alert('Pra lançar a mensalidade todo mês, informe o valor do plano (R$/mês).');
      return;
    }

    const indicadoPor = qs('#cIndicadoPor').value;
    if (editing && indicadoPor === editing.id) {
      alert('Um cliente não pode ser indicado por ele mesmo.');
      return;
    }

    const divididaCli = qs('#cTipoCobranca').value === 'dividida';
    const divNome1 = qs('#cDivNome1').value.trim();
    const divNome2 = qs('#cDivNome2').value.trim();
    const divPct1 = Number(qs('#cDivPct1').value);
    if (divididaCli) {
      if (!divNome1 || !divNome2) { alert('Informe o nome das duas pessoas que dividem a cobrança.'); return; }
      if (!(divPct1 > 0 && divPct1 < 100)) { alert('A parte da 1ª pessoa deve ficar entre 0% e 100%.'); return; }
    }

    const clients = getClients();
    const extra = {
      origem: qs('#cOrigem').value === 'orvyn' ? 'orvyn' : 'pessoal',
      tipo: tipoCliente,
      documento: documentoDigits,
      cidade: qs('#cCidade').value.trim(),
      endereco: qs('#cEndereco').value.trim(),
      pastaDocumentos,
      dataNascimento: qs('#cNascimento').value || null,
      emergenciaNome: qs('#cEmergenciaNome').value.trim(),
      emergenciaTelefone: onlyDigits(qs('#cEmergenciaTelefone').value) || null,
      clienteDesde: qs('#cDesde').value || null,
      planoId: planoId || null,
      plano: planoNome,
      valorPlano: valorPlanoRaw === '' ? null : Number(valorPlanoRaw),
      indicadoPor: indicadoPor || null,
      indicadoPorTexto: qs('#cIndicadoPorTexto').value.trim(),
      recorrente,
      diaVencimento: diaVencimentoValido(qs('#cDiaVenc').value),
      recorrenciaInicio: qs('#cRecInicio').value || todayISO().slice(0, 7),
      usaSistema: qs('#cUsaSistema').checked,
      formaPagamentoRecorrente: qs('#cFormaRec').value,
      cobrancaDividida: divididaCli,
      divisao: divididaCli ? { nome1: divNome1, nome2: divNome2, pct1: divPct1 } : null
    };
    if (editing) {
      const idx = clients.findIndex(c => c.id === editing.id);
      clients[idx] = { ...editing, nome, telefone: telefoneDigits, email: emailVal, obs: qs('#cObs').value.trim(), ...extra };
    } else {
      clients.push({ id: uid(), nome, telefone: telefoneDigits, email: emailVal, obs: qs('#cObs').value.trim(), projetos: [], ...extra });
    }
    saveClients(clients);
    closeModal();
    if (onSaved) onSaved(); else renderClientes();
  };
}

// ---------- DETALHE DO CLIENTE (dados + projetos + cobranças + reuniões) ----------
function renderClienteDetalhe(clientId) {
  const client = clientById(clientId);
  if (!client) { navigate('clientes'); return; }
  currentDetailClientId = clientId;
  if (!client.projetos) client.projetos = [];

  const charges = getCharges().filter(c => c.clientId === clientId).sort((a, b) => b.vencimento.localeCompare(a.vencimento));
  const meetings = getMeetings().filter(m => m.clientId === clientId).sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));

  const statusLabel = { andamento: 'Em andamento', concluido: 'Concluído', pausado: 'Pausado' };
  const statusClass = { andamento: 'stamp-pendente', concluido: 'stamp-pago', pausado: 'stamp-pausado' };

  const settings = getSettings();
  const indicadorNome = client.indicadoPor
    ? (clientById(client.indicadoPor) ? clientById(client.indicadoPor).nome : 'Cliente removido')
    : (client.indicadoPorTexto || '—');
  const indicados = getClients().filter(c => c.indicadoPor === client.id);
  const descontoPorIndicacao = Number(settings.valorDescontoIndicacao) || 0;
  const descontoTotal = indicados.length * descontoPorIndicacao;

  qs('#main').innerHTML = `
    <button class="btn btn-ghost btn-sm" id="btnVoltarClientes" style="margin-bottom:18px;">← Voltar para clientes</button>

    <div class="view-header">
      <div>
        <div class="view-title">${escapeHtml(client.nome)}</div>
        <div class="view-desc">
          ${escapeHtml(client.telefone)} ${client.email ? '· ' + escapeHtml(client.email) : ''}
          ${client.tipo ? '· ' + (client.tipo === 'pj' ? 'Pessoa jurídica' : 'Pessoa física') : ''}
          ${client.documento ? '· ' + escapeHtml(formatDocumento(client.documento)) : ''}
        </div>
        <div class="view-desc">
          ${client.cidade ? escapeHtml(client.cidade) : ''}${client.endereco ? (client.cidade ? ' · ' : '') + escapeHtml(client.endereco) : ''}
          ${client.clienteDesde ? (client.cidade || client.endereco ? ' · ' : '') + 'Cliente desde ' + formatDateBR(client.clienteDesde) : ''}
        </div>
        <div class="view-desc">
          ${client.dataNascimento ? '🎂 ' + formatDataAniversario(client.dataNascimento) : ''}
          ${client.emergenciaNome ? (client.dataNascimento ? ' · ' : '') + '🆘 ' + escapeHtml(client.emergenciaNome) + (client.emergenciaTelefone ? ' (' + escapeHtml(client.emergenciaTelefone) + ')' : '') : ''}
        </div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${client.pastaDocumentos ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(client.pastaDocumentos)}" target="_blank" rel="noopener">📁 Pasta de documentos</a>` : ''}
        ${client.dataNascimento ? `<button class="btn btn-whatsapp btn-sm" id="btnFelicitar">🎉 Enviar felicitações</button>` : ''}
        <button class="btn btn-ghost btn-sm" id="btnEditarNoDetalhe">Editar dados</button>
        <button class="btn ${clienteSuspenso(client) ? 'btn-primary' : 'btn-ghost'} btn-sm" id="btnSuspensao">${clienteSuspenso(client) ? '▶ Reativar cliente' : '⏸ Suspender cliente'}</button>
        <button class="btn btn-primary btn-sm" id="btnNovaReuniaoDetalhe">+ Reunião</button>
      </div>
    </div>

    ${clienteSuspenso(client) ? `<div class="stat-card" style="margin:0 0 22px;"><span class="stamp-badge stamp-pausado">⏸ Suspenso desde ${formatDateBR(suspensaoAtual(client).inicio)}</span><div class="view-desc" style="margin-top:6px;">${suspensaoAtual(client).motivo ? escapeHtml(suspensaoAtual(client).motivo) + ' · ' : ''}Nenhuma mensalidade nova é lançada. Use "Reativar cliente" quando ele voltar.</div></div>` : ''}

    ${client.obs ? `<p class="view-desc" style="margin:-14px 0 22px;">${escapeHtml(client.obs)}</p>` : ''}

    <div class="section-title">Plano e indicações</div>
    <div class="cards-grid cards-grid-3" style="margin-bottom:16px;">
      <div class="stat-card">
        <div class="stat-label">Plano</div>
        <div class="stat-value" style="font-size:16px;">${client.plano ? escapeHtml(client.plano) : '—'}</div>
        ${client.valorPlano != null ? `<div class="view-desc" style="margin-top:4px;">${formatCurrency(client.valorPlano)}/mês</div>` : ''}
        ${client.cobrancaDividida && client.divisao ? `<div class="view-desc" style="margin-top:4px;">👥 Cobrança dividida: ${escapeHtml(client.divisao.nome1)} (${client.divisao.pct1}%) e ${escapeHtml(client.divisao.nome2)} (${Math.round((100 - client.divisao.pct1) * 100) / 100}%)</div>` : ''}
        ${client.recorrente ? `<div class="view-desc" style="margin-top:4px;">🔁 Lançamento automático, vence dia ${diaVencimentoValido(client.diaVencimento)} · paga via ${{ pix: 'Pix', boleto: 'boleto', cartao: 'cartão' }[formaRecorrenciaDoCliente(client)]}</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">Indicado por</div>
        <div class="stat-value" style="font-size:16px;">${escapeHtml(indicadorNome)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Indicações feitas</div>
        <div class="stat-value emerald" style="font-size:16px;">${indicados.length}</div>
        ${descontoTotal > 0 ? `<div class="view-desc" style="margin-top:4px;">${formatCurrency(descontoTotal)} em desconto acumulado</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">Mensalidades isentas</div>
        <div class="stat-value emerald" style="font-size:16px;">${Number(client.isencoesDisponiveis) || 0} disponível(is)</div>
        <div class="view-desc" style="margin-top:4px;">${Number(client.isencoesGanhas) || 0} ganha(s) · ${Number(client.isencoesUsadas) || 0} usada(s)</div>
      </div>
    </div>
    ${indicados.length > 0 ? `
      <div class="ledger" style="margin-bottom:30px;">
        ${indicados.map(c => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">indicado(a) por ${escapeHtml(client.nome)}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver</button>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${client.valorPlano ? `
      <div class="section-title">Pagamento antecipado (com desconto)</div>
      <div class="ledger" style="margin-bottom:30px;">
        ${DESCONTOS_PERIODICIDADE.map(d => {
          const calc = calcularAntecipado(client.valorPlano, d.meses, d.desconto);
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${d.label} (${d.meses} meses) — ${(d.desconto * 100).toFixed(0)}% de desconto</div>
              <div class="ledger-sub">De ${formatCurrency(calc.semDesconto)} por ${formatCurrency(calc.comDesconto)} · economia de ${formatCurrency(calc.economia)}</div>
            </div>
            <div class="ledger-value">${formatCurrency(calc.comDesconto)}</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-lancar-antecipado="${d.meses}">Lançar cobrança</button>
            </div>
          </div>`;
        }).join('')}
      </div>
    ` : ''}

    <div class="section-title" style="display:flex; align-items:center; justify-content:space-between;">
      <span>O que está sendo desenvolvido</span>
      <button class="btn btn-ghost btn-sm" id="btnNovoProjeto">+ Projeto</button>
    </div>
    ${client.projetos.length === 0 ? emptyState('Nada cadastrado ainda', 'Registre o que você está desenvolvendo ou já entregou para este cliente.') : `
      <div class="ledger" style="margin-bottom:30px;">
        ${client.projetos.slice().reverse().map(p => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(p.titulo)}</div>
              ${p.descricao ? `<div class="ledger-sub">${escapeHtml(p.descricao)}</div>` : ''}
            </div>
            <span class="stamp-badge ${statusClass[p.status]}">${statusLabel[p.status]}</span>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-proj="${p.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-proj="${p.id}">Excluir</button>
            </div>
          </div>
        `).join('')}
      </div>
    `}

    <div class="section-title">Cobranças deste cliente</div>
    <div style="margin-bottom:30px;">
      ${charges.length === 0 ? emptyState('Nenhuma cobrança', 'Ainda não há cobranças lançadas para este cliente.') : renderChargesComPagas(charges, { compact: false })}
    </div>

    <div class="section-title">Reuniões com este cliente</div>
    ${meetings.length === 0 ? emptyState('Nenhuma reunião', 'Agende a primeira reunião com este cliente.') : `
      <div class="ledger">
        ${meetings.map(m => renderMeetingRow(m)).join('')}
      </div>
    `}
  `;

  qs('#btnVoltarClientes').onclick = () => navigate('clientes');
  qs('#btnEditarNoDetalhe').onclick = () => openClientModal(client.id, () => renderClienteDetalhe(client.id));
  qs('#btnSuspensao').onclick = () => openSuspensaoModal(client.id, () => renderClienteDetalhe(client.id));
  const btnFelicitar = qs('#btnFelicitar');
  if (btnFelicitar) btnFelicitar.onclick = () => openSendWhatsappModal(`Enviar felicitações — ${client.nome}`, client, buildBirthdayMessage(client));
  qs('#btnNovoProjeto').onclick = () => openProjectModal(client.id);
  qs('#btnNovaReuniaoDetalhe').onclick = () => openMeetingModal(null, client.id, () => renderClienteDetalhe(client.id));
  qsa('[data-lancar-antecipado]').forEach(b => b.onclick = () => {
    const meses = Number(b.dataset.lancarAntecipado);
    const d = DESCONTOS_PERIODICIDADE.find(x => x.meses === meses);
    const calc = calcularAntecipado(client.valorPlano, d.meses, d.desconto);
    openChargeModal({
      clientId: client.id,
      descricao: `${d.label} (${d.meses} meses) — ${client.plano || 'plano'} com ${(d.desconto * 100).toFixed(0)}% de desconto`,
      tipo: 'mensalidade',
      valor: calc.comDesconto
    }, () => renderClienteDetalhe(client.id));
  });
  qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
  qsa('[data-edit-proj]').forEach(b => b.onclick = () => openProjectModal(client.id, b.dataset.editProj));
  qsa('[data-del-proj]').forEach(b => b.onclick = () => {
    if (confirm('Excluir este projeto?')) {
      const c = clientById(client.id);
      c.projetos = c.projetos.filter(p => p.id !== b.dataset.delProj);
      const clients = getClients();
      saveClients(clients.map(x => x.id === c.id ? c : x));
      renderClienteDetalhe(client.id);
    }
  });
  bindChargeActions();
  bindMeetingActions(() => renderClienteDetalhe(client.id));
}

function openProjectModal(clientId, projectId) {
  const client = clientById(clientId);
  const editing = projectId ? client.projetos.find(p => p.id === projectId) : null;

  openModal(`
    <div class="modal-title">${editing ? 'Editar projeto' : 'Novo projeto'}</div>
    <form id="projForm">
      <div class="field">
        <label class="field-label">Título</label>
        <input class="input" id="pTitulo" placeholder="Ex: Site institucional" required value="${editing ? escapeHtml(editing.titulo) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Descrição (opcional)</label>
        <textarea class="input" id="pDescricao" style="min-height:70px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="field">
        <label class="field-label">Status</label>
        <select class="input" id="pStatus">
          <option value="andamento" ${editing && editing.status === 'andamento' ? 'selected' : ''}>Em andamento</option>
          <option value="concluido" ${editing && editing.status === 'concluido' ? 'selected' : ''}>Concluído</option>
          <option value="pausado" ${editing && editing.status === 'pausado' ? 'selected' : ''}>Pausado</option>
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelProj">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelProj').onclick = closeModal;
  qs('#projForm').onsubmit = (e) => {
    e.preventDefault();
    const titulo = qs('#pTitulo').value.trim();
    if (!titulo) return;
    if (!client.projetos) client.projetos = [];
    if (editing) {
      Object.assign(editing, { titulo, descricao: qs('#pDescricao').value.trim(), status: qs('#pStatus').value });
    } else {
      client.projetos.push({ id: uid(), titulo, descricao: qs('#pDescricao').value.trim(), status: qs('#pStatus').value });
    }
    saveClients(getClients().map(c => c.id === client.id ? client : c));
    closeModal();
    renderClienteDetalhe(client.id);
  };
}

// ---------- COBRANÇAS ----------
function abasCobranca(ativa) {
  return `<div class="portfolio-switch" aria-label="Tipo de cobrança">
    <button type="button" data-aba-cob="cobrancas" class="${ativa === 'cobrancas' ? 'active' : ''}">Todas as cobranças</button>
    <button type="button" data-aba-cob="recorrencias" class="${ativa === 'recorrencias' ? 'active' : ''}">🔁 Mensalidades (${getClients().filter(recorrenteAtivo).length})</button>
  </div>`;
}
function bindAbasCobranca() {
  qsa('[data-aba-cob]').forEach(b => b.onclick = () => navigate(b.dataset.abaCob));
}

function renderCobrancas() {
  const charges = getCharges().sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Cobranças</div>
        <div class="view-desc">Lance cobranças de clientes ou vendas avulsas (quem não é cliente fixo)</div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary" id="btnNovaCobranca">+ Nova cobrança</button>
      </div>
    </div>
    ${abasCobranca('cobrancas')}
    ${blocoAvisosHoje()}
    ${charges.length === 0 ? emptyState('Nenhuma cobrança lançada', 'Clique em "Nova cobrança" para começar.') :
      renderChargesComPagas(charges, { compact: false })}
  `;

  qs('#btnNovaCobranca').onclick = () => openChargeModal();
  bindAbasCobranca();
  bindChargeActions();
  bindAvisosHoje();
}

// Separa as cobranças: em aberto ficam à vista; as pagas "descem" pra uma
// seção recolhida no fim da lista (ainda dá pra abrir, buscar, ver recibo etc.).
function renderChargesComPagas(charges, opts = {}) {
  const abertas = charges.filter(c => chargeStatus(c) !== 'pago')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const pagas = charges.filter(c => chargeStatus(c) === 'pago')
    .sort((a, b) => (b.dataPagamento || b.vencimento).localeCompare(a.dataPagamento || a.vencimento));
  const totalPagas = pagas.reduce((sum, c) => sum + Number(c.valor || 0), 0);

  const blocoAbertas = abertas.length
    ? renderChargeLedger(abertas, opts)
    : emptyState('Tudo em dia', 'Nenhuma cobrança em aberto.');

  const blocoPagas = pagas.length ? `
    <details class="pagas-box">
      <summary>✅ Cobranças pagas (${pagas.length}) · ${formatCurrency(totalPagas)}</summary>
      <input type="search" class="input pagas-busca" placeholder="Buscar nas pagas (cliente, descrição...)">
      <div class="pagas-lista">${renderChargeLedger(pagas, opts)}</div>
    </details>` : '';

  return blocoAbertas + blocoPagas;
}

function renderChargeLedger(charges, opts = {}) {
  if (charges.length === 0) return emptyState('Nada por aqui', 'Nenhuma cobrança encontrada.');
  return `
    <div class="ledger">
      ${charges.map(c => {
        const client = c.clientId ? clientById(c.clientId) : null;
        const nomeExibicao = client ? client.nome : (c.avulsoNome || 'Cliente removido');
        const temContato = !!(client || (c.avulsoTelefone && c.avulsoTelefone.length >= 10));
        const status = chargeStatus(c);
        const stampClass = { pago: 'stamp-pago', pendente: 'stamp-pendente', atrasado: 'stamp-atrasado' }[status];
        const stampLabel = c.isenta ? 'Isenta' : { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado' }[status];
        const podeIsentar = status !== 'pago' && c.tipo === 'mensalidade' && client && (Number(client.isencoesDisponiveis) || 0) > 0;
        return `
        <div class="ledger-row">
          <div class="ledger-main">
            <div class="ledger-title">${escapeHtml(nomeExibicao)}${!client && c.avulsoNome ? ' <span class="avulso-tag">avulsa</span>' : ''}${c.recorrente ? ' <span class="avulso-tag">🔁 mensal</span>' : ''}${['contratacao_inicial', 'contratacao_final'].includes(c.tipoCobranca) ? ` <span class="avulso-tag">${TIPOS_COBRANCA_ROTULO[c.tipoCobranca]}</span>` : ''}${chargeFaltaDados(c).length ? ` <span class="avulso-tag" style="background:var(--stamp-pendente-bg, #f3e3b3);">⏳ falta ${chargeFaltaDados(c).map(k => FALTA_LABEL[k]).join(' e ')}</span>` : ''}</div>
            <div class="ledger-sub">${escapeHtml(c.descricao)} · vence ${formatDateBR(c.vencimento)}${status === 'pago' && c.formaPagamentoUsada ? ' · pago via ' + formaPagamentoLabel(c.formaPagamentoUsada) : ''}</div>
          </div>
          <span class="stamp-badge ${stampClass}">${stampLabel}</span>
          <div class="ledger-value ${opts.compact ? 'dashboard-money-value' : ''}">${formatCurrency(c.valor)}</div>
          <div class="ledger-actions">
            ${status !== 'pago' && !c.isenta && (c.formasPagamento || []).some(f => f === 'boleto' || f === 'cartao') ? `<button class="btn btn-ghost btn-sm" data-dados-charge="${c.id}">${(c.formasPagamento || []).includes('boleto') && (c.formasPagamento || []).includes('cartao') ? '🧾 Boleto/cartão' : (c.formasPagamento || []).includes('boleto') ? '🧾 Boleto' : '💳 Link cartão'}</button>` : ''}
            ${(status !== 'pago' || c.isenta) && temContato ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${c.id}">${c.enviadaEm ? '✓ Enviada' : 'Enviar'}</button>` : ''}
            ${status !== 'pago' ? `<button class="btn btn-ghost btn-sm" data-pay-charge="${c.id}">Marcar pago</button>` : ''}
            ${podeIsentar ? `<button class="btn btn-ghost btn-sm" data-isentar-charge="${c.id}">🎁 Isentar</button>` : ''}
            ${status === 'pago' && !c.isenta ? `<button class="btn btn-ghost btn-sm" data-recibo-charge="${c.id}">🧾 Recibo</button>` : ''}
            ${status === 'pago' && !c.isenta && temContato ? `<button class="btn btn-whatsapp btn-sm" data-send-recibo="${c.id}">📲 Enviar recibo</button>` : ''}
            ${status === 'pago' && !c.isenta && c.comprovanteLink ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(c.comprovanteLink)}" target="_blank" rel="noopener">📎 Comprovante</a>` : ''}
            ${status === 'pago' && !c.isenta && !c.comprovanteLink ? `<button class="btn btn-ghost btn-sm" data-add-comprovante="${c.id}">📎 + Comprovante</button>` : ''}
            ${!opts.compact ? `<button class="btn btn-danger btn-sm" data-del-charge="${c.id}">Excluir</button>` : ''}
          </div>
        </div>`;
      }).join('')}
    </div>
  `;
}

function bindChargeActions() {
  qsa('.pagas-busca').forEach(inp => inp.oninput = () => {
    const termo = inp.value.trim().toLowerCase();
    inp.parentElement.querySelectorAll('.ledger-row').forEach(row => {
      row.style.display = row.textContent.toLowerCase().includes(termo) ? '' : 'none';
    });
  });
  qsa('[data-dados-charge]').forEach(b => b.onclick = () => openDadosPagamentoModal(b.dataset.dadosCharge));
  qsa('[data-send-charge]').forEach(b => b.onclick = () => openWhatsappModal(b.dataset.sendCharge));
  qsa('[data-pay-charge]').forEach(b => b.onclick = () => openMarkPaidModal(b.dataset.payCharge));
  qsa('[data-isentar-charge]').forEach(b => b.onclick = () => isentarCobranca(b.dataset.isentarCharge));
  qsa('[data-add-comprovante]').forEach(b => b.onclick = () => openComprovanteModal(b.dataset.addComprovante));
  qsa('[data-recibo-charge]').forEach(b => b.onclick = () => gerarReciboPDF(b.dataset.reciboCharge));
  qsa('[data-send-recibo]').forEach(b => b.onclick = () => openReciboWhatsappModal(b.dataset.sendRecibo));
  qsa('[data-del-charge]').forEach(b => b.onclick = () => {
    if (confirm('Excluir esta cobrança?')) {
      saveCharges(getCharges().filter(c => c.id !== b.dataset.delCharge));
      navigate(currentView);
    }
  });
}

function formaPagamentoLabel(valor) {
  const labels = {
    pix: 'PIX', PIX: 'PIX',
    cartao_credito: 'Cartão de crédito',
    cartao_debito: 'Cartão de débito',
    boleto: 'Boleto bancário',
    dinheiro: 'Dinheiro',
    transferencia: 'Transferência bancária',
    outro: 'Outro'
  };
  return labels[valor] || valor || '';
}

// Anexa (ou corrige) o boleto / link do cartão de uma cobrança já criada —
// é o que você faz todo mês nas mensalidades de boleto e cartão.
function openDadosPagamentoModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) return;
  const f = charge.formasPagamento || [];
  const client = charge.clientId ? clientById(charge.clientId) : null;
  openModal(`
    <div class="modal-title">Dados de pagamento — ${escapeHtml(client ? client.nome : (charge.avulsoNome || ''))}</div>
    <p class="view-desc" style="margin:-8px 0 14px;">${escapeHtml(charge.descricao)} · ${formatCurrency(charge.valor)}</p>
    ${f.includes('boleto') ? `
    <div class="field">
      <label class="field-label">🧾 Link do boleto</label>
      <input class="input" id="dpBoletoLink" placeholder="https://..." value="${escapeHtml(charge.boletoLink || '')}">
    </div>
    <div class="field">
      <label class="field-label">🔢 Código de barras / linha digitável</label>
      <input class="input" id="dpBoletoCodigo" value="${escapeHtml(charge.boletoCodigo || '')}">
    </div>` : ''}
    ${f.includes('cartao') ? `
    <div class="field">
      <label class="field-label">💳 Link para pagar no cartão</label>
      <input class="input" id="dpCartaoLink" placeholder="https://..." value="${escapeHtml(charge.linkPagamentoCartao || '')}">
    </div>` : ''}
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="btnDpCancelar">Cancelar</button>
      <button type="button" class="btn btn-primary" id="btnDpSalvar">Salvar</button>
    </div>
  `);
  qs('#btnDpCancelar').onclick = closeModal;
  const normLink = (v) => { v = (v || '').trim(); return v && !/^https?:\/\//i.test(v) ? 'https://' + v : v; };
  qs('#btnDpSalvar').onclick = () => {
    const charges = getCharges();
    const idx = charges.findIndex(c => c.id === chargeId);
    if (idx < 0) return;
    if (qs('#dpBoletoLink')) {
      charges[idx].boletoLink = normLink(qs('#dpBoletoLink').value) || null;
      charges[idx].boletoCodigo = qs('#dpBoletoCodigo').value.trim() || null;
    }
    if (qs('#dpCartaoLink')) charges[idx].linkPagamentoCartao = normLink(qs('#dpCartaoLink').value) || null;
    saveCharges(charges);
    closeModal();
    navigate(currentView);
  };
}

function openMarkPaidModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  const aceitas = (charge && charge.formasPagamento) || [];
  // Sugere primeiro a(s) forma(s) que foram marcadas como aceitas nessa
  // cobrança, mas sempre deixa trocar — o cliente pode ter pago diferente
  // do combinado.
  const opcoes = [
    { valor: 'pix', label: 'PIX' },
    { valor: 'cartao_credito', label: 'Cartão de crédito' },
    { valor: 'cartao_debito', label: 'Cartão de débito' },
    { valor: 'boleto', label: 'Boleto bancário' },
    { valor: 'dinheiro', label: 'Dinheiro' },
    { valor: 'transferencia', label: 'Transferência bancária' },
    { valor: 'outro', label: 'Outro' }
  ];
  const sugerida = aceitas.includes('pix') ? 'pix'
    : aceitas.includes('cartao') ? 'cartao_credito'
    : aceitas.includes('boleto') ? 'boleto'
    : aceitas.includes('dinheiro') ? 'dinheiro'
    : 'pix';

  openModal(`
    <div class="modal-title">Marcar como pago</div>
    <div class="field">
      <label class="field-label">Forma de pagamento usada</label>
      <select class="input" id="mpForma">
        ${opcoes.map(o => `<option value="${o.valor}" ${o.valor === sugerida ? 'selected' : ''}>${o.label}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Data do pagamento</label>
      <input class="input" type="date" id="mpData" value="${todayISO()}">
    </div>
    <div class="field">
      <label class="field-label">Link do comprovante (opcional)</label>
      <input class="input" type="url" id="mpComprovante" placeholder="Ex: print do comprovante no Google Drive/Fotos">
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="btnCancelPago">Cancelar</button>
      <button type="button" class="btn btn-primary" id="btnConfirmPago">Confirmar</button>
    </div>
  `);
  qs('#btnCancelPago').onclick = closeModal;
  qs('#btnConfirmPago').onclick = () => {
    let link = qs('#mpComprovante').value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const charges = getCharges();
    const idx = charges.findIndex(c => c.id === chargeId);
    charges[idx].status = 'pago';
    charges[idx].dataPagamento = qs('#mpData').value || todayISO();
    charges[idx].comprovanteLink = link || null;
    charges[idx].formaPagamentoUsada = qs('#mpForma').value;
    saveCharges(charges);
    const premiado = concederIsencaoPorIndicacao(charges[idx]);
    closeModal();
    if (premiado) alert(`🎁 ${premiado} ganhou 1 mensalidade isenta por essa indicação! Ela será usada na próxima mensalidade recorrente dele(a) — ou use o botão "Isentar" numa mensalidade em aberto.`);
    const cliPago = charges[idx].clientId ? clientById(charges[idx].clientId) : null;
    if (charges[idx].recorrente && cliPago && formaRecorrenciaDoCliente(cliPago) !== 'pix') {
      const oque = formaRecorrenciaDoCliente(cliPago) === 'boleto' ? 'o boleto' : 'o link do cartão';
      alert(`✅ Pago! Agora é a hora de gerar ${oque} da próxima mensalidade de ${cliPago.nome}. Quando ela for lançada, vai aparecer em Cobranças com o aviso "falta ${oque.replace('o ', '')}" e o botão pra anexar.`);
    }
    navigate(currentView);
  };
}

function openComprovanteModal(chargeId) {
  openModal(`
    <div class="modal-title">Adicionar comprovante</div>
    <p class="view-desc" style="margin:-8px 0 14px;">Cole o link de onde o print/nota está salvo (Google Drive, Google Fotos, Dropbox...).</p>
    <div class="field">
      <label class="field-label">Link do comprovante</label>
      <input class="input" type="url" id="cpLink" required>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="btnCancelComprovante">Cancelar</button>
      <button type="button" class="btn btn-primary" id="btnSalvarComprovante">Salvar</button>
    </div>
  `);
  qs('#btnCancelComprovante').onclick = closeModal;
  qs('#btnSalvarComprovante').onclick = () => {
    let link = qs('#cpLink').value.trim();
    if (!link) { alert('Cole o link do comprovante.'); return; }
    if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
    const charges = getCharges();
    const idx = charges.findIndex(c => c.id === chargeId);
    charges[idx].comprovanteLink = link;
    saveCharges(charges);
    closeModal();
    navigate(currentView);
  };
}

function openChargeModal(presets, onSaved) {
  presets = presets || {};
  const clients = getClients();
  const temClientes = clients.length > 0;
  const modoAvulso = presets.avulso || !temClientes;

  openModal(`
    <div class="modal-title">Nova cobrança</div>
    <form id="chargeForm">
      ${temClientes ? `
        <div class="field">
          <label class="field-label">Cobrar de</label>
          <select class="input" id="chTipo">
            <option value="cliente" ${!modoAvulso ? 'selected' : ''}>Cliente cadastrado</option>
            <option value="avulso" ${modoAvulso ? 'selected' : ''}>Venda avulsa (não é cliente fixo)</option>
          </select>
        </div>
      ` : `<p class="view-desc" style="margin:-4px 0 14px;">Você ainda não tem clientes cadastrados — essa cobrança vai ser uma venda avulsa.</p>`}

      <div class="field" id="chClienteRow" style="${modoAvulso ? 'display:none;' : ''}">
        <label class="field-label">Cliente</label>
        <select class="input" id="chCliente" ${modoAvulso ? '' : 'required'}>
          ${clients.map(c => `<option value="${c.id}" ${presets.clientId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
        <div id="chPlanoHint" style="margin-top:8px;"></div>
      </div>

      <div class="field-row" id="chAvulsoRow" style="${modoAvulso ? '' : 'display:none;'}">
        <div class="field">
          <label class="field-label">Nome</label>
          <input class="input" id="chAvulsoNome" ${modoAvulso ? 'required' : ''} placeholder="Ex: vizinho, familiar...">
        </div>
        <div class="field">
          <label class="field-label">WhatsApp (opcional)</label>
          <input class="input" id="chAvulsoTelefone" placeholder="Só se quiser poder enviar a cobrança">
        </div>
      </div>

      <div class="field">
        <label class="field-label">Tipo da cobrança</label>
        <select class="input" id="chTipoCobranca">
          <option value="unica" ${!presets.tipo && !presets.tipoCobranca ? 'selected' : ''}>Cobrança única (avulsa)</option>
          <option value="mensalidade" ${presets.tipo === 'mensalidade' ? 'selected' : ''}>Mensalidade (só este mês)</option>
          <option value="mensalidade_recorrente">Mensalidade recorrente (repete todo mês)</option>
          <option value="contratacao_inicial" ${presets.tipoCobranca === 'contratacao_inicial' ? 'selected' : ''}>Contratação inicial (50%)</option>
          <option value="contratacao_final" ${presets.tipoCobranca === 'contratacao_final' ? 'selected' : ''}>Contratação final (50%)</option>
        </select>
        <div class="view-desc" id="chTipoCobrancaNote" style="margin-top:4px;"></div>
      </div>

      <div class="field">
        <label class="field-label">Descrição</label>
        <input class="input" id="chDescricao" placeholder="Ex: Mensalidade de agosto" required value="${presets.descricao ? escapeHtml(presets.descricao) : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor (R$)</label>
          <input class="input" id="chValor" type="number" min="0" step="0.01" required value="${presets.valor != null ? presets.valor.toFixed(2) : ''}">
        </div>
        <div class="field">
          <label class="field-label">Vencimento</label>
          <input class="input" id="chVencimento" type="date" required value="${todayISO()}">
        </div>
      </div>

      <div class="field" id="chRecRow" style="display:none;">
        <label style="display:flex; align-items:center; gap:8px; font-size:14px; cursor:pointer;">
          <input type="checkbox" id="chRecorrente">
          <span>🔁 Repetir todo mês</span>
        </label>
        <div class="view-desc" id="chRecNote" style="margin-top:4px;"></div>
      </div>

      <div class="field">
        <label class="field-label">Formas de pagamento aceitas nesta cobrança</label>
        <div class="payment-check-group">
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagPix" ${getSettings().pix ? 'checked' : ''}>
            <span>Pix ${getSettings().pix ? '' : '<span class="quick-calc-result" style="color:var(--ink-soft); display:inline;">(cadastre sua chave Pix em Configurações)</span>'}</span>
          </label>
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagCartao">
            <span>Cartão de crédito/débito</span>
          </label>
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagBoleto">
            <span>Boleto</span>
          </label>
          <label class="service-check" style="border-bottom:none; padding:8px 10px;">
            <input type="checkbox" id="chPagDinheiro">
            <span>Dinheiro</span>
          </label>
        </div>
      </div>

      <div class="field-row hidden" id="chCartaoLinkRow">
        <div class="field">
          <label class="field-label">Link de pagamento (cartão) — opcional</label>
          <input class="input" id="chCartaoLink" type="url" placeholder="Ex: link do Mercado Pago, PagSeguro, Stripe...">
        </div>
      </div>

      <div class="field-row hidden" id="chBoletoFieldsRow">
        <div class="field">
          <label class="field-label">Link do boleto — opcional</label>
          <input class="input" id="chBoletoLink" type="url" placeholder="Link pra abrir/baixar o boleto">
        </div>
        <div class="field">
          <label class="field-label">Código de barras / linha digitável — opcional</label>
          <input class="input" id="chBoletoCodigo" placeholder="Cole aqui a linha digitável">
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelCharge">Cancelar</button>
        <button type="submit" class="btn btn-primary">Lançar cobrança</button>
      </div>
    </form>
  `);

  const TIPO_COBRANCA_NOTAS = {
    unica: 'Cobrança de uma vez só. A mensagem sai sem o aviso de bloqueio do sistema.',
    mensalidade: 'Cobra só este mês, sem repetir. A mensagem leva o aviso de bloqueio do sistema.',
    mensalidade_recorrente: 'As próximas cobranças serão lançadas sozinhas todo mês, com este valor e no mesmo dia do vencimento, a partir do mês que vem. A mensagem leva o aviso de bloqueio do sistema.',
    contratacao_inicial: 'Parcela única da contratação. A mensagem sai sem o aviso de bloqueio do sistema.',
    contratacao_final: 'Parcela única da contratação. A mensagem sai sem o aviso de bloqueio do sistema.'
  };
  const DESC_AUTO_TIPO = { contratacao_inicial: 'Contratação inicial (50%)', contratacao_final: 'Contratação final (50%)' };

  // O tipo escolhido manda em tudo: liga/desliga a recorrência e define a mensagem.
  function atualizarRecorrenciaUI() {
    const sel = qs('#chTipoCobranca'), box = qs('#chRecorrente');
    if (!sel || !box) return;
    const avulso = temClientes ? qs('#chTipo').value === 'avulso' : true;
    const cli = avulso ? null : clientById(qs('#chCliente').value);
    const jaRecorrente = !!(cli && cli.recorrente);
    const optRec = sel.querySelector('option[value="mensalidade_recorrente"]');
    optRec.disabled = avulso || jaRecorrente;
    if (optRec.disabled && sel.value === 'mensalidade_recorrente') sel.value = 'mensalidade';
    box.checked = sel.value === 'mensalidade_recorrente';
    let nota = TIPO_COBRANCA_NOTAS[sel.value] || '';
    if (jaRecorrente) nota = `Este cliente já tem mensalidade automática (${formatCurrency(cli.valorPlano)}, vence todo dia ${diaVencimentoValido(cli.diaVencimento)}), então "recorrente" fica indisponível. ` + nota;
    else if (avulso) nota = 'Venda avulsa não tem mensalidade recorrente. ' + nota;
    qs('#chTipoCobrancaNote').textContent = nota;
  }

  function atualizarHintPlano() {
    atualizarRecorrenciaUI();
    const cliPix = qs('#chCliente') ? clientById(qs('#chCliente').value) : null;
    const hintEl = qs('#chPlanoHint');
    if (!hintEl) return;
    const clienteSelect = qs('#chCliente');
    const client = clienteSelect ? clientById(clienteSelect.value) : null;
    if (client && client.valorPlano != null) {
      hintEl.innerHTML = `<button type="button" class="btn btn-ghost btn-sm" id="btnUsarPlano">📋 Usar mensalidade do plano${client.plano ? ' — ' + escapeHtml(client.plano) : ''} (${formatCurrency(client.valorPlano)})</button>`;
      qs('#btnUsarPlano').onclick = () => {
        qs('#chDescricao').value = `Mensalidade${client.plano ? ' — ' + client.plano : ''}`;
        qs('#chValor').value = client.valorPlano.toFixed(2);
      };
    } else {
      hintEl.innerHTML = '';
    }
  }
  if (!modoAvulso) atualizarHintPlano(); else atualizarRecorrenciaUI();
  if (temClientes && !modoAvulso) qs('#chCliente').onchange = atualizarHintPlano;

  if (temClientes) {
    qs('#chTipo').onchange = () => {
      const avulso = qs('#chTipo').value === 'avulso';
      qs('#chClienteRow').style.display = avulso ? 'none' : '';
      qs('#chAvulsoRow').style.display = avulso ? '' : 'none';
      qs('#chCliente').required = !avulso;
      qs('#chAvulsoNome').required = avulso;
      if (!avulso) { qs('#chCliente').onchange = atualizarHintPlano; atualizarHintPlano(); }
      atualizarRecorrenciaUI();
    };
  }

  qs('#btnCancelCharge').onclick = closeModal;

  qs('#chTipoCobranca').onchange = () => {
    const v = qs('#chTipoCobranca').value;
    const d = qs('#chDescricao'), autos = Object.values(DESC_AUTO_TIPO);
    if (DESC_AUTO_TIPO[v] && (!d.value.trim() || autos.includes(d.value.trim()))) d.value = DESC_AUTO_TIPO[v];
    else if (!DESC_AUTO_TIPO[v] && autos.includes(d.value.trim())) d.value = '';
    atualizarRecorrenciaUI();
  };
  if (presets.tipoCobranca && DESC_AUTO_TIPO[presets.tipoCobranca] && !qs('#chDescricao').value) qs('#chDescricao').value = DESC_AUTO_TIPO[presets.tipoCobranca];

  qs('#chPagCartao').onchange = () => {
    qs('#chCartaoLinkRow').classList.toggle('hidden', !qs('#chPagCartao').checked);
  };
  qs('#chPagBoleto').onchange = () => {
    qs('#chBoletoFieldsRow').classList.toggle('hidden', !qs('#chPagBoleto').checked);
  };

  qs('#chargeForm').onsubmit = (e) => {
    e.preventDefault();
    const tipo = temClientes ? qs('#chTipo').value : 'avulso';
    let extra;
    if (tipo === 'avulso') {
      const avulsoNome = qs('#chAvulsoNome').value.trim();
      if (!avulsoNome) { alert('Digite o nome da pessoa.'); return; }
      const avulsoTelefoneDigits = onlyDigits(qs('#chAvulsoTelefone').value);
      extra = { clientId: null, avulsoNome, avulsoTelefone: avulsoTelefoneDigits || null };
    } else {
      const clientId = qs('#chCliente').value;
      if (!clientId) { alert('Selecione um cliente.'); return; }
      extra = { clientId, avulsoNome: null, avulsoTelefone: null };
    }

    const formasPagamento = [];
    if (qs('#chPagPix').checked) formasPagamento.push('pix');
    if (qs('#chPagCartao').checked) formasPagamento.push('cartao');
    if (qs('#chPagBoleto').checked) formasPagamento.push('boleto');
    if (qs('#chPagDinheiro').checked) formasPagamento.push('dinheiro');

    let cartaoLink = qs('#chCartaoLink').value.trim();
    if (cartaoLink && !/^https?:\/\//i.test(cartaoLink)) cartaoLink = 'https://' + cartaoLink;
    let boletoLink = qs('#chBoletoLink').value.trim();
    if (boletoLink && !/^https?:\/\//i.test(boletoLink)) boletoLink = 'https://' + boletoLink;
    const boletoCodigo = qs('#chBoletoCodigo').value.trim();

    const charges = getCharges();
    const descricao = qs('#chDescricao').value.trim();
    const valor = Number(qs('#chValor').value);
    const vencimento = qs('#chVencimento').value;

    // 🔁 Repetir todo mês: liga a recorrência no cliente e já registra esta
    // cobrança como a mensalidade do mês, pra não duplicar com a automática.
    let recExtra = {};
    const querRecorrer = tipo !== 'avulso' && qs('#chRecorrente') && qs('#chRecorrente').checked;
    if (querRecorrer) {
      if (!(valor > 0)) { alert('Pra repetir todo mês, informe um valor maior que zero.'); return; }
      const cli = clientById(extra.clientId);
      const mesVenc = vencimento.slice(0, 7);
      const mesHoje = todayISO().slice(0, 7);
      const base = mesVenc > mesHoje ? mesVenc : mesHoje;
      const diaVenc = diaVencimentoValido(Number(vencimento.slice(8, 10)));
      saveClients(getClients().map(x => x.id === cli.id ? {
        ...x,
        recorrente: true,
        formaPagamentoRecorrente: formasPagamento.includes('pix') ? 'pix' : formasPagamento.includes('boleto') ? 'boleto' : formasPagamento.includes('cartao') ? 'cartao' : formaRecorrenciaDoCliente(x),
        valorPlano: valor,
        plano: x.plano || descricao,
        diaVencimento: diaVenc,
        recorrenciaInicio: proximoMesISO(base),
        recorrenciaUltimoMes: base
      } : x));
      const idRec = `rec-${cli.id}-${mesVenc}`;
      recExtra = {
        tipo: 'mensalidade', competencia: mesVenc, recorrente: true,
        ...(charges.some(ch => ch.id === idRec) ? {} : { id: idRec })
      };
    }

    charges.push({
      id: uid(),
      ...extra,
      descricao,
      valor,
      vencimento,
      status: 'pendente',
      dataPagamento: null,
      createdAt: todayISO(),
      ...(presets.tipo ? { tipo: presets.tipo } : {}),
      ...recExtra,
      tipoCobranca: qs('#chTipoCobranca').value,
      formasPagamento,
      linkPagamentoCartao: cartaoLink || null,
      boletoLink: boletoLink || null,
      boletoCodigo: boletoCodigo || null
    });
    saveCharges(charges);
    closeModal();
    if (onSaved) onSaved(); else navigate(currentView);
  };
}

// ---------- RECORRÊNCIAS (acompanhamento das mensalidades automáticas) ----------
let _recFiltro = { busca: '', filtro: 'todos', mes: '', carteira: 'todos' };

function mesAnteriorISO(mes) {
  let [a, m] = mes.split('-').map(Number);
  m--; if (m < 1) { m = 12; a--; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
// Cobrança de mensalidade recorrente de um cliente em determinado mês (AAAA-MM).
// Procura a mensalidade do cliente naquele mês, mesmo que tenha sido lançada à mão
// (sem a marca de "recorrente") ou sem competência (aí vale o mês do vencimento).
// Se houver mais de uma (ex.: uma paga e uma duplicada em aberto), vale a paga.
function cobMensalidadeNoMes(lista, clienteId, mes) {
  const achadas = lista.filter(ch => ch.clientId === clienteId && (
    ch.id === `rec-${clienteId}-${mes}` ||
    (cobrancaEhMensalidade(ch) && (ch.competencia === mes || (!ch.competencia && String(ch.vencimento || '').startsWith(mes))))));
  return achadas.find(ch => ch.isenta) || achadas.find(ch => ch.status === 'pago') || achadas[0] || null;
}
function recCobrancaDoMes(clienteId, mes) {
  return cobMensalidadeNoMes(getCharges(), clienteId, mes);
}
// sem | isenta | pago | pendente | atrasado
function recStatus(cob) {
  if (!cob) return 'sem';
  if (cob.isenta) return 'isenta';
  return chargeStatus(cob);
}
const REC_ROTULO = { sem: 'Sem cobrança', isenta: 'Isenta', pago: 'Paga', pendente: 'Pendente', atrasado: 'Atrasada' };
const REC_CLASSE = { sem: 'stamp-pausado', isenta: 'stamp-pago', pago: 'stamp-pago', pendente: 'stamp-pendente', atrasado: 'stamp-atrasado' };
const REC_ICONE = { sem: '▫️', isenta: '🎁', pago: '✅', pendente: '⏳', atrasado: '⚠️' };
const REC_PRIORIDADE = { atrasado: 0, pendente: 1, sem: 2, pago: 3, isenta: 3 };
const REC_FORMA_ROTULO = { pix: 'Pix', boleto: 'boleto', cartao: 'cartão' };

// ---- apoio da tela de Recorrências ----
function recMesExtenso(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES_PT[m - 1]} de ${a}`;
}
function recMesCurto(mes) { return MESES_PT[Number(mes.split('-')[1]) - 1].slice(0, 3); }
function recDiasAte(iso) {
  return Math.round((new Date(iso + 'T00:00:00') - new Date(todayISO() + 'T00:00:00')) / 86400000);
}
// Frase curta em português claro explicando a situação do cliente no mês
function recFrase(c, cob, st, mes, mesHoje) {
  if (st === 'atrasado') {
    const n = Math.max(1, -recDiasAte(cob.vencimento));
    return `Venceu em ${formatDateBR(cob.vencimento)} · ${n} dia${n > 1 ? 's' : ''} de atraso`;
  }
  if (st === 'pendente') {
    const d = recDiasAte(cob.vencimento);
    if (d === 0) return 'Vence hoje';
    if (d === 1) return `Vence amanhã (${formatDateBR(cob.vencimento)})`;
    return `Vence em ${formatDateBR(cob.vencimento)} · faltam ${d} dias`;
  }
  if (st === 'pago') return cob.dataPagamento ? `Pago em ${formatDateBR(cob.dataPagamento)}` : 'Pago';
  if (st === 'isenta') return cob ? 'Mês isento (ganhou por indicação)' : 'Mês isento programado: a cobrança sai com valor zero';
  if (st === 'fora') return `Ainda não era recorrente neste mês (começa em ${competenciaLabel(c.recorrenciaInicio)})`;
  if (mes > mesHoje) return 'Será lançada automaticamente quando o mês chegar';
  return `A cobrança de ${competenciaLabel(mes)} ainda não foi lançada`;
}

const REC_GRUPOS = [
  { st: ['atrasado'], titulo: '⚠️ Atrasadas', sub: 'venceram e ainda não foram pagas' },
  { st: ['pendente'], titulo: '⏳ Pendentes', sub: 'dentro do prazo, esperando o pagamento' },
  { st: ['sem'], titulo: '▫️ Sem cobrança lançada', sub: 'ainda não existe cobrança deste mês' },
  { st: ['pago', 'isenta'], titulo: '✅ Pagas', sub: 'já recebidas (inclui meses isentos)' },
  { st: ['fora'], titulo: 'Ainda não começaram', sub: 'o cliente só vira recorrente depois deste mês' }
];

// Registra que o cliente já pagou a mensalidade de um mês que ainda não tem cobrança
// lançada: cria a cobrança já como paga (assim o sistema também não gera outra em aberto).
function openRecPagoManualModal(clientId, mes) {
  const cli = clientById(clientId);
  if (!cli) return;
  const opcoes = [['pix', 'PIX'], ['cartao_credito', 'Cartão de crédito'], ['cartao_debito', 'Cartão de débito'], ['boleto', 'Boleto bancário'], ['dinheiro', 'Dinheiro'], ['transferencia', 'Transferência bancária'], ['outro', 'Outro']];
  openModal(`
    <div class="modal-title">✅ ${escapeHtml(cli.nome)} já pagou — ${recMesExtenso(mes)}</div>
    <p class="view-desc" style="margin:-8px 0 14px;">Registra a mensalidade deste mês como paga, pra ficar certo na tela de Recorrências e nos relatórios.</p>
    <div class="field">
      <label class="field-label">Valor pago (R$)</label>
      <input class="input" type="number" min="0" step="0.01" id="rpValor" value="${Number(cli.valorPlano) || ''}">
    </div>
    <div class="field">
      <label class="field-label">Forma de pagamento usada</label>
      <select class="input" id="rpForma">${opcoes.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    </div>
    <div class="field">
      <label class="field-label">Data do pagamento</label>
      <input class="input" type="date" id="rpData" value="${todayISO()}">
    </div>
    <div class="field">
      <label class="field-label">Link do comprovante (opcional)</label>
      <input class="input" type="url" id="rpComp" placeholder="Print do comprovante no Drive/Fotos">
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="rpCancel">Cancelar</button>
      <button type="button" class="btn btn-primary" id="rpSalvar">Registrar pagamento</button>
    </div>
  `);
  qs('#rpCancel').onclick = closeModal;
  qs('#rpSalvar').onclick = () => {
    const valor = Number(qs('#rpValor').value);
    if (!(valor > 0)) { alert('Informe o valor pago.'); return; }
    if (cobMensalidadeNoMes(getCharges(), cli.id, mes)) { alert('Esse mês já tem uma mensalidade lançada.'); closeModal(); navigate(currentView); return; }
    let link = qs('#rpComp').value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const nova = {
      id: `rec-${cli.id}-${mes}`, clientId: cli.id, avulsoNome: null, avulsoTelefone: null,
      tipo: 'mensalidade', competencia: mes, recorrente: true,
      vencimento: `${mes}-${String(diaVencimentoValido(cli.diaVencimento)).padStart(2, '0')}`,
      createdAt: todayISO(), linkPagamentoCartao: null, boletoLink: null, boletoCodigo: null,
      descricao: `Mensalidade ${competenciaLabel(mes)} — ${cli.plano || 'plano'}`,
      valor, status: 'pago', dataPagamento: qs('#rpData').value || todayISO(),
      comprovanteLink: link || null, formaPagamentoUsada: qs('#rpForma').value,
      formasPagamento: formasDaRecorrencia(cli, getSettings())
    };
    saveCharges([...getCharges(), nova]);
    const premiado = concederIsencaoPorIndicacao(nova);
    closeModal();
    if (premiado) alert(`🎁 ${premiado} ganhou 1 mensalidade isenta por essa indicação!`);
    navigate(currentView);
  };
}

function renderRecorrencias() {
  const mesHoje = todayISO().slice(0, 7);
  if (!_recFiltro.mes) _recFiltro.mes = mesHoje;
  if (!['todos', 'atrasadas', 'pendentes', 'pagas', 'sem', 'falta', 'bloqueados'].includes(_recFiltro.filtro)) _recFiltro.filtro = 'todos';
  const mes = _recFiltro.mes;
  if (!['todos', 'pessoal', 'orvyn'].includes(_recFiltro.carteira)) _recFiltro.carteira = 'todos';
  const recorrentes = getClients().filter(c => recorrenteAtivo(c) && (
    _recFiltro.carteira === 'todos' ||
    (_recFiltro.carteira === 'orvyn' ? c.origem === 'orvyn' : c.origem !== 'orvyn')
  ));
  const pl = (n, s, p) => (n === 1 ? s : p);

  const cabecalho = `
    <div class="view-header">
      <div>
        <div class="view-title">Cobranças</div>
        <div class="view-desc">Mensalidades automáticas: quem já pagou e quem ainda falta, mês a mês</div>
      </div>
      <div class="rec-mes-nav">
        <button class="btn btn-ghost btn-sm" id="recMesPrev" title="Mês anterior" aria-label="Mês anterior">‹</button>
        <input class="input" type="month" id="recMes" value="${mes}" aria-label="Mês">
        <button class="btn btn-ghost btn-sm" id="recMesNext" title="Próximo mês" aria-label="Próximo mês">›</button>
        <button class="btn btn-primary" id="btnNovaCobrancaRec">+ Nova cobrança</button>
      </div>
    </div>
    ${abasCobranca('recorrencias')}
    <div class="portfolio-switch rec-carteira-switch" aria-label="Carteira de recorrências">
        <button type="button" data-rec-carteira="todos" class="${_recFiltro.carteira === 'todos' ? 'active' : ''}">Todas</button>
        <button type="button" data-rec-carteira="pessoal" class="${_recFiltro.carteira === 'pessoal' ? 'active' : ''}">Pessoal</button>
        <button type="button" data-rec-carteira="orvyn" class="${_recFiltro.carteira === 'orvyn' ? 'active' : ''}">ORVYN Studio</button>
    </div>`;

  if (recorrentes.length === 0) {
    const carteiraVazia = _recFiltro.carteira === 'orvyn' ? ' da ORVYN' : _recFiltro.carteira === 'pessoal' ? ' pessoal' : '';
    qs('#main').innerHTML = cabecalho + emptyState(`Nenhum cliente recorrente${carteiraVazia}`, 'Edite um cliente dessa carteira e marque "Lançar a mensalidade automaticamente todo mês" (com o valor do plano) para ele aparecer aqui.') + blocoSuspensosRec();
    bindSuspensosRec();
    wireTopo();
    return;
  }

  // fotografia do mês escolhido
  const linhas = recorrentes.map(c => {
    const cob = recCobrancaDoMes(c.id, mes);
    let st = recStatus(cob);
    if (st === 'sem' && c.recorrenciaInicio && mes < c.recorrenciaInicio) st = 'fora';
    if (st === 'sem' && isencaoProgramadaDoMes(c, mes)) st = 'isenta';
    const historico = [];
    let m = mes;
    for (let i = 0; i < 6; i++) {
      historico.unshift({ mes: m, st: recStatus(recCobrancaDoMes(c.id, m)), antes: !!(c.recorrenciaInicio && m < c.recorrenciaInicio) });
      m = mesAnteriorISO(m);
    }
    const valor = st === 'isenta' ? 0 : cob ? (Number(cob.valor) || 0) : (Number(c.valorPlano) || 0);
    return { c, cob, st, historico, valor, falta: cob ? chargeFaltaDados(cob) : [] };
  });

  const soma = (sts) => linhas.filter(l => sts.includes(l.st)).reduce((s, l) => s + l.valor, 0);
  const cont = (sts) => linhas.filter(l => sts.includes(l.st)).length;
  const vPago = soma(['pago']), vPend = soma(['pendente']), vAtr = soma(['atrasado']), vSem = soma(['sem']);
  const esperado = vPago + vPend + vAtr + vSem;
  const pct = esperado > 0 ? Math.round((vPago / esperado) * 100) : 0;
  const w = (v) => (esperado > 0 ? ((v / esperado) * 100).toFixed(2) : 0);
  const nBloq = recorrentes.filter(c => c.bloqueio && c.bloqueio.ativo).length;
  const nFalta = linhas.filter(l => l.falta.length && l.st !== 'pago').length;
  const previstoCheio = recorrentes.reduce((s, c) => s + (Number(c.valorPlano) || 0), 0);

  const tiles = [
    { f: 'atrasadas', cls: 'atrasado', ico: '⚠️', nome: 'Atrasadas', n: cont(['atrasado']), v: vAtr, dica: 'venceram e não pagaram' },
    { f: 'pendentes', cls: 'pendente', ico: '⏳', nome: 'Pendentes', n: cont(['pendente']), v: vPend, dica: 'ainda dentro do prazo' },
    { f: 'sem', cls: 'sem', ico: '▫️', nome: 'Sem cobrança', n: cont(['sem']), v: vSem, dica: 'cobrança ainda não lançada' },
    { f: 'pagas', cls: 'pago', ico: '✅', nome: 'Pagas', n: cont(['pago', 'isenta']), v: vPago, dica: 'já recebidas' }
  ];

  qs('#main').innerHTML = `
    ${cabecalho}

    <div class="rec-resumo">
      <div class="rec-resumo-topo">
        <div>
          <div class="stat-label">${recMesExtenso(mes)}</div>
          <div class="rec-resumo-frase">
            Já entrou <strong class="emerald-txt">${formatCurrency(vPago)}</strong>
            de <strong>${formatCurrency(esperado)}</strong> esperados
          </div>
        </div>
        <div class="rec-pct">${pct}%</div>
      </div>
      <div class="rec-bar" role="img" aria-label="${pct}% recebido">
        <span class="seg seg-pago" style="width:${w(vPago)}%"></span>
        <span class="seg seg-pendente" style="width:${w(vPend)}%"></span>
        <span class="seg seg-atrasado" style="width:${w(vAtr)}%"></span>
        <span class="seg seg-sem" style="width:${w(vSem)}%"></span>
      </div>
      <div class="rec-legenda">
        <span><i class="dot dot-pago"></i>Recebido</span>
        <span><i class="dot dot-pendente"></i>Pendente</span>
        <span><i class="dot dot-atrasado"></i>Atrasado</span>
        <span><i class="dot dot-sem"></i>Falta lançar</span>
      </div>
      <div class="rec-resumo-rodape">
        ${recorrentes.length} ${pl(recorrentes.length, 'cliente recorrente', 'clientes recorrentes')} · mensalidade cheia de todos: ${formatCurrency(previstoCheio)}/mês${nBloq ? ` · 🔒 ${nBloq} com sistema bloqueado` : ''}
      </div>
    </div>

    <div class="rec-tiles">
      ${tiles.map(t => `
        <button type="button" class="rec-tile rec-tile-${t.cls}" data-rec-f="${t.f}">
          <div class="rec-tile-nome">${t.ico} ${t.nome}</div>
          <div class="rec-tile-n">${t.n}</div>
          <div class="rec-tile-v">${formatCurrency(t.v)}</div>
          <div class="rec-tile-dica">${t.dica}</div>
        </button>`).join('')}
    </div>

    <div class="rec-filtros">
      <input class="input" id="recBusca" placeholder="Buscar cliente..." value="${escapeHtml(_recFiltro.busca)}">
      <button type="button" class="rec-chip" data-rec-f="todos">Todos (${linhas.length})</button>
      ${nFalta ? `<button type="button" class="rec-chip" data-rec-f="falta">🧾 Falta boleto / link do cartão (${nFalta})</button>` : ''}
      ${nBloq ? `<button type="button" class="rec-chip" data-rec-f="bloqueados">🔒 Sistema bloqueado (${nBloq})</button>` : ''}
    </div>
    <div id="recLista"></div>
    ${blocoSuspensosRec()}
  `;
  bindSuspensosRec();

  function wireTopo() {
    bindAbasCobranca();
    qs('#recMes').onchange = (e) => { _recFiltro.mes = e.target.value || mesHoje; renderRecorrencias(); };
    qs('#recMesPrev').onclick = () => { _recFiltro.mes = mesAnteriorISO(mes); renderRecorrencias(); };
    qs('#recMesNext').onclick = () => { _recFiltro.mes = proximoMesISO(mes); renderRecorrencias(); };
    qs('#btnNovaCobrancaRec').onclick = () => openChargeModal(undefined, () => renderRecorrencias());
    qsa('[data-rec-carteira]').forEach(b => b.onclick = () => { _recFiltro.carteira = b.dataset.recCarteira; renderRecorrencias(); });
  }
  wireTopo();

  function marcarAtivos() {
    qsa('[data-rec-f]').forEach(b => b.classList.toggle('ativo', b.dataset.recF === _recFiltro.filtro));
  }
  qsa('[data-rec-f]').forEach(b => b.onclick = () => {
    _recFiltro.filtro = (_recFiltro.filtro === b.dataset.recF) ? 'todos' : b.dataset.recF;
    marcarAtivos();
    pintar();
  });

  function cardCliente({ c, cob, st, historico, valor, falta }) {
    const bloqueado = !!(c.bloqueio && c.bloqueio.ativo);
    const aberta = !!cob && st !== 'pago' && st !== 'isenta';
    const temTel = !!(c.telefone && onlyDigits(c.telefone).length >= 10);
    const forma = REC_FORMA_ROTULO[formaRecorrenciaDoCliente(c)];
    const nIsenc = Number(c.isencoesDisponiveis) || 0;
    const rotulo = st === 'fora' ? 'Não começou' : REC_ROTULO[st];
    const classeSelo = st === 'fora' ? 'stamp-pausado' : REC_CLASSE[st];
    const hist = historico.map(h => {
      const ico = (h.st === 'sem' && h.antes) ? '–' : REC_ICONE[h.st];
      const tit = (h.st === 'sem' && h.antes) ? 'antes de começar' : REC_ROTULO[h.st];
      return `<span class="rec-h${h.mes === mes ? ' atual' : ''}" title="${competenciaLabel(h.mes)}: ${tit}"><b>${recMesCurto(h.mes)}</b>${ico}</span>`;
    }).join('');
    const rotuloFalta = falta.length === 1 && falta[0] === 'boleto' ? 'boleto' : 'link do cartão';

    return `
      <div class="rec-card rec-${st}">
        <div class="rec-card-topo">
          <div class="rec-nome">
            ${escapeHtml(c.nome)}
            ${bloqueado ? '<span class="avulso-tag">🔒 bloqueado</span>' : ''}
            ${nIsenc > 0 ? `<span class="avulso-tag">🎁 ${nIsenc} ${pl(nIsenc, 'isenção', 'isenções')}</span>` : ''}
          </div>
          <div class="rec-valor">${st === 'isenta' ? `<span class="rec-valor-isento">Isenta</span><small class="rec-valor-plano">plano ${formatCurrency(c.valorPlano)}</small>` : formatCurrency(valor)}</div>
        </div>
        <div class="rec-situacao">
          <span class="stamp-badge ${classeSelo}">${rotulo}</span>
          <span class="rec-frase">${recFrase(c, cob, st, mes, mesHoje)}</span>
        </div>
        ${aberta && falta.length ? `
        <div class="rec-aviso">
          <span>🧾 Falta anexar o ${rotuloFalta} deste mês.</span>
          <button class="btn btn-ghost btn-sm" data-dados-charge="${cob.id}">Anexar ${rotuloFalta}</button>
        </div>` : ''}
        <div class="rec-meta">
          <span><em>Plano</em> ${escapeHtml(c.plano || '—')}</span>
          <span><em>Vencimento</em> todo dia ${diaVencimentoValido(c.diaVencimento)}</span>
          <span><em>Paga via</em> ${forma}</span>
        </div>
        <div class="rec-acoes">
          ${aberta && temTel ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${cob.id}">${cob.enviadaEm ? '✓ Cobrança enviada · reenviar' : 'Enviar cobrança'}</button>` : ''}
          ${aberta ? `<button class="btn btn-primary btn-sm" data-pay-charge="${cob.id}">Marcar como pago</button>` : ''}
          ${st === 'sem' ? `<button class="btn btn-primary btn-sm" data-rec-pago-manual="${c.id}">✅ Cliente já pagou</button>` : ''}
          ${st === 'pago' && temTel ? `<button class="btn btn-whatsapp btn-sm" data-send-recibo="${cob.id}">📲 Enviar recibo</button>` : ''}
          ${st === 'isenta' && cob && temTel ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${cob.id}">${cob.enviadaEm ? '✓ Enviada · reenviar' : 'Enviar mensalidade (isenta)'}</button>` : ''}
          ${st === 'isenta' && !cob && temTel ? `<button class="btn btn-whatsapp btn-sm" data-aviso-isencao="${c.id}" data-aviso-mes="${mes}">📲 Avisar que vai ficar isenta</button>` : ''}
          <span class="rec-acoes-sec">
            <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver cliente</button>
            <button class="btn btn-ghost btn-sm" data-edit-rec="${c.id}">Editar</button>
            <button class="btn btn-ghost btn-sm" data-pausar-rec="${c.id}" title="Suspende o cliente: para de lançar mensalidade e guarda o histórico">⏸ Suspender</button>
          </span>
        </div>
      </div>`;
  }

  function pintar() {
    const termo = _recFiltro.busca.trim().toLowerCase();
    let lista = linhas.filter(l => !termo || String(l.c.nome).toLowerCase().includes(termo));
    const f = _recFiltro.filtro;
    if (f === 'atrasadas') lista = lista.filter(l => l.st === 'atrasado');
    else if (f === 'pendentes') lista = lista.filter(l => l.st === 'pendente');
    else if (f === 'pagas') lista = lista.filter(l => l.st === 'pago' || l.st === 'isenta');
    else if (f === 'sem') lista = lista.filter(l => l.st === 'sem');
    else if (f === 'falta') lista = lista.filter(l => l.falta.length && l.st !== 'pago');
    else if (f === 'bloqueados') lista = lista.filter(l => l.c.bloqueio && l.c.bloqueio.ativo);
    const porNome = (a, b) => String(a.c.nome).localeCompare(String(b.c.nome));

    if (lista.length === 0) {
      qs('#recLista').innerHTML = emptyState('Nenhum cliente aqui', 'Nada encontrado com esse filtro.');
    } else {
      qs('#recLista').innerHTML = REC_GRUPOS.map(g => {
        const itens = lista.filter(l => g.st.includes(l.st)).sort(porNome);
        if (!itens.length) return '';
        return `
          <section class="rec-grupo">
            <div class="rec-grupo-titulo">${g.titulo} <span class="rec-grupo-n">${itens.length}</span><small>${g.sub}</small></div>
            ${itens.map(cardCliente).join('')}
          </section>`;
      }).join('');
    }

    bindChargeActions();
    qsa('[data-aviso-isencao]').forEach(b => b.onclick = () => openIsencaoWhatsappModal(b.dataset.avisoIsencao, b.dataset.avisoMes));
    qsa('[data-rec-pago-manual]').forEach(b => b.onclick = () => openRecPagoManualModal(b.dataset.recPagoManual, mes));
    qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
    qsa('[data-edit-rec]').forEach(b => b.onclick = () => openClientModal(b.dataset.editRec, () => renderRecorrencias()));
    qsa('[data-pausar-rec]').forEach(b => b.onclick = () => openSuspensaoModal(b.dataset.pausarRec, () => renderRecorrencias()));
    qsa('[data-rec-wallet-client]').forEach(select => select.onchange = () => {
      const id = select.dataset.recWalletClient;
      const origem = select.value === 'orvyn' ? 'orvyn' : 'pessoal';
      saveClients(getClients().map(c => c.id === id ? { ...c, origem } : c));
      renderRecorrencias();
    });
  }

  qs('#recBusca').oninput = (e) => { _recFiltro.busca = e.target.value; pintar(); };
  marcarAtivos();
  pintar();
}


// ---------- INDICAÇÕES: isenção programada por mês ----------
function isencaoProgramadaDoMes(c, mes) {
  return (c.isencoesProgramadas || []).find(p => p.mes === mes && !p.aplicadaEm) || null;
}

// Cadastra "este cliente ganha a mensalidade isenta no mês X".
// Se a cobrança desse mês ainda não existe, o gerador automático lança já como isenta.
// Se já existe e está em aberto, troca agora por isenta (valor zero).
function programarIsencao({ clientId, mes, indicado, usarSaldo }) {
  const cli = clientById(clientId);
  if (!cli) return false;
  if ((cli.isencoesProgramadas || []).some(p => p.mes === mes)) {
    alert(`${cli.nome} já tem uma isenção cadastrada para ${recMesExtenso(mes)}.`);
    return false;
  }
  const cob = recCobrancaDoMes(cli.id, mes);
  let aplicadaEm = null;
  if (cob) {
    if (cob.isenta) {
      aplicadaEm = todayISO();
    } else if (cob.status === 'pago') {
      alert(`A mensalidade de ${recMesExtenso(mes)} de ${cli.nome} já foi paga (${formatCurrency(cob.valor)}), então não dá pra isentar esse mês. Escolha outro mês.`);
      return false;
    } else {
      if (!confirm(`A mensalidade de ${recMesExtenso(mes)} de ${cli.nome} já foi lançada (${formatCurrency(cob.valor)}). Trocar agora por uma mensalidade isenta (valor zero)?`)) return false;
      saveCharges(getCharges().map(c => c.id !== cob.id ? c : {
        ...c, valorOriginal: Number(c.valor), valor: 0, status: 'pago', dataPagamento: todayISO(), isenta: true, formasPagamento: [],
        descricao: String(c.descricao || '') + ' (isenta por indicação)'
      }));
      aplicadaEm = todayISO();
    }
  }
  const saldo = Number(cli.isencoesDisponiveis) || 0;
  const gasta = !!usarSaldo && saldo > 0;
  saveClients(getClients().map(c => c.id !== cli.id ? c : {
    ...c,
    isencoesProgramadas: [...(c.isencoesProgramadas || []), {
      id: 'isp-' + Date.now().toString(36), mes, indicado: indicado || '', criadoEm: todayISO(), aplicadaEm, usouSaldo: gasta
    }],
    ...(gasta ? { isencoesDisponiveis: saldo - 1 } : { isencoesGanhas: (Number(c.isencoesGanhas) || 0) + 1 }),
    ...(aplicadaEm ? { isencoesUsadas: (Number(c.isencoesUsadas) || 0) + 1 } : {})
  }));
  return true;
}

function cancelarIsencaoProgramada(clientId, progId) {
  const cli = clientById(clientId);
  const p = cli && (cli.isencoesProgramadas || []).find(x => x.id === progId);
  if (!p) return;
  const cob = p.aplicadaEm ? recCobrancaDoMes(cli.id, p.mes) : null;
  const reverter = !!(cob && cob.isenta);
  const msg = reverter
    ? `A mensalidade de ${recMesExtenso(p.mes)} de ${cli.nome} já foi lançada como isenta. Cancelar vai voltá-la para cobrança normal de ${formatCurrency(cob.valorOriginal || cli.valorPlano)}. Continuar?`
    : `Cancelar a isenção de ${recMesExtenso(p.mes)} de ${cli.nome}? A mensalidade desse mês será cobrada normalmente.`;
  if (!confirm(msg)) return;
  if (reverter) {
    const settings = getSettings();
    saveCharges(getCharges().map(c => {
      if (c.id !== cob.id) return c;
      const { valorOriginal, ...rest } = c;
      return {
        ...rest, valor: Number(valorOriginal) || Number(cli.valorPlano) || 0, status: 'pendente', dataPagamento: null, isenta: false,
        descricao: String(c.descricao || '').replace(/ \(isenta[^)]*\)$/, ''), formasPagamento: formasDaRecorrencia(cli, settings)
      };
    }));
  }
  saveClients(getClients().map(c => c.id !== cli.id ? c : {
    ...c,
    isencoesProgramadas: (c.isencoesProgramadas || []).filter(x => x.id !== progId),
    ...(!p.aplicadaEm && p.usouSaldo ? { isencoesDisponiveis: (Number(c.isencoesDisponiveis) || 0) + 1 } : {}),
    ...(p.aplicadaEm ? { isencoesUsadas: Math.max(0, (Number(c.isencoesUsadas) || 0) - 1) } : {})
  }));
  renderIndicacoes();
}

function openIsencaoProgramadaModal(pre) {
  pre = pre || {};
  const recs = getClients().filter(recorrenteAtivo).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  if (!recs.length) { alert('Nenhum cliente com mensalidade automática. Edite um cliente e marque "Lançar a mensalidade automaticamente todo mês".'); return; }
  const mesPadrao = pre.mes || proximoMesISO(todayISO().slice(0, 7));
  const nomes = getClients().map(c => c.nome);
  openModal(`
    <div class="modal-title">🎁 Cadastrar mensalidade isenta</div>
    <div class="field">
      <label class="field-label">Cliente</label>
      <select class="input" id="ipCliente">
        ${recs.map(c => `<option value="${c.id}" ${pre.clientId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label class="field-label">Em qual mês ela fica isenta?</label>
      <input class="input" type="month" id="ipMes" value="${mesPadrao}">
      <div class="view-desc" style="margin-top:4px;" id="ipMesDica"></div>
    </div>
    <div class="field">
      <label class="field-label">Quem ela indicou (opcional)</label>
      <input class="input" id="ipIndicado" list="ipNomes" placeholder="Nome de quem foi indicado" value="${escapeHtml(pre.indicado || '')}">
      <datalist id="ipNomes">${nomes.map(n => `<option value="${escapeHtml(n)}"></option>`).join('')}</datalist>
    </div>
    <label id="ipSaldoRow" class="hidden" style="display:flex; gap:8px; align-items:flex-start; font-size:13px; margin-bottom:12px;">
      <input type="checkbox" id="ipSaldo" checked style="margin-top:3px;">
      <span>Essa cliente já ganhou <b id="ipSaldoN">1</b> isenção automática. Usar ela neste mês (recomendado — evita isentar dois meses).</span>
    </label>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" id="ipCancel">Cancelar</button>
      <button type="button" class="btn btn-primary" id="ipSalvar">Cadastrar isenção</button>
    </div>
  `);
  function atualizar() {
    const cli = clientById(qs('#ipCliente').value);
    const saldo = cli ? (Number(cli.isencoesDisponiveis) || 0) : 0;
    qs('#ipSaldoRow').classList.toggle('hidden', saldo < 1);
    qs('#ipSaldoRow').style.display = saldo < 1 ? 'none' : 'flex';
    qs('#ipSaldoN').textContent = saldo;
    const mes = qs('#ipMes').value;
    const cob = cli && mes ? recCobrancaDoMes(cli.id, mes) : null;
    qs('#ipMesDica').textContent = !mes ? '' :
      cob ? (cob.isenta ? 'Esse mês já está isento.' : cob.status === 'pago' ? '⚠️ Esse mês já foi pago — escolha outro.' : 'Esse mês já foi cobrado: ao salvar, a cobrança em aberto vira isenta.')
          : `A mensalidade de ${recMesExtenso(mes)} vai sair isenta, sem cobrança, quando o sistema a lançar.`;
  }
  qs('#ipCliente').onchange = atualizar;
  qs('#ipMes').onchange = atualizar;
  atualizar();
  qs('#ipCancel').onclick = closeModal;
  qs('#ipSalvar').onclick = () => {
    const clientId = qs('#ipCliente').value, mes = qs('#ipMes').value;
    if (!clientId || !mes) { alert('Escolha o cliente e o mês.'); return; }
    const ok = programarIsencao({ clientId, mes, indicado: qs('#ipIndicado').value.trim(), usarSaldo: qs('#ipSaldo').checked && !qs('#ipSaldoRow').classList.contains('hidden') });
    if (!ok) return;
    closeModal();
    navigate(currentView === 'recorrencias' ? 'recorrencias' : 'indicacoes');
  };
}

function renderIndicacoes() {
  const clients = getClients();
  const progs = [];
  clients.forEach(c => (c.isencoesProgramadas || []).forEach(p => progs.push({ c, p })));
  progs.sort((a, b) => a.p.mes.localeCompare(b.p.mes) || String(a.c.nome).localeCompare(String(b.c.nome)));
  const programadas = progs.filter(x => !x.p.aplicadaEm);
  const aplicadas = progs.filter(x => x.p.aplicadaEm).reverse();
  const comSaldo = clients.filter(c => (Number(c.isencoesDisponiveis) || 0) > 0);
  const indicados = clients.filter(c => c.indicadoPor && clientById(c.indicadoPor));
  const pl = (n, s, p) => (n === 1 ? s : p);

  const cardProg = ({ c, p }) => {
    const aplicada = !!p.aplicadaEm;
    const temTel = !!(c.telefone && onlyDigits(c.telefone).length >= 10);
    const avisada = c.isencaoAvisada && c.isencaoAvisada.mes === p.mes;
    const cobIsenta = aplicada ? recCobrancaDoMes(c.id, p.mes) : null;
    return `
      <div class="ind-card ${aplicada ? 'ind-feito' : 'ind-isento'}">
        <div class="ind-card-topo">
          <div class="ind-nome">${escapeHtml(c.nome)} <span class="ind-seta">·</span> ${recMesExtenso(p.mes)}</div>
          <span class="stamp-badge ${aplicada ? 'stamp-pausado' : 'stamp-pago'}">${aplicada ? '✓ Aplicada' : '🎁 Programada'}</span>
        </div>
        <div class="ind-quando">${aplicada
          ? `A mensalidade de <b>${recMesExtenso(p.mes)}</b> já foi lançada como isenta (valor zero).`
          : `A mensalidade de <b>${recMesExtenso(p.mes)}</b> vai sair <b>isenta</b>: o sistema lança sozinho no início do mês, sem cobrar.`}</div>
        ${p.indicado ? `<div class="ind-meta"><em>Ganhou por indicar</em> ${escapeHtml(p.indicado)}</div>` : ''}
        <div class="ind-acoes">
          ${temTel && cobIsenta ? `<button class="btn btn-whatsapp btn-sm" data-send-charge="${cobIsenta.id}">${cobIsenta.enviadaEm ? '✓ Enviada · reenviar' : '📲 Enviar mensalidade (isenta)'}</button>`
            : temTel ? `<button class="btn btn-whatsapp btn-sm" data-aviso-isencao="${c.id}" data-aviso-mes="${p.mes}">📲 ${avisada ? 'Gerar mensagem de novo' : 'Gerar mensagem de aviso'}</button>`
                   : `<span class="view-desc" style="margin:0;">Sem WhatsApp cadastrado.</span>`}
          ${avisada ? `<span class="ind-ok">✓ Aviso enviado em ${formatDateBR(c.isencaoAvisada.em)}</span>` : ''}
          <span class="rec-acoes-sec">
            <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver cliente</button>
            <button class="btn btn-ghost btn-sm" data-ind-cancel="${c.id}" data-ind-prog="${p.id}">Cancelar isenção</button>
          </span>
        </div>
      </div>`;
  };

  const cardSaldo = (c) => {
    const n = Number(c.isencoesDisponiveis) || 0;
    return `
      <div class="ind-card">
        <div class="ind-card-topo">
          <div class="ind-nome">${escapeHtml(c.nome)}</div>
          <span class="stamp-badge stamp-pendente">${n} ${pl(n, 'isenção', 'isenções')} sem mês</span>
        </div>
        <div class="ind-quando">Ganhou automaticamente e será usada na <b>próxima mensalidade</b> lançada. Se quiser outro mês, escolha aqui.</div>
        <div class="ind-acoes">
          <button class="btn btn-primary btn-sm" data-ind-nova-cli="${c.id}">Escolher o mês</button>
          <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver cliente</button>
        </div>
      </div>`;
  };

  const cardIndicado = (c) => {
    const indicador = clientById(c.indicadoPor);
    const passos = [
      { ok: true, txt: 'Indicado cadastrado' },
      { ok: !!c.indicacaoPremiada, txt: 'Pagou a 1ª mensalidade' },
      { ok: !!c.indicacaoPremiada, txt: `${escapeHtml(primeiroNome(indicador.nome))} ganhou 1 isenção` }
    ];
    return `
      <div class="ind-card">
        <div class="ind-card-topo">
          <div class="ind-nome">${escapeHtml(c.nome)} <span class="ind-seta">indicado por</span> ${escapeHtml(indicador.nome)}</div>
          <span class="stamp-badge ${c.indicacaoPremiada ? 'stamp-pago' : 'stamp-pendente'}">${c.indicacaoPremiada ? '🎁 Premiada' : 'Aguardando'}</span>
        </div>
        <div class="ind-passos">${passos.map(p => `<span class="ind-passo ${p.ok ? 'feito' : ''}">${p.ok ? '✅' : '⏳'} ${p.txt}</span>`).join('')}</div>
        <div class="ind-acoes">
          <button class="btn btn-ghost btn-sm" data-ind-nova-cli="${indicador.id}" data-ind-indicado="${escapeHtml(c.nome)}">🎁 Cadastrar isenção pra ${escapeHtml(primeiroNome(indicador.nome))}</button>
        </div>
      </div>`;
  };

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Indicações</div>
        <div class="view-desc">Cadastre em qual mês cada cliente ganha a mensalidade isenta. O sistema respeita o mês escolhido ao lançar a cobrança.</div>
      </div>
      <button class="btn btn-primary" id="btnNovaIsencao">+ Cadastrar isenção</button>
    </div>

    <div class="ind-secao-titulo">Isenções programadas <span class="rec-grupo-n">${programadas.length}</span><small>vão sair isentas no mês indicado</small></div>
    ${programadas.length ? programadas.map(cardProg).join('') : `<div class="ind-vazio">Nenhuma isenção programada. Clique em <b>+ Cadastrar isenção</b>, escolha a cliente e o mês (ex.: Dezembro).</div>`}

    ${comSaldo.length ? `
      <div class="ind-secao-titulo" style="margin-top:24px;">Ganharam isenção, sem mês definido <span class="rec-grupo-n">${comSaldo.length}</span><small>serão usadas na próxima mensalidade</small></div>
      ${comSaldo.map(cardSaldo).join('')}` : ''}

    ${aplicadas.length ? `
      <div class="ind-secao-titulo" style="margin-top:24px;">Já aplicadas <span class="rec-grupo-n">${aplicadas.length}</span><small>meses que já saíram isentos</small></div>
      ${aplicadas.map(cardProg).join('')}` : ''}

    <div class="ind-secao-titulo" style="margin-top:24px;">Indicações registradas <span class="rec-grupo-n">${indicados.length}</span><small>quem indicou quem (cadastro do cliente → "Indicado por")</small></div>
    ${indicados.length ? indicados.map(cardIndicado).join('') : `<div class="ind-vazio">Nenhuma indicação registrada no cadastro de clientes.</div>`}
    <div style="height:30px;"></div>
  `;

  qs('#btnNovaIsencao').onclick = () => openIsencaoProgramadaModal();
  qsa('[data-ind-nova-cli]').forEach(b => b.onclick = () => openIsencaoProgramadaModal({ clientId: b.dataset.indNovaCli, indicado: b.dataset.indIndicado || '' }));
  qsa('[data-ind-cancel]').forEach(b => b.onclick = () => cancelarIsencaoProgramada(b.dataset.indCancel, b.dataset.indProg));
  qsa('[data-aviso-isencao]').forEach(b => b.onclick = () => openIsencaoWhatsappModal(b.dataset.avisoIsencao, b.dataset.avisoMes));
  qsa('[data-send-charge]').forEach(b => b.onclick = () => openWhatsappModal(b.dataset.sendCharge));
  qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
}

// ---------- AGENDA / REUNIÕES ----------
// ---------- CALENDÁRIO DA AGENDA (reuniões + vencimentos) ----------
let _agendaMes = null;  // 'AAAA-MM'
let _agendaDia = null;  // 'AAAA-MM-DD'
const MESES_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_SEMANA_CURTO = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

function agendaEventosDoMes(mes) {
  const porDia = {};
  const add = (dia, ev) => { (porDia[dia] = porDia[dia] || []).push(ev); };
  getMeetings().forEach(m => {
    if (m.data && m.data.startsWith(mes) && m.status !== 'cancelada') add(m.data, { tipo: m.status === 'realizada' ? 'reuniao-feita' : 'reuniao' });
  });
  getCharges().forEach(c => {
    if (!c.vencimento || !c.vencimento.startsWith(mes) || c.isenta || !(Number(c.valor) > 0)) return;
    const st = chargeStatus(c);
    add(c.vencimento, { tipo: st === 'pago' ? 'venc-pago' : (st === 'atrasado' ? 'venc-atrasado' : 'venc-pendente') });
  });
  return porDia;
}

function renderAgendaCalendario() {
  const hoje = todayISO();
  if (!_agendaMes) _agendaMes = hoje.slice(0, 7);
  if (!_agendaDia && _agendaMes === hoje.slice(0, 7)) _agendaDia = hoje;
  const [ano, mesNum] = _agendaMes.split('-').map(Number);
  const primeiroDow = new Date(ano, mesNum - 1, 1).getDay();
  const diasNoMes = new Date(ano, mesNum, 0).getDate();
  const porDia = agendaEventosDoMes(_agendaMes);

  const aReceber = getCharges().filter(c => c.vencimento && c.vencimento.startsWith(_agendaMes) && !c.isenta && chargeStatus(c) !== 'pago')
    .reduce((t, c) => t + (Number(c.valor) || 0), 0);

  let celulas = '';
  for (let i = 0; i < primeiroDow; i++) celulas += '<div class="cal-cell cal-vazio"></div>';
  for (let d = 1; d <= diasNoMes; d++) {
    const iso = `${_agendaMes}-${String(d).padStart(2, '0')}`;
    const evs = porDia[iso] || [];
    const dots = evs.slice(0, 5).map(e => `<span class="cal-dot ${e.tipo}"></span>`).join('') + (evs.length > 5 ? `<span class="cal-mais">+${evs.length - 5}</span>` : '');
    celulas += `<button type="button" class="cal-cell${iso === hoje ? ' cal-hoje' : ''}${iso === _agendaDia ? ' cal-sel' : ''}" data-cal-dia="${iso}">
      <span class="cal-num">${d}</span><span class="cal-dots">${dots}</span></button>`;
  }

  return `
    <div class="cal-card">
      <div class="cal-head">
        <button type="button" class="btn btn-ghost btn-sm" id="calPrev" aria-label="Mês anterior">‹</button>
        <div class="cal-titulo">${MESES_PT[mesNum - 1]} de ${ano}</div>
        <button type="button" class="btn btn-ghost btn-sm" id="calNext" aria-label="Próximo mês">›</button>
        <button type="button" class="btn btn-ghost btn-sm" id="calHoje">Hoje</button>
      </div>
      <div class="cal-grid">
        ${DIAS_SEMANA_CURTO.map(n => `<div class="cal-dow">${n}</div>`).join('')}
        ${celulas}
      </div>
      <div class="cal-legenda">
        <span><i class="cal-dot reuniao"></i> Reunião</span>
        <span><i class="cal-dot venc-pendente"></i> Vencimento</span>
        <span><i class="cal-dot venc-atrasado"></i> Atrasado</span>
        <span><i class="cal-dot venc-pago"></i> Pago</span>
        ${aReceber > 0 ? `<span class="cal-total">A receber no mês: <strong>${formatCurrency(aReceber)}</strong></span>` : ''}
      </div>
    </div>
    <div id="agendaDia"></div>
  `;
}

function renderAgendaDia() {
  const box = qs('#agendaDia');
  if (!box) return;
  if (!_agendaDia) { box.innerHTML = ''; return; }
  const [a, m, d] = _agendaDia.split('-').map(Number);
  const titulo = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const reunioes = getMeetings().filter(x => x.data === _agendaDia)
    .sort((x, y) => (x.hora || '').localeCompare(y.hora || ''));
  const cobrancas = getCharges().filter(c => c.vencimento === _agendaDia && !c.isenta);
  box.innerHTML = `
    <div class="cal-dia-head">
      <div class="section-title" style="margin:0; text-transform:capitalize;">${titulo}</div>
      <button type="button" class="btn btn-ghost btn-sm" id="calNovaReuniao">+ Reunião neste dia</button>
    </div>
    ${reunioes.length === 0 && cobrancas.length === 0 ? '<div class="view-desc" style="margin-bottom:26px;">Nada marcado para este dia.</div>' : ''}
    ${reunioes.length ? `<div class="field-label" style="margin:8px 0 6px;">Reuniões</div><div class="ledger" style="margin-bottom:18px;">${reunioes.map(x => renderMeetingRow(x)).join('')}</div>` : ''}
    ${cobrancas.length ? `<div class="field-label" style="margin:8px 0 6px;">Vencimentos</div><div style="margin-bottom:26px;">${renderChargeLedger(cobrancas, { compact: true })}</div>` : ''}
  `;
  // o modal de nova reunião abre com a data de hoje; aqui já vem com o dia selecionado
  const btn = qs('#calNovaReuniao');
  btn.onclick = () => {
    openMeetingModal(null, null, () => renderAgenda());
    const campo = qs('#mData');
    if (campo) campo.value = _agendaDia;
  };
  bindMeetingActions(() => renderAgenda());
  bindChargeActions();
}

function bindAgendaCalendario() {
  const mudaMes = (delta) => {
    let [a, m] = _agendaMes.split('-').map(Number);
    m += delta;
    if (m < 1) { m = 12; a--; }
    if (m > 12) { m = 1; a++; }
    _agendaMes = `${a}-${String(m).padStart(2, '0')}`;
    _agendaDia = null;
    renderAgenda();
  };
  qs('#calPrev').onclick = () => mudaMes(-1);
  qs('#calNext').onclick = () => mudaMes(1);
  qs('#calHoje').onclick = () => { _agendaMes = todayISO().slice(0, 7); _agendaDia = todayISO(); renderAgenda(); };
  qsa('[data-cal-dia]').forEach(b => b.onclick = () => {
    _agendaDia = _agendaDia === b.dataset.calDia ? null : b.dataset.calDia;
    renderAgenda();
  });
  renderAgendaDia();
}

function renderAgenda() {
  const meetings = getMeetings().sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
  const hoje = todayISO();
  const futuras = meetings.filter(m => m.data >= hoje && m.status === 'agendada');
  const passadas = meetings.filter(m => m.data < hoje || m.status !== 'agendada')
    .sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Agenda</div>
        <div class="view-desc">Reuniões e vencimentos de cobranças no calendário</div>
      </div>
      <button class="btn btn-primary" id="btnNovaReuniao">+ Nova reunião</button>
    </div>

    ${renderAgendaCalendario()}

    <div class="section-title">Próximas</div>
    ${futuras.length === 0 ? emptyState('Nada agendado', 'Clique em "Nova reunião" para marcar um compromisso.') : `
      <div class="ledger" style="margin-bottom:30px;">${futuras.map(m => renderMeetingRow(m)).join('')}</div>
    `}

    ${passadas.length > 0 ? `
      <div class="section-title">Histórico</div>
      <div class="ledger">${passadas.map(m => renderMeetingRow(m)).join('')}</div>
    ` : ''}
  `;

  qs('#btnNovaReuniao').onclick = () => openMeetingModal(null, null, () => renderAgenda());
  bindAgendaCalendario();
  bindMeetingActions(() => renderAgenda());
}

function renderMeetingRow(m) {
  const client = m.clientId ? clientById(m.clientId) : null;
  const statusClass = { agendada: 'stamp-pendente', realizada: 'stamp-pago', cancelada: 'stamp-pausado' }[m.status] || 'stamp-pendente';
  const statusLabel = { agendada: 'Agendada', realizada: 'Realizada', cancelada: 'Cancelada' }[m.status] || 'Agendada';
  const contagem = m.status === 'agendada' ? meetingCountdownLabel(m.data) : null;
  return `
    <div class="ledger-row">
      <div class="ledger-main">
        <div class="ledger-title">${escapeHtml(m.titulo)}</div>
        <div class="ledger-sub">${formatDateBR(m.data)}${m.hora ? ' às ' + m.hora : ''}${client ? ' · ' + escapeHtml(client.nome) : ''}${m.local ? ' · ' + escapeHtml(m.local) : ''}</div>
      </div>
      ${contagem ? `<span class="stamp-badge stamp-pausado">${contagem}</span>` : ''}
      <span class="stamp-badge ${statusClass}">${statusLabel}</span>
      <div class="ledger-actions">
        ${m.status === 'agendada' ? `
          <button class="btn btn-ghost btn-sm" data-edit-meeting="${m.id}">Editar</button>
          ${client ? `<button class="btn btn-whatsapp btn-sm" data-remind-meeting="${m.id}">Lembrete</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-done-meeting="${m.id}">Realizada</button>
          <button class="btn btn-ghost btn-sm" data-cancel-meeting="${m.id}">Cancelar</button>
        ` : ''}
        <button class="btn btn-danger btn-sm" data-del-meeting="${m.id}">Excluir</button>
      </div>
    </div>
  `;
}

function bindMeetingActions(afterChange) {
  qsa('[data-edit-meeting]').forEach(b => b.onclick = () => openMeetingModal(b.dataset.editMeeting, null, afterChange));
  qsa('[data-remind-meeting]').forEach(b => b.onclick = () => openMeetingWhatsappModal(b.dataset.remindMeeting));
  qsa('[data-done-meeting]').forEach(b => b.onclick = () => {
    const meetings = getMeetings();
    const idx = meetings.findIndex(m => m.id === b.dataset.doneMeeting);
    meetings[idx].status = 'realizada';
    saveMeetings(meetings);
    afterChange();
  });
  qsa('[data-cancel-meeting]').forEach(b => b.onclick = () => {
    const meetings = getMeetings();
    const idx = meetings.findIndex(m => m.id === b.dataset.cancelMeeting);
    meetings[idx].status = 'cancelada';
    saveMeetings(meetings);
    afterChange();
  });
  qsa('[data-del-meeting]').forEach(b => b.onclick = () => {
    if (confirm('Excluir esta reunião?')) {
      saveMeetings(getMeetings().filter(m => m.id !== b.dataset.delMeeting));
      afterChange();
    }
  });
}

function openMeetingModal(meetingId, presetClientId, onSaved) {
  const clients = getClients();
  const editing = meetingId ? getMeetings().find(m => m.id === meetingId) : null;
  const selectedClient = editing ? editing.clientId : presetClientId;

  openModal(`
    <div class="modal-title">${editing ? 'Editar reunião' : 'Nova reunião'}</div>
    <form id="meetingForm">
      <div class="field">
        <label class="field-label">Título / assunto</label>
        <input class="input" id="mTitulo" placeholder="Ex: Alinhamento do projeto" required value="${editing ? escapeHtml(editing.titulo) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Cliente (opcional)</label>
        <select class="input" id="mCliente">
          <option value="">— nenhum —</option>
          ${clients.map(c => `<option value="${c.id}" ${selectedClient === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Data</label>
          <input class="input" type="date" id="mData" required value="${editing ? editing.data : todayISO()}">
        </div>
        <div class="field">
          <label class="field-label">Hora</label>
          <input class="input" type="time" id="mHora" value="${editing ? (editing.hora || '') : ''}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Local / link (opcional)</label>
        <input class="input" id="mLocal" placeholder="Ex: Google Meet, escritório..." value="${editing ? escapeHtml(editing.local || '') : ''}">
      </div>
      <div class="field">
        <label class="field-label">Notas (opcional)</label>
        <textarea class="input" id="mNotas" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.notas || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelMeeting">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Agendar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelMeeting').onclick = closeModal;
  qs('#meetingForm').onsubmit = (e) => {
    e.preventDefault();
    const meetings = getMeetings();
    const data = {
      titulo: qs('#mTitulo').value.trim(),
      clientId: qs('#mCliente').value || null,
      data: qs('#mData').value,
      hora: qs('#mHora').value,
      local: qs('#mLocal').value.trim(),
      notas: qs('#mNotas').value.trim()
    };
    if (editing) {
      const idx = meetings.findIndex(m => m.id === editing.id);
      meetings[idx] = { ...editing, ...data };
    } else {
      meetings.push({ id: uid(), status: 'agendada', ...data });
    }
    saveMeetings(meetings);
    closeModal();
    if (onSaved) onSaved(); else navigate(currentView);
  };
}

// ---------- ENVIO WHATSAPP ----------
// obs: WhatsApp usa *asterisco* pra deixar o texto em negrito
// Aviso de bloqueio + rodapé de mensagem automática (entram nas mensagens de cobrança)
const AVISO_BLOQUEIO_TEXTO =
`⚠️ Sem o pagamento identificado até o vencimento, o sistema é *bloqueado* e só é liberado após a identificação.`;

function emitidaEmLabel(d) {
  d = d || new Date();
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} - ${p(d.getHours())}:${p(d.getMinutes())}h`;
}
function rodapeAutomaticoTexto() {
  return `_Mensagem enviada pelo Netbug, agente virtual de IA de Dalton Neres | Developer._\n_Emitida em: ${emitidaEmLabel()}_`;
}

// Cobrança dividida (ex.: escola com duas responsáveis): discrimina a parte de cada uma.
function linhaDivisaoCobranca(charge, client) {
  if (!client || !client.cobrancaDividida || !client.divisao) return '';
  const total = Number(charge.valor) || 0;
  if (charge.isenta || !(total > 0)) return '';
  const d = client.divisao;
  const parte1 = Math.round(total * (Number(d.pct1) || 50)) / 100;
  const parte2 = Math.round((total - parte1) * 100) / 100;
  return `👥 *Cobrança dividida:*\n   • ${d.nome1}: *${formatCurrency(parte1)}*\n   • ${d.nome2}: *${formatCurrency(parte2)}*\n`;
}

// Cliente "usa sistema"? Se o cadastro já tem a marcação, vale ela; senão deduz pelo plano.
function clienteUsaSistema(client) {
  if (!client) return false;
  if (typeof client.usaSistema === 'boolean') return client.usaSistema;
  return /sistema|painel|e-?commerce/i.test(String(client.plano || ''));
}

const MODELO_COBRANCA_PADRAO =
`{primeiro_nome}, segue em anexo a cobrança ({descricao}) com vencimento em *{vencimento_data}*.

{divisao}Os dados para pagamento estão no arquivo.

{aviso_bloqueio}

{rodape_automatico}`;

// Cobrança paga SÓ no cartão: vai só a mensagem (texto com o link), sem PDF.
// Duas variações: mensalidade (pode bloquear o sistema) e contratação/parcela (não tem como bloquear).
// O tipo escolhido ao lançar a cobrança ("Tipo da cobrança") manda na mensagem:
//   mensalidade / mensalidade_recorrente -> mensagem de mensalidade (com aviso de bloqueio)
//   unica / contratacao_inicial / contratacao_final -> sem aviso de bloqueio
// Cobranças antigas (ou lançadas sozinhas todo mês) não têm esse campo: valem recorrente / tipo 'mensalidade'.
const TIPOS_COBRANCA_ROTULO = {
  unica: 'Cobrança única',
  mensalidade: 'Mensalidade',
  mensalidade_recorrente: 'Mensalidade recorrente',
  contratacao_inicial: 'Contratação inicial',
  contratacao_final: 'Contratação final'
};
function cobrancaEhMensalidade(charge) {
  if (!charge) return false;
  if (charge.tipoCobranca) return charge.tipoCobranca === 'mensalidade' || charge.tipoCobranca === 'mensalidade_recorrente';
  return !!(charge.recorrente || charge.tipo === 'mensalidade');
}

function cobrancaSoCartao(charge) {
  const f = (charge && charge.formasPagamento) || [];
  return f.includes('cartao') && !f.includes('pix') && !f.includes('boleto');
}

const MODELO_CARTAO_MENSALIDADE =
`{primeiro_nome}, sua mensalidade ({descricao}) de {valor} vence em *{vencimento_data}*.
{divisao}{pagamento}

{aviso_bloqueio}

{rodape_automatico}`;

const MODELO_CARTAO_CONTRATACAO =
`{primeiro_nome}, pagamento de {descricao}: {valor}, com vencimento em *{vencimento_data}*.
{divisao}{pagamento}

{rodape_automatico}`;

function renderTemplate(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (m, key) => (vars[key] != null ? vars[key] : ''));
}

// Cobrança de cliente recorrente (mensalidade)
function clienteEhRecorrente(charge, client) {
  return !!(charge && (charge.recorrente || (client && client.recorrente)));
}
function pixChaveRotulo(chave) {
  const aleatoria = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(chave || '').trim());
  return aleatoria ? 'Chave PIX (aleatória)' : 'Chave PIX';
}

const MODELO_RECORRENTE_PADRAO =
`{primeiro_nome}, segue em anexo a mensalidade com vencimento em *{vencimento_data}*.

{divisao}Os dados para pagamento estão no arquivo.

{aviso_bloqueio}

{rodape_automatico}`;

// Modelos salvos antes desta versão (com a "montoeira" de avisos) são ignorados
// em favor do novo padrão enxuto; ao salvar de novo, vale o que a pessoa escrever.
const MODELO_VERSAO = 4;
// Modelos salvos com a saudação antiga ("Prezado cliente, segue..." / "Olá, nome!") passam a começar direto pelo primeiro nome.
function saudacaoComNome(t) { return String(t).replace(/Prezado cliente,\s+segue/g, '{primeiro_nome}, segue').replace(/Olá, \{primeiro_nome\}! Segue/g, '{primeiro_nome}, segue'); }
function modeloCobrancaAtual(s) {
  return (s.modeloVersao === MODELO_VERSAO && s.modeloCobranca) ? saudacaoComNome(s.modeloCobranca) : MODELO_COBRANCA_PADRAO;
}
function modeloRecorrenteAtual(s) {
  return (s.modeloVersao === MODELO_VERSAO && s.modeloCobrancaRecorrente) ? saudacaoComNome(s.modeloCobrancaRecorrente) : MODELO_RECORRENTE_PADRAO;
}

function buildLinhasPagamento(charge, settings) {
  // Compatibilidade: cobranças criadas antes dessa opção existir não têm
  // "formasPagamento" salvo — nesse caso, mantém o comportamento de sempre
  // mostrar a chave PIX (se configurada), igual funcionava antes.
  const client = charge.clientId ? clientById(charge.clientId) : null;
  const cfgPix = pixConfigParaCliente(client);
  const formas = charge.formasPagamento || [];
  const ehRecorr = clienteEhRecorrente(charge, client);
  let linhas = '';
  if (chargeAceitaPix(charge, client) && cfgPix.chaveExibida) {
    linhas += `\n💳 ${pixChaveRotulo(cfgPix.chaveExibida)}: *${cfgPix.chaveExibida}*`;
    linhas += `\n🏦 Banco: *${cfgPix.banco}*`;
    linhas += `\n👤 Titular: *${cfgPix.titular}*`;
  }

  if (formas.includes('cartao')) {
    linhas += charge.linkPagamentoCartao
      ? `\n💳 Link para pagar no cartão (crédito/débito): ${charge.linkPagamentoCartao}`
      : (ehRecorr
        ? `\n💳 O link para pagar esta mensalidade no cartão te envio por aqui assim que estiver pronto.`
        : `\n💳 Também aceito cartão de crédito/débito.`);
  }
  if (formas.includes('boleto')) {
    if (charge.boletoLink) linhas += `\n🧾 Boleto: ${charge.boletoLink}`;
    if (charge.boletoCodigo) linhas += `\n🔢 Código de barras: *${charge.boletoCodigo}*`;
    if (!charge.boletoLink && !charge.boletoCodigo) linhas += ehRecorr
      ? `\n🧾 O boleto desta mensalidade te envio por aqui assim que estiver pronto.`
      : `\n🧾 Também aceito boleto (te mando os dados à parte).`;
  }
  if (formas.includes('dinheiro')) {
    linhas += `\n💵 Também aceito em dinheiro.`;
  }
  return linhas;
}

function montarVariaveisMensagemCobranca(charge, client, settings) {
  const quemFala = settings.seuNome ? `Aqui quem fala é *${settings.seuNome}*.` : '';
  const status = chargeStatus(charge);
  const atraso = ''; // cobra uma vez só: sem texto de cobrança repetida/atraso
  const pagamento = buildLinhasPagamento(charge, settings);
  return {
    nome: client.nome,
    primeiro_nome: primeiroNome(client.nome) || 'cliente',
    quem_fala: quemFala,
    descricao: charge.descricao,
    valor: `*${formatCurrency(charge.valor)}*`,
    vencimento_data: formatDateBR(charge.vencimento),
    vencimento_relativo: vencimentoRelativoLabel(charge.vencimento),
    atraso,
    pagamento,
    competencia: charge.competencia ? competenciaLabel(charge.competencia) : String(charge.vencimento || '').slice(5, 7) + '/' + String(charge.vencimento || '').slice(0, 4),
    plano: (client && client.plano) || '',
    divisao: linhaDivisaoCobranca(charge, client),
    // Bloqueio só existe em mensalidade; contratação inicial/final não tem como desativar o sistema.
    aviso_bloqueio: cobrancaEhMensalidade(charge) ? AVISO_BLOQUEIO_TEXTO : '',
    rodape_automatico: rodapeAutomaticoTexto()
  };
}

// Mensalidade recorrente que saiu isenta: mesma mensagem de sempre da mensalidade
// (vai com o PDF em anexo), mas com o valor definido como isento e sem dados de pagamento.
function buildMensagemMensalidadeIsenta(charge, client) {
  const comp = charge.competencia ? recMesExtenso(charge.competencia) : '';
  const prog = (client.isencoesProgramadas || []).find(p => p.mes === charge.competencia);
  const indicados = prog && prog.indicado
    ? [primeiroNome(prog.indicado)]
    : getClients().filter(x => x.indicadoPor === client.id && x.indicacaoPremiada).map(x => primeiroNome(x.nome));
  const porQuem = indicados.length ? ` pela indicação de ${indicados.join(' e ')}` : ' pela sua indicação';
  const planoValor = Number(charge.valorOriginal) || Number(client.valorPlano) || 0;
  return `${nomeCurto(client)}, segue em anexo a mensalidade${comp ? ' de *' + comp + '*' : ''} com vencimento em *${formatDateBR(charge.vencimento)}*.` +
    `\n\nEla está *isenta* neste mês${planoValor > 0 ? ` (valor do plano: ${formatCurrency(planoValor)})` : ''}, como agradecimento${porQuem}. 🎁 *Não há nada a pagar.*` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildMessage(charge, client) {
  if (charge && charge.isenta) return buildMensagemMensalidadeIsenta(charge, client);
  const settings = getSettings();
  const ehMensalidade = cobrancaEhMensalidade(charge);
  let modelo;
  if (cobrancaSoCartao(charge)) {
    modelo = ehMensalidade ? MODELO_CARTAO_MENSALIDADE : MODELO_CARTAO_CONTRATACAO;
  } else {
    // Cliente de mensalidade recorrente tem texto próprio (Configurações → Mensagem de mensalidade)
    modelo = ehMensalidade ? modeloRecorrenteAtual(settings) : modeloCobrancaAtual(settings);
    if (!modelo.includes('{divisao}')) {
      modelo = /\{valor\}.*\n/.test(modelo)
        ? modelo.replace(/(\{valor\}.*\n)/, '$1{divisao}')
        : modelo + '\n\n{divisao}';
    }
    if (ehMensalidade && !modelo.includes('{aviso_bloqueio}')) modelo += '\n\n{aviso_bloqueio}';
    if (!modelo.includes('{rodape_automatico}')) modelo += '\n\n{rodape_automatico}';
  }
  // Linhas vazias (ex.: sem aviso de bloqueio) não deixam buraco na mensagem.
  return renderTemplate(modelo, montarVariaveisMensagemCobranca(charge, client, settings))
    .replace(/\n{3,}/g, '\n\n').trim();
}

// Cobrança é enviada uma vez só: guarda quando foi enviada.
function marcarCobrancaEnviada(chargeId) {
  const lista = getCharges().slice();
  const i = lista.findIndex(c => c.id === chargeId);
  if (i < 0 || lista[i].enviadaEm) return;
  lista[i] = { ...lista[i], enviadaEm: new Date().toISOString() };
  saveCharges(lista);
}

function openWhatsappModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  const client = charge.clientId ? clientById(charge.clientId) : { nome: charge.avulsoNome, telefone: charge.avulsoTelefone };
  if (!client || !client.telefone) { alert('Essa cobrança não tem um WhatsApp válido pra enviar.'); return; }
  if (charge.enviadaEm && !confirm(`Esta cobrança já foi enviada em ${dataHoraBR(charge.enviadaEm)}. A cobrança é feita uma vez só — enviar de novo mesmo assim?`)) return;
  const falta = chargeFaltaDados(charge);
  if (falta.length && !confirm(`Essa cobrança ainda está sem ${falta.map(k => FALTA_LABEL[k]).join(' e ')}. Enviar assim mesmo?\n\n(Cancelar = voltar e anexar primeiro, no botão da cobrança.)`)) return;
  openSendWhatsappModal(`Enviar cobrança — ${client.nome}`, client, buildMessage(charge, client), () => marcarCobrancaEnviada(chargeId), cobrancaSoCartao(charge) ? {} : { pdf: () => gerarCobrancaPDF(chargeId) });
}

function buildMeetingMessage(meeting, client) {
  const settings = getSettings();
  const quemFala = settings.seuNome ? settings.seuNome : '';
  const contagem = meetingCountdownLabel(meeting.data);
  const linhaContagem = contagem === 'Hoje' ? '\n⏰ *É hoje!*'
    : contagem === 'Amanhã' ? '\n⏰ *É amanhã!*'
    : contagem ? `\n⏰ *${contagem}*` : '';
  return `👋 Olá, *${client.nome}*! ${quemFala ? 'Aqui quem fala é *' + quemFala + '*.' : ''}` +
    `\n\n🗓️ Passando pra lembrar da nossa reunião: *${meeting.titulo}*` +
    `\n📅 Data: *${formatDateBR(meeting.data)}${meeting.hora ? ' às ' + meeting.hora : ''}*` +
    `${linhaContagem}` +
    `${meeting.local ? '\n📍 Local/link: ' + meeting.local : ''}` +
    `\n\n😊 Qualquer imprevisto, me avisa por aqui. Até lá!` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildBirthdayMessage(client) {
  const settings = getSettings();
  const quemFala = settings.seuNome ? settings.seuNome : '';
  return `🎉 Feliz aniversário, *${client.nome}*! 🎂` +
    `\n\nDesejo um dia incrível, cheio de alegria e realizações!` +
    `${quemFala ? '\nUm abraço, *' + quemFala + '*.' : ''}` +
    `\n\n🥳🎈` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

// ---------- RECIBO, BLOQUEIO E LIBERAÇÃO ----------
function nomeCurto(client) { return primeiroNome(client && client.nome) || 'Cliente'; }

function buildReciboMessage(charge, client) {
  return `${nomeCurto(client)}, pagamento de ${formatCurrency(charge.valor)} (${charge.descricao || 'cobrança'}) identificado. Segue o recibo em anexo.` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildBloqueioMessage(client) {
  const pend = cobrancaNaoIdentificada(client);
  const motivo = pend
    ? ` por falta de identificação do pagamento (${pend.descricao || 'cobrança'}, venceu em ${formatDateBR(pend.vencimento)}, ${formatCurrency(pend.valor)})`
    : ' por falta de identificação do pagamento';
  return `${nomeCurto(client)}, o sistema foi *bloqueado*${motivo}.` +
    `\n\nAssim que o pagamento for identificado, a liberação é feita em até 48h. Se já pagou, envie o comprovante por aqui.` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function buildLiberacaoMessage(client) {
  return `${nomeCurto(client)}, pagamento identificado. O sistema foi *liberado*.` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

// ---------- AVISO DE MENSALIDADE ISENTA (indicação) ----------
// Mês em que a próxima isenção do cliente vai ser usada: se já existe uma
// mensalidade isenta lançada que ainda não foi avisada, é ela; senão, é a próxima
// mensalidade recorrente que o sistema vai lançar.
function isencaoMesAlvo(c) {
  const mesHoje = todayISO().slice(0, 7);
  const ja = getCharges()
    .filter(ch => ch.clientId === c.id && ch.isenta && ch.competencia)
    .sort((a, b) => b.competencia.localeCompare(a.competencia))[0];
  if (ja && ja.competencia >= mesHoje) return { mes: ja.competencia, lancada: true, charge: ja };
  const prog = (c.isencoesProgramadas || []).filter(p => !p.aplicadaEm).sort((a, b) => a.mes.localeCompare(b.mes))[0];
  if (prog) return { mes: prog.mes, lancada: false, programada: true, charge: null };
  if ((Number(c.isencoesDisponiveis) || 0) > 0) {
    let mes = c.recorrenciaUltimoMes ? proximoMesISO(c.recorrenciaUltimoMes) : (c.recorrenciaInicio || mesHoje);
    if (mes < mesHoje) mes = mesHoje;
    return { mes, lancada: false, charge: null };
  }
  return null;
}

function buildIsencaoMessage(client, mes) {
  const progMes = (client.isencoesProgramadas || []).find(p => p.mes === mes);
  const indicados = progMes && progMes.indicado
    ? [primeiroNome(progMes.indicado)]
    : getClients().filter(x => x.indicadoPor === client.id && x.indicacaoPremiada).map(x => primeiroNome(x.nome));
  const porQuem = indicados.length ? ` pela indicação de ${indicados.join(' e ')}` : ' pela sua indicação';
  const valor = Number(client.valorPlano) > 0 ? ` (${formatCurrency(client.valorPlano)})` : '';
  const proximo = proximoMesISO(mes);
  return `${nomeCurto(client)}, uma boa notícia! 🎉` +
    `\n\nComo agradecimento${porQuem}, a sua mensalidade de *${recMesExtenso(mes)}*${valor} está *isenta*. Você não precisa pagar nada neste mês.` +
    `\n\nA cobrança volta ao normal em *${recMesExtenso(proximo)}*. Obrigado pela confiança!` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function openIsencaoWhatsappModal(clientId, mes) {
  const cli = clientById(clientId);
  if (!cli) return;
  if (!cli.telefone) { alert(`${cli.nome} não tem WhatsApp cadastrado pra receber o aviso.`); return; }
  const alvo = mes || (isencaoMesAlvo(cli) || {}).mes || todayISO().slice(0, 7);
  openSendWhatsappModal(`Avisar mensalidade isenta — ${cli.nome}`, cli, buildIsencaoMessage(cli, alvo), () => {
    saveClients(getClients().map(x => x.id === cli.id ? { ...x, isencaoAvisada: { mes: alvo, em: todayISO() } } : x));
    navigate(currentView);
  });
}

function openReciboWhatsappModal(chargeId) {
  const charge = getCharges().find(c => c.id === chargeId);
  if (!charge) return;
  const client = charge.clientId ? clientById(charge.clientId) : { nome: charge.avulsoNome, telefone: charge.avulsoTelefone };
  if (!client || !client.telefone) { alert('Essa cobrança não tem um WhatsApp válido pra enviar o recibo.'); return; }
  openSendWhatsappModal(`Enviar recibo — ${client.nome}`, client, buildReciboMessage(charge, client), null,
    { pdf: () => montarReciboPDF(chargeId), pdfLabel: 'Arquivo PDF do recibo' });
}

// tipo: 'bloqueio' | 'liberacao'
function openAvisoSistemaWhatsappModal(clientId, tipo) {
  const cli = clientById(clientId);
  if (!cli) return;
  if (!cli.telefone) { alert(`${cli.nome} não tem WhatsApp cadastrado pra receber o aviso.`); return; }
  const bloqueio = tipo === 'bloqueio';
  openSendWhatsappModal(`${bloqueio ? 'Avisar bloqueio' : 'Avisar liberação'} — ${cli.nome}`, cli,
    bloqueio ? buildBloqueioMessage(cli) : buildLiberacaoMessage(cli));
}

function openMeetingWhatsappModal(meetingId) {
  const meeting = getMeetings().find(m => m.id === meetingId);
  const client = meeting.clientId ? clientById(meeting.clientId) : null;
  if (!client) { alert('Essa reunião não tem cliente vinculado.'); return; }
  openSendWhatsappModal(`Enviar lembrete — ${client.nome}`, client, buildMeetingMessage(meeting, client));
}

// opts.pdf (opcional): função que devolve { blob, filename } — usada na cobrança em PDF.
// O WhatsApp não aceita anexar arquivo por link (wa.me): no celular usamos o menu
// "Compartilhar" do sistema (leva PDF + texto); no computador baixamos o PDF e
// abrimos a conversa com a mensagem pronta, e você arrasta o PDF para ela.
function openSendWhatsappModal(title, client, defaultMsg, onSent, opts) {
  opts = opts || {};
  const temPdf = typeof opts.pdf === 'function';
  openModal(`
    <div class="modal-title">${escapeHtml(title)}</div>
    ${temPdf ? `<div class="field"><label class="field-label">${escapeHtml(opts.pdfLabel || 'Arquivo PDF da cobrança')}</label><div class="view-desc" id="waPdfStatus" style="margin:0;">Gerando o PDF…</div></div>` : ''}
    <div class="field">
      <label class="field-label">Mensagem (pode editar antes de enviar)</label>
      <textarea class="input" id="waMsg" style="min-height:170px;">${escapeHtml(defaultMsg)}</textarea>
    </div>
    <div class="field">
      <label class="field-label">Número do WhatsApp</label>
      <input class="input" id="waPhone" value="${escapeHtml(client.telefone)}">
    </div>
    ${temPdf ? `<p class="view-desc" style="margin:0 0 12px;">📱 No celular, use <b>Enviar PDF + mensagem</b> e escolha o contato no WhatsApp. 💻 No computador, <b>Abrir WhatsApp</b> baixa o PDF e abre a conversa com a mensagem pronta — é só arrastar o PDF para ela.</p>` : ''}
    <div class="modal-actions" style="flex-wrap:wrap;">
      <button type="button" class="btn btn-ghost" id="btnCancelWa">Não enviar agora</button>
      ${temPdf ? `<button type="button" class="btn btn-ghost" id="btnBaixarPdf" disabled>⬇️ Baixar PDF</button>
      <button type="button" class="btn btn-whatsapp hidden" id="btnShareWa" disabled>📎 Enviar PDF + mensagem</button>` : ''}
      <button type="button" class="btn btn-whatsapp" id="btnOpenWa">${temPdf ? 'Abrir WhatsApp' : 'Enviar no WhatsApp'}</button>
    </div>
  `);
  qs('#btnCancelWa').onclick = closeModal;

  let pdfFile = null, pdfErro = null;
  const pdfPronto = temPdf
    ? Promise.resolve().then(() => opts.pdf()).then(r => {
        pdfFile = new File([r.blob], r.filename, { type: 'application/pdf' });
        const st = qs('#waPdfStatus'); if (st) st.textContent = '✓ ' + r.filename;
        const b = qs('#btnBaixarPdf'); if (b) b.disabled = false;
        const sh = qs('#btnShareWa');
        if (sh && navigator.canShare && navigator.canShare({ files: [pdfFile] })) { sh.classList.remove('hidden'); sh.disabled = false; }
      }).catch(err => {
        console.error(err); pdfErro = err;
        const st = qs('#waPdfStatus'); if (st) st.textContent = '⚠️ Não consegui gerar o PDF: ' + (err && err.message ? err.message : err);
      })
    : Promise.resolve();

  const telefoneOk = () => {
    const phone = onlyDigits(qs('#waPhone').value);
    if (phone.length < 10) { alert('Número de WhatsApp inválido.'); return null; }
    return phone;
  };

  if (temPdf) {
    qs('#btnBaixarPdf').onclick = () => { if (pdfFile) baixarArquivo(pdfFile, pdfFile.name); };
    qs('#btnShareWa').onclick = async () => {
      if (!pdfFile) return;
      try {
        await navigator.share({ files: [pdfFile], text: qs('#waMsg').value });
        closeModal();
        if (onSent) onSent();
      } catch (err) {
        if (err && err.name !== 'AbortError') alert('Não consegui abrir o compartilhamento: ' + err.message);
      }
    };
  }

  qs('#btnOpenWa').onclick = async () => {
    const phone = telefoneOk(); if (!phone) return;
    if (temPdf) {
      await pdfPronto;
      if (pdfErro && !confirm('O PDF não foi gerado. Enviar só a mensagem mesmo assim?')) return;
    }
    // abre a conversa primeiro (sem ser bloqueado como pop-up) e só depois baixa o PDF
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(qs('#waMsg').value)}`, '_blank');
    if (temPdf && pdfFile) baixarArquivo(pdfFile, pdfFile.name);
    closeModal();
    if (onSent) onSent();
  };
}

// ---------- SERVIÇOS, MENSALIDADES E ORÇAMENTOS (tela única com abas) ----------
function renderServicos() {
  const servicos = getServicos();
  const planos = getMensalidades();
  const recorrentes = getClients().filter(recorrenteAtivo);
  const receitaMensal = recorrentes.reduce((sum, c) => sum + (Number(c.valorPlano) || 0), 0);
  const orcAbertos = getOrcamentos().filter(o => ['nao_enviado', 'enviado', 'aguardando_retorno'].includes(o.status || 'nao_enviado')).length;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Serviços</div>
        <div class="view-desc">Catálogo, planos de suporte recorrentes e orçamentos — tudo num lugar só</div>
      </div>
    </div>

    <div class="cards-grid">
      <div class="stat-card">
        <div class="stat-label">Serviços no catálogo</div>
        <div class="stat-value">${servicos.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Planos de mensalidade</div>
        <div class="stat-value">${planos.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Recorrente / mês</div>
        <div class="stat-value emerald">${formatCurrency(receitaMensal)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Orçamentos em aberto</div>
        <div class="stat-value amber">${orcAbertos}</div>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button class="tab-btn ${_servicosTab === 'catalogo' ? 'active' : ''}" data-tab="catalogo" role="tab">Catálogo <span class="tab-count">${servicos.length}</span></button>
      <button class="tab-btn ${_servicosTab === 'mensalidades' ? 'active' : ''}" data-tab="mensalidades" role="tab">Mensalidades <span class="tab-count">${planos.length}</span></button>
      <button class="tab-btn ${_servicosTab === 'orcamentos' ? 'active' : ''}" data-tab="orcamentos" role="tab">Orçamentos <span class="tab-count">${getOrcamentos().length}</span></button>
    </div>

    <div id="tabContent"></div>
  `;

  qsa('.tab-btn').forEach(b => b.onclick = () => {
    _servicosTab = b.dataset.tab;
    renderServicos();
  });

  if (_servicosTab === 'mensalidades') renderTabMensalidades();
  else if (_servicosTab === 'orcamentos') renderTabOrcamentos();
  else renderTabCatalogo();
}

function renderTabCatalogo() {
  const servicos = getServicos();

  qs('#tabContent').innerHTML = `
    <div class="tab-toolbar">
      <div class="view-desc" style="margin:0;">Os serviços que você oferece e os preços de cada um</div>
      <div class="tab-actions">
        ${servicos.length > 0 ? `<button class="btn btn-ghost" id="btnSyncServicos">🔄 Atualizar valores</button>` : ''}
        <button class="btn btn-primary" id="btnNovoServico">+ Novo serviço</button>
      </div>
    </div>

    ${servicos.length === 0 ? `
      <div class="section-title">Catálogo sugerido</div>
      <p class="view-desc" style="margin-bottom:14px;">
        Comecei com os serviços que você já oferece. Os que já têm preço definido
        (baseado na proposta da Ana Luiza) já vêm prontos; os outros ficam sem
        preço — você define ao adicionar, ou depois clicando em "Editar".
      </p>
      <div class="ledger" style="margin-bottom:20px;">
        ${SERVICOS_SUGERIDOS.map((s, i) => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(s.nome)}</div>
              <div class="ledger-sub">${escapeHtml(s.descricao)}</div>
            </div>
            ${s.precoUnico != null || s.precoMensal != null
              ? `<span class="stamp-badge stamp-pago">${s.precoUnico != null ? formatCurrency(s.precoUnico) + ' único' : ''}${s.precoUnico != null && s.precoMensal != null ? ' + ' : ''}${s.precoMensal != null ? formatCurrency(s.precoMensal) + '/mês' : ''}</span>`
              : `<span class="stamp-badge stamp-pendente">sem preço ainda</span>`}
            <div class="ledger-actions">
              <button class="btn btn-primary btn-sm" data-add-sugerido="${i}">+ Adicionar</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-ghost btn-sm" id="btnAddTodosSugeridos" style="margin-bottom:30px;">+ Adicionar todos de uma vez</button>
    ` : `
      <div class="section-title">Catálogo de serviços</div>
      <div class="ledger" style="margin-bottom:30px;">
        ${servicos.map(s => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(s.nome)}</div>
              ${s.descricao ? `<div class="ledger-sub">${escapeHtml(s.descricao)}</div>` : ''}
            </div>
            ${s.precoUnico != null || s.precoMensal != null
              ? `<span class="stamp-badge stamp-pago">${s.precoUnico != null ? formatCurrency(s.precoUnico) + ' único' : ''}${s.precoUnico != null && s.precoMensal != null ? ' + ' : ''}${s.precoMensal != null ? formatCurrency(s.precoMensal) + '/mês' : ''}</span>`
              : `<span class="stamp-badge stamp-pendente">sem preço ainda</span>`}
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-servico="${s.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-servico="${s.id}">Excluir</button>
            </div>
          </div>
        `).join('')}
      </div>
    `}


  `;

  qs('#btnNovoServico').onclick = () => openServiceModal();
  const btnSyncServicos = qs('#btnSyncServicos');
  if (btnSyncServicos) btnSyncServicos.onclick = () => sincronizarServicosSugeridos();
  qsa('[data-add-sugerido]').forEach(b => b.onclick = () => {
    const s = SERVICOS_SUGERIDOS[Number(b.dataset.addSugerido)];
    saveServicos([...getServicos(), { id: uid(), ...s }]);
    renderServicos();
  });
  const btnTodos = qs('#btnAddTodosSugeridos');
  if (btnTodos) btnTodos.onclick = () => {
    saveServicos([...getServicos(), ...SERVICOS_SUGERIDOS.map(s => ({ id: uid(), ...s }))]);
    renderServicos();
  };
  qsa('[data-edit-servico]').forEach(b => b.onclick = () => openServiceModal(b.dataset.editServico));
  qsa('[data-del-servico]').forEach(b => b.onclick = () => {
    if (confirm('Excluir este serviço do catálogo?')) {
      saveServicos(getServicos().filter(s => s.id !== b.dataset.delServico));
      renderServicos();
    }
  });
}

function renderTabOrcamentos() {
  const servicos = getServicos();
  const orcamentos = getOrcamentos().slice().reverse();

  qs('#tabContent').innerHTML = `
    <div class="tab-toolbar">
      <div class="view-desc" style="margin:0;">Monte orçamentos e mande pelo WhatsApp</div>
      <div class="tab-actions">
        <button class="btn btn-ghost" id="btnOrcamentoSimples">✏️ Orçamento simples</button>
        <button class="btn btn-whatsapp" id="btnGerarOrcamento" ${servicos.length === 0 ? 'disabled title="Cadastre pelo menos um serviço primeiro"' : ''}>💬 Orçamento pelo catálogo</button>
      </div>
    </div>

    <div class="section-title" style="display:flex; align-items:center; justify-content:space-between;">
      <span>Histórico de orçamentos</span>
      ${orcamentos.length > 0 ? `
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm ${_orcamentoView === 'lista' ? 'btn-primary' : 'btn-ghost'}" id="btnViewLista">Lista</button>
          <button class="btn btn-sm ${_orcamentoView === 'funil' ? 'btn-primary' : 'btn-ghost'}" id="btnViewFunil">Funil</button>
        </div>
      ` : ''}
    </div>
    ${orcamentos.length === 0 ? emptyState('Nenhum orçamento ainda', 'Clique em "Orçamento pelo catálogo" ou "Orçamento simples" pra montar o primeiro.') : `
      <div class="orcamento-status-resumo">
        ${STATUS_ORCAMENTO.map(s => {
          const qtd = orcamentos.filter(o => (o.status || 'nao_enviado') === s.id).length;
          return qtd > 0 ? `<span class="stamp-badge ${s.classe}">${qtd} · ${s.label}</span>` : '';
        }).join('')}
      </div>

      ${(() => {
        const seguirCom = orcamentos.filter(o => {
          const st = o.status || 'nao_enviado';
          if (st !== 'enviado' && st !== 'aguardando_retorno') return false;
          const dias = daysUntil(o.atualizadoEm || o.criadoEm);
          return dias <= -3;
        });
        if (seguirCom.length === 0) return '';
        return `
          <div class="followup-banner">
            <strong>🔔 ${seguirCom.length} orçamento${seguirCom.length > 1 ? 's' : ''} sem novidade há 3+ dias:</strong>
            ${seguirCom.map(o => `<span class="today-item">${escapeHtml(o.nomeContato)} <button class="btn btn-whatsapp btn-sm" data-followup-orcamento="${o.id}" style="margin-left:6px;">Mandar um oi</button></span>`).join('')}
          </div>
        `;
      })()}

      ${_orcamentoView === 'lista' ? `
      <div class="ledger">
        ${orcamentos.map(o => {
          const status = statusOrcamentoInfo(o.status || 'nao_enviado');
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(o.nomeContato)}</div>
              <div class="ledger-sub">${escapeHtml(o.resumo)} · ${formatDateBR(o.criadoEm)}</div>
            </div>
            <div class="ledger-value">${o.totalUnico > 0 ? formatCurrency(o.totalUnico) : ''}${o.totalUnico > 0 && o.totalMensal > 0 ? ' + ' : ''}${o.totalMensal > 0 ? formatCurrency(o.totalMensal) + '/mês' : ''}</div>
            <select class="input orcamento-status-select ${status.classe}" data-status-orcamento="${o.id}">
              ${STATUS_ORCAMENTO.map(s => `<option value="${s.id}" ${(o.status || 'nao_enviado') === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
            </select>
            <div class="ledger-actions">
              <button class="btn btn-whatsapp btn-sm" data-reenviar-orcamento="${o.id}">Reenviar</button>
              <button class="btn btn-ghost btn-sm" data-editar-orcamento="${o.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-orcamento="${o.id}">Excluir</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      ` : `
      <div class="kanban-board">
        ${STATUS_ORCAMENTO.map(s => {
          const itens = orcamentos.filter(o => (o.status || 'nao_enviado') === s.id);
          return `
          <div class="kanban-column">
            <div class="kanban-column-header ${s.classe}">${s.label} <span>${itens.length}</span></div>
            ${itens.map(o => `
              <div class="kanban-card">
                <div class="ledger-title" style="font-size:13px;">${escapeHtml(o.nomeContato)}</div>
                <div class="ledger-sub">${escapeHtml(o.resumo)}</div>
                <div class="ledger-value" style="font-size:13px; margin:6px 0;">${o.totalUnico > 0 ? formatCurrency(o.totalUnico) : ''}${o.totalUnico > 0 && o.totalMensal > 0 ? ' + ' : ''}${o.totalMensal > 0 ? formatCurrency(o.totalMensal) + '/mês' : ''}</div>
                <select class="input orcamento-status-select ${s.classe}" data-status-orcamento="${o.id}" style="width:100%; max-width:none; margin-bottom:6px;">
                  ${STATUS_ORCAMENTO.map(s2 => `<option value="${s2.id}" ${(o.status || 'nao_enviado') === s2.id ? 'selected' : ''}>${s2.label}</option>`).join('')}
                </select>
                <div class="ledger-actions">
                  <button class="btn btn-whatsapp btn-sm" data-reenviar-orcamento="${o.id}">Reenviar</button>
                  <button class="btn btn-ghost btn-sm" data-editar-orcamento="${o.id}">Editar</button>
                </div>
              </div>
            `).join('')}
          </div>`;
        }).join('')}
      </div>
      `}
    `}
  `;

  qs('#btnGerarOrcamento').onclick = () => { if (servicos.length > 0) openOrcamentoModal(); };
  qs('#btnOrcamentoSimples').onclick = () => openOrcamentoSimplesModal();
  const btnViewLista = qs('#btnViewLista');
  const btnViewFunil = qs('#btnViewFunil');
  if (btnViewLista) btnViewLista.onclick = () => { _orcamentoView = 'lista'; renderServicos(); };
  if (btnViewFunil) btnViewFunil.onclick = () => { _orcamentoView = 'funil'; renderServicos(); };
  qsa('[data-followup-orcamento]').forEach(b => b.onclick = () => {
    const o = getOrcamentos().find(x => x.id === b.dataset.followupOrcamento);
    const settings = getSettings();
    const quemFala = settings.seuNome || '';
    const msg = `👋 Oi, *${o.nomeContato}*! ${quemFala ? 'Aqui é o ' + quemFala + '.' : ''} Passando só pra saber se você já conseguiu dar uma olhada no orçamento que te mandei. Fico à disposição pra qualquer dúvida! 🙂\n\n${rodapeAutomaticoTexto()}`;
    openSendWhatsappModal(`Follow-up — ${o.nomeContato}`, { nome: o.nomeContato, telefone: o.telefoneContato }, msg);
  });
  qsa('[data-status-orcamento]').forEach(sel => sel.onchange = () => {
    updateOrcamentoStatus(sel.dataset.statusOrcamento, sel.value);
    renderServicos();
  });
  qsa('[data-reenviar-orcamento]').forEach(b => b.onclick = () => {
    const o = getOrcamentos().find(x => x.id === b.dataset.reenviarOrcamento);
    openSendWhatsappModal(`Reenviar orçamento — ${o.nomeContato}`, { nome: o.nomeContato, telefone: o.telefoneContato }, o.mensagem, () => {
      updateOrcamentoStatus(o.id, 'enviado');
      renderServicos();
    });
  });
  qsa('[data-editar-orcamento]').forEach(b => b.onclick = () => openOrcamentoSimplesModal(b.dataset.editarOrcamento));
  qsa('[data-del-orcamento]').forEach(b => b.onclick = () => {
    if (confirm('Excluir este orçamento do histórico?')) {
      saveOrcamentos(getOrcamentos().filter(o => o.id !== b.dataset.delOrcamento));
      renderServicos();
    }
  });
}

function sincronizarServicosSugeridos() {
  const atuais = getServicos();
  let atualizados = 0;
  const novos = atuais.map(s => {
    const sugestao = SERVICOS_SUGERIDOS.find(x => x.nome === s.nome);
    if (sugestao && (sugestao.precoUnico !== s.precoUnico || sugestao.precoMensal !== s.precoMensal)) {
      atualizados++;
      return { ...s, precoUnico: sugestao.precoUnico, precoMensal: sugestao.precoMensal, descricao: sugestao.descricao };
    }
    return s;
  });
  if (atualizados === 0) { alert('Todos os serviços já estão com os valores mais recentes do catálogo sugerido.'); return; }
  if (confirm(`Isso vai atualizar o valor de ${atualizados} serviço${atualizados > 1 ? 's' : ''} (mesmo nome do catálogo sugerido) pro valor mais recente. Serviços com nome diferente do sugerido não são afetados. Confirma?`)) {
    saveServicos(novos);
    renderServicos();
  }
}

function openServiceModal(id) {
  const editing = id ? getServicos().find(s => s.id === id) : null;
  openModal(`
    <div class="modal-title">${editing ? 'Editar serviço' : 'Novo serviço'}</div>
    <form id="servicoForm">
      <div class="field">
        <label class="field-label">Nome do serviço</label>
        <input class="input" id="svNome" required value="${editing ? escapeHtml(editing.nome) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Descrição (opcional)</label>
        <textarea class="input" id="svDescricao" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Preço único (opcional)</label>
          <input class="input" type="number" min="0" step="0.01" id="svPrecoUnico" placeholder="Deixe em branco se não definiu ainda" value="${editing && editing.precoUnico != null ? editing.precoUnico : ''}">
        </div>
        <div class="field">
          <label class="field-label">Mensalidade (opcional)</label>
          <input class="input" type="number" min="0" step="0.01" id="svPrecoMensal" placeholder="Deixe em branco se não definiu ainda" value="${editing && editing.precoMensal != null ? editing.precoMensal : ''}">
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelServico">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar ao catálogo'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelServico').onclick = closeModal;
  qs('#servicoForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = qs('#svNome').value.trim();
    if (!nome) return;
    const precoUnicoRaw = qs('#svPrecoUnico').value;
    const precoMensalRaw = qs('#svPrecoMensal').value;
    const data = {
      nome,
      descricao: qs('#svDescricao').value.trim(),
      precoUnico: precoUnicoRaw === '' ? null : Number(precoUnicoRaw),
      precoMensal: precoMensalRaw === '' ? null : Number(precoMensalRaw)
    };
    const servicos = getServicos();
    if (editing) {
      const idx = servicos.findIndex(s => s.id === editing.id);
      servicos[idx] = { ...editing, ...data };
    } else {
      servicos.push({ id: uid(), ...data });
    }
    saveServicos(servicos);
    closeModal();
    renderServicos();
  };
}

function buildOrcamentoMessage(nomeContato, itens, plano, observacoes) {
  const settings = getSettings();
  const quemFala = settings.seuNome ? settings.seuNome : '';
  let totalUnico = 0, totalMensal = 0;

  const linhasItens = itens.map(it => {
    let linha = `\n🧾 *${it.nome}*`;
    if (it.precoUnico != null) { linha += `\n   💰 ${formatCurrency(it.precoUnico)} (pagamento único)`; totalUnico += it.precoUnico; }
    if (it.precoMensal != null) { linha += `\n   🔁 ${formatCurrency(it.precoMensal)}/mês`; totalMensal += it.precoMensal; }
    if (it.precoUnico == null && it.precoMensal == null) { linha += `\n   💬 valor a combinar`; }
    return linha;
  }).join('\n');

  let linhaPlano = '';
  if (plano) {
    linhaPlano = `\n\n📋 *Plano de suporte:* ${plano.nome} — ${formatCurrency(plano.valor)}/mês`;
    totalMensal += plano.valor;
  }

  let linhaTotais = '';
  if (totalUnico > 0) {
    const metade = totalUnico / 2;
    linhaTotais += `\n💵 *Valor de contratação:* ${formatCurrency(totalUnico)}`;
    linhaTotais += `\n   • 50% ao iniciar o projeto: ${formatCurrency(metade)}`;
    linhaTotais += `\n   • 50% na entrega final: ${formatCurrency(metade)}`;
  }
  if (totalMensal > 0) linhaTotais += `\n🔁 *Mensalidade total:* ${formatCurrency(totalMensal)}/mês`;

  const linhaObs = observacoes ? `\n\n📝 ${observacoes}` : '';

  const mensagem = `👋 Olá, *${nomeContato}*! ${quemFala ? 'Aqui quem fala é *' + quemFala + '*.' : ''}` +
    `\n\nSegue o orçamento que conversamos:` +
    `${linhasItens}` +
    `${linhaPlano}` +
    `${linhaTotais}` +
    `${linhaObs}` +
    `\n\n💳 Formas de pagamento: Pix, boleto, cartão de crédito, cartão de débito ou dinheiro.` +
    `\n📆 Dá pra antecipar trimestral (2% off), semestral (4% off) ou anual (8% off) também 😉` +
    `\n\n🙏 Qualquer dúvida, é só chamar!` +
    `\n\n${rodapeAutomaticoTexto()}`;

  return { mensagem, totalUnico, totalMensal };
}

function openOrcamentoModal() {
  const clients = getClients();
  const servicos = getServicos();
  openModal(`
    <div class="modal-title">Gerar orçamento</div>
    <form id="orcamentoForm">
      <div class="field">
        <label class="field-label">Preencher com cliente já cadastrado (opcional)</label>
        <select class="input" id="ocClienteExistente">
          <option value="">— novo contato / não cadastrado —</option>
          ${clients.map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nome do contato</label>
          <input class="input" id="ocNome" required>
        </div>
        <div class="field">
          <label class="field-label">WhatsApp</label>
          <input class="input" id="ocTelefone" placeholder="Ex: 55 45 99999-8888" required>
        </div>
      </div>
      <div class="field">
        <label class="field-label">Serviços deste orçamento</label>
        <div class="ledger" style="max-height:220px; overflow-y:auto;">
          ${servicos.map(s => `
            <label class="service-check">
              <input type="checkbox" class="oc-servico" value="${s.id}">
              <span>
                <strong>${escapeHtml(s.nome)}</strong><br>
                <span class="service-check-preco">${s.precoUnico != null ? formatCurrency(s.precoUnico) + ' único' : ''}${s.precoUnico != null && s.precoMensal != null ? ' + ' : ''}${s.precoMensal != null ? formatCurrency(s.precoMensal) + '/mês' : ''}${s.precoUnico == null && s.precoMensal == null ? 'sem preço definido' : ''}</span>
              </span>
            </label>
          `).join('')}
        </div>
      </div>
      <div class="field">
        <label class="field-label">Incluir plano de suporte (opcional)</label>
        <select class="input" id="ocPlano">
          <option value="">— nenhum —</option>
          ${getMensalidades().map(p => `<option value="${p.id}">${p.nome} — ${formatCurrency(p.valor)}/mês</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="ocObs" placeholder="Ex: prazo de entrega, condição especial..." style="min-height:60px; font-family:inherit; font-size:14px;"></textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelOrcamento">Cancelar</button>
        <button type="submit" class="btn btn-primary">Gerar mensagem</button>
      </div>
    </form>
  `);

  qs('#ocClienteExistente').onchange = () => {
    const c = clientById(qs('#ocClienteExistente').value);
    if (c) {
      qs('#ocNome').value = c.nome;
      qs('#ocTelefone').value = c.telefone;
    }
  };

  qs('#btnCancelOrcamento').onclick = closeModal;
  qs('#orcamentoForm').onsubmit = (e) => {
    e.preventDefault();
    const nomeContato = qs('#ocNome').value.trim();
    const telefoneContato = onlyDigits(qs('#ocTelefone').value);
    if (!nomeContato || telefoneContato.length < 10) {
      alert('Confira o nome e o WhatsApp do contato.');
      return;
    }
    const idsSelecionados = qsa('.oc-servico:checked').map(cb => cb.value);
    const planoId = qs('#ocPlano').value;
    const plano = planoId ? planoById(planoId) : null;
    if (idsSelecionados.length === 0 && !plano) {
      alert('Selecione pelo menos um serviço ou um plano de suporte.');
      return;
    }
    const itens = idsSelecionados.map(id => servicos.find(s => s.id === id)).filter(Boolean);
    const observacoes = qs('#ocObs').value.trim();

    const { mensagem, totalUnico, totalMensal } = buildOrcamentoMessage(nomeContato, itens, plano, observacoes);

    const resumoPartes = [];
    if (itens.length > 0) resumoPartes.push(`${itens.length} serviço${itens.length > 1 ? 's' : ''}`);
    if (plano) resumoPartes.push(plano.nome);
    const resumo = resumoPartes.join(' · ');

    const novoOrcamento = {
      id: uid(),
      nomeContato,
      telefoneContato,
      itens: itens.map(it => ({ nome: it.nome, precoUnico: it.precoUnico, precoMensal: it.precoMensal })),
      planoId: plano ? plano.id : null,
      planoNome: plano ? plano.nome : null,
      observacoes,
      resumo,
      totalUnico,
      totalMensal,
      mensagem,
      status: 'nao_enviado',
      atualizadoEm: todayISO(),
      criadoEm: todayISO()
    };
    saveOrcamentos([...getOrcamentos(), novoOrcamento]);

    closeModal();
    openSendWhatsappModal(`Enviar orçamento — ${nomeContato}`, { nome: nomeContato, telefone: telefoneContato }, mensagem, () => {
      updateOrcamentoStatus(novoOrcamento.id, 'enviado');
    });
  };
}

function openOrcamentoSimplesModal(editingId) {
  const clients = getClients();
  const editing = editingId ? getOrcamentos().find(o => o.id === editingId) : null;

  openModal(`
    <div class="modal-title">${editing ? 'Editar orçamento' : 'Orçamento simples'}</div>
    <p class="view-desc" style="margin:-10px 0 16px;">${editing ? 'Ajuste os itens, valores ou dados do contato à vontade.' : 'Digite os itens e valores na hora — não usa o catálogo, então não tem risco de somar nada em duplicidade.'}</p>
    <form id="orcamentoSimplesForm">
      ${editing ? '' : `
      <div class="field">
        <label class="field-label">Preencher com cliente já cadastrado (opcional)</label>
        <select class="input" id="ocsClienteExistente">
          <option value="">— novo contato / não cadastrado —</option>
          ${clients.map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      `}
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nome do contato</label>
          <input class="input" id="ocsNome" required value="${editing ? escapeHtml(editing.nomeContato) : ''}">
        </div>
        <div class="field">
          <label class="field-label">WhatsApp</label>
          <input class="input" id="ocsTelefone" placeholder="Ex: 55 45 99999-8888" required value="${editing ? escapeHtml(editing.telefoneContato) : ''}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Itens do orçamento</label>
        <div id="ocsItens"></div>
        <button type="button" class="btn btn-ghost btn-sm" id="btnAddItemOrcamento" style="margin-top:8px;">+ Adicionar item</button>
      </div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="ocsObs" placeholder="Ex: prazo de entrega, condição especial..." style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.observacoes || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelOrcamentoSimples">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar alterações' : 'Gerar mensagem'}</button>
      </div>
    </form>
  `);

  function addItemRow(nome, valor, tipo) {
    const row = document.createElement('div');
    row.className = 'oc-item-row';
    row.innerHTML = `
      <input class="input oc-item-nome" placeholder="Descrição (ex: Landing Page)" value="${nome ? escapeHtml(nome) : ''}">
      <input class="input oc-item-valor" type="number" min="0" step="0.01" placeholder="Valor" value="${valor || ''}">
      <select class="input oc-item-tipo">
        <option value="unico" ${tipo !== 'mensal' ? 'selected' : ''}>Único</option>
        <option value="mensal" ${tipo === 'mensal' ? 'selected' : ''}>Mensal</option>
      </select>
      <button type="button" class="btn btn-danger btn-sm oc-item-remove">×</button>
    `;
    row.querySelector('.oc-item-remove').onclick = () => row.remove();
    qs('#ocsItens').appendChild(row);
  }

  if (editing && editing.itens && editing.itens.length > 0) {
    editing.itens.forEach(it => addItemRow(it.nome, it.precoUnico != null ? it.precoUnico : it.precoMensal, it.precoMensal != null ? 'mensal' : 'unico'));
  } else {
    addItemRow();
  }
  qs('#btnAddItemOrcamento').onclick = () => addItemRow();

  if (!editing) {
    qs('#ocsClienteExistente').onchange = () => {
      const c = clientById(qs('#ocsClienteExistente').value);
      if (c) { qs('#ocsNome').value = c.nome; qs('#ocsTelefone').value = c.telefone; }
    };
  }

  qs('#btnCancelOrcamentoSimples').onclick = closeModal;
  qs('#orcamentoSimplesForm').onsubmit = (e) => {
    e.preventDefault();
    const nomeContato = qs('#ocsNome').value.trim();
    const telefoneContato = onlyDigits(qs('#ocsTelefone').value);
    if (!nomeContato || telefoneContato.length < 10) {
      alert('Confira o nome e o WhatsApp do contato.');
      return;
    }

    const itens = [];
    qsa('#ocsItens .oc-item-row').forEach(row => {
      const nome = row.querySelector('.oc-item-nome').value.trim();
      const valorRaw = row.querySelector('.oc-item-valor').value;
      const tipo = row.querySelector('.oc-item-tipo').value;
      if (!nome || valorRaw === '') return;
      const valor = Number(valorRaw);
      itens.push({ nome, precoUnico: tipo === 'unico' ? valor : null, precoMensal: tipo === 'mensal' ? valor : null });
    });
    if (itens.length === 0) {
      alert('Adicione pelo menos um item com descrição e valor.');
      return;
    }

    const observacoes = qs('#ocsObs').value.trim();
    const { mensagem, totalUnico, totalMensal } = buildOrcamentoMessage(nomeContato, itens, null, observacoes);
    const resumo = `${itens.length} ite${itens.length > 1 ? 'ns' : 'm'} (personalizado)`;

    if (editing) {
      const lista = getOrcamentos();
      const idx = lista.findIndex(o => o.id === editing.id);
      lista[idx] = { ...editing, nomeContato, telefoneContato, itens, observacoes, resumo, totalUnico, totalMensal, mensagem };
      saveOrcamentos(lista);
      closeModal();
      renderServicos();
      return;
    }

    const novoOrcamento = {
      id: uid(),
      nomeContato,
      telefoneContato,
      itens,
      planoId: null,
      planoNome: null,
      observacoes,
      resumo,
      totalUnico,
      totalMensal,
      mensagem,
      status: 'nao_enviado',
      atualizadoEm: todayISO(),
      criadoEm: todayISO()
    };
    saveOrcamentos([...getOrcamentos(), novoOrcamento]);

    closeModal();
    openSendWhatsappModal(`Enviar orçamento — ${nomeContato}`, { nome: nomeContato, telefone: telefoneContato }, mensagem, () => {
      updateOrcamentoStatus(novoOrcamento.id, 'enviado');
    });
  };
}

// ---------- MENSALIDADES (planos de suporte) ----------
function renderBlocosRecorrenciaEIndicacao() {
  const clients = getClients();
  const recorrentes = clients.filter(recorrenteAtivo);
  const mesHoje = todayISO().slice(0, 7);
  const totalMensal = recorrentes.reduce((sum, c) => sum + (Number(c.valorPlano) || 0), 0);

  const blocoRec = `
    <div class="section-title">🔁 Mensalidades recorrentes (${recorrentes.length})</div>
    <p class="view-desc" style="margin-bottom:12px;">
      Clientes com lançamento automático: a cobrança do mês aparece sozinha em <b>Cobranças</b>.
      ${recorrentes.length ? `Total previsto por mês: <b>${formatCurrency(totalMensal)}</b>.` : 'Pra ativar, edite o cliente e marque "Lançar a mensalidade automaticamente todo mês".'}
    </p>
    ${recorrentes.length === 0 ? '' : `
      <div class="ledger" style="margin-bottom:30px;">
        ${recorrentes.map(c => {
          const cobMes = getCharges().find(ch => ch.id === `rec-${c.id}-${mesHoje}`);
          const st = cobMes ? (cobMes.isenta ? 'Isenta' : { pago: 'Paga', pendente: 'Pendente', atrasado: 'Atrasada' }[chargeStatus(cobMes)]) : '—';
          const cls = cobMes ? (cobMes.isenta ? 'stamp-pago' : { pago: 'stamp-pago', pendente: 'stamp-pendente', atrasado: 'stamp-atrasado' }[chargeStatus(cobMes)]) : 'stamp-pausado';
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">${escapeHtml(c.plano || 'plano')} · vence todo dia ${diaVencimentoValido(c.diaVencimento)}${(Number(c.isencoesDisponiveis) || 0) > 0 ? ` · 🎁 ${c.isencoesDisponiveis} isenta(s) disponível(is)` : ''}</div>
            </div>
            <span class="stamp-badge ${cls}">${competenciaLabel(mesHoje)}: ${st}</span>
            <div class="ledger-value">${formatCurrency(c.valorPlano)}</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-view-client="${c.id}">Ver</button>
              <button class="btn btn-ghost btn-sm" data-pausar-recorrencia="${c.id}">⏸ Suspender</button>
            </div>
          </div>`;
        }).join('')}
      </div>`}`;

  const indicados = clients.filter(c => c.indicadoPor && clientById(c.indicadoPor));
  const blocoInd = `
    <div class="section-title">🎁 Indicações</div>
    <p class="view-desc" style="margin-bottom:14px;">As indicações agora têm uma tela própria, onde você cadastra em qual mês cada cliente ganha a mensalidade isenta e gera a mensagem de aviso.</p>
    <button class="btn btn-primary" data-go-indicacoes>Abrir a tela de Indicações</button>`;

  return { rec: blocoRec, ind: blocoInd, nRec: recorrentes.length, nInd: indicados.length };
}

// Mantida por compatibilidade: abre a aba Mensalidades dentro da tela única.
function renderMensalidades() {
  _servicosTab = 'mensalidades';
  renderServicos();
}

function renderTabMensalidades() {
  const mensalidades = getMensalidades();
  const blocos = renderBlocosRecorrenciaEIndicacao();

  qs('#tabContent').innerHTML = `
    <div class="subtabs">
      <button class="subtab-btn ${_mensSubtab === 'planos' ? 'active' : ''}" data-subtab="planos">Planos <span class="tab-count">${mensalidades.length}</span></button>
      <button class="subtab-btn ${_mensSubtab === 'recorrentes' ? 'active' : ''}" data-subtab="recorrentes">🔁 Recorrentes <span class="tab-count">${blocos.nRec}</span></button>
      <button class="subtab-btn ${_mensSubtab === 'indicacoes' ? 'active' : ''}" data-subtab="indicacoes">🎁 Indicações <span class="tab-count">${blocos.nInd}</span></button>
    </div>

    ${_mensSubtab === 'recorrentes' ? blocos.rec : _mensSubtab === 'indicacoes' ? blocos.ind : `
    <div class="tab-toolbar">
      <div class="view-desc" style="margin:0;">Planos de suporte recorrentes — usados no cadastro de cliente e nos orçamentos</div>
      <div class="tab-actions">
        ${mensalidades.length > 0 ? `<button class="btn btn-ghost" id="btnSyncMensalidades">🔄 Atualizar valores</button>` : ''}
        <button class="btn btn-primary" id="btnNovaMensalidade">+ Novo plano</button>
      </div>
    </div>

    ${mensalidades.length > 0 ? `<div class="section-title">Planos de mensalidade</div>` : ``}
    ${mensalidades.length === 0 ? `
      <div class="section-title">Planos sugeridos</div>
      <p class="view-desc" style="margin-bottom:14px;">
        Comecei com os planos da sua proposta atual. Pode adicionar, editar valores
        e nomes à vontade — tudo daqui pra frente é totalmente seu.
      </p>
      <div class="ledger" style="margin-bottom:20px;">
        ${MENSALIDADES_SUGERIDAS.map((p, i) => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(p.nome)}</div>
              ${p.descricao ? `<div class="ledger-sub">${escapeHtml(p.descricao)}</div>` : ''}
            </div>
            <div class="ledger-value">${formatCurrency(p.valor)}/mês</div>
            <div class="ledger-actions">
              <button class="btn btn-primary btn-sm" data-add-mensalidade-sugerida="${i}">+ Adicionar</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-ghost btn-sm" id="btnAddTodasMensalidades" style="margin-bottom:30px;">+ Adicionar todos de uma vez</button>
    ` : `
      <div class="ledger">
        ${mensalidades.map(p => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(p.nome)}</div>
              ${p.descricao ? `<div class="ledger-sub">${escapeHtml(p.descricao)}</div>` : ''}
            </div>
            <div class="ledger-value">${formatCurrency(p.valor)}/mês</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-mensalidade="${p.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-mensalidade="${p.id}">Excluir</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-ghost btn-sm" style="margin-top:14px;" id="btnAddSugeridasExtra">+ Ver planos sugeridos que faltam</button>
    `}

    `}
  `;

  qsa('.subtab-btn').forEach(b => b.onclick = () => { _mensSubtab = b.dataset.subtab; renderServicos(); });
  const btnNovaMensalidade = qs('#btnNovaMensalidade');
  if (btnNovaMensalidade) btnNovaMensalidade.onclick = () => openMensalidadeModal();
  qsa('[data-go-indicacoes]').forEach(b => b.onclick = () => navigate('indicacoes'));
  qsa('[data-view-client]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.viewClient));
  qsa('[data-pausar-recorrencia]').forEach(b => b.onclick = () => openSuspensaoModal(b.dataset.pausarRecorrencia, () => renderMensalidades()));
  const btnSyncMensalidades = qs('#btnSyncMensalidades');
  if (btnSyncMensalidades) btnSyncMensalidades.onclick = () => sincronizarMensalidadesSugeridas();
  qsa('[data-add-mensalidade-sugerida]').forEach(b => b.onclick = () => {
    const p = MENSALIDADES_SUGERIDAS[Number(b.dataset.addMensalidadeSugerida)];
    saveMensalidades([...getMensalidades(), { ...p }]);
    renderMensalidades();
  });
  const btnTodas = qs('#btnAddTodasMensalidades');
  if (btnTodas) btnTodas.onclick = () => {
    saveMensalidades([...getMensalidades(), ...MENSALIDADES_SUGERIDAS.map(p => ({ ...p }))]);
    renderMensalidades();
  };
  const btnExtra = qs('#btnAddSugeridasExtra');
  if (btnExtra) btnExtra.onclick = () => {
    const idsAtuais = mensalidades.map(p => p.id);
    const faltando = MENSALIDADES_SUGERIDAS.filter(p => !idsAtuais.includes(p.id));
    if (faltando.length === 0) { alert('Todos os planos sugeridos já estão no seu catálogo.'); return; }
    saveMensalidades([...getMensalidades(), ...faltando.map(p => ({ ...p }))]);
    renderMensalidades();
  };
  qsa('[data-edit-mensalidade]').forEach(b => b.onclick = () => openMensalidadeModal(b.dataset.editMensalidade));
  qsa('[data-del-mensalidade]').forEach(b => b.onclick = () => {
    const emUso = getClients().filter(c => c.planoId === b.dataset.delMensalidade).length;
    const msg = emUso > 0
      ? `${emUso} cliente${emUso > 1 ? 's estão' : ' está'} usando esse plano. Excluir aqui não muda o que já foi salvo no cadastro deles, mas o plano some da lista de opções. Confirma?`
      : 'Excluir este plano?';
    if (confirm(msg)) {
      saveMensalidades(getMensalidades().filter(p => p.id !== b.dataset.delMensalidade));
      renderMensalidades();
    }
  });
}

function sincronizarMensalidadesSugeridas() {
  const atuais = getMensalidades();
  let atualizados = 0;
  const novos = atuais.map(p => {
    const sugestao = MENSALIDADES_SUGERIDAS.find(x => x.id === p.id);
    if (sugestao && (sugestao.valor !== p.valor || sugestao.nome !== p.nome)) {
      atualizados++;
      return { ...p, nome: sugestao.nome, valor: sugestao.valor, descricao: sugestao.descricao };
    }
    return p;
  });
  if (atualizados === 0) { alert('Todos os planos já estão com os valores mais recentes do catálogo sugerido.'); return; }
  if (confirm(`Isso vai atualizar ${atualizados} plano${atualizados > 1 ? 's' : ''} pro valor mais recente do catálogo sugerido. Planos criados por você (fora da sugestão) não são afetados. Confirma?`)) {
    saveMensalidades(novos);
    renderMensalidades();
  }
}

function openMensalidadeModal(id) {
  const editing = id ? getMensalidades().find(p => p.id === id) : null;
  openModal(`
    <div class="modal-title">${editing ? 'Editar plano' : 'Novo plano'}</div>
    <form id="mensalidadeForm">
      <div class="field">
        <label class="field-label">Nome do plano</label>
        <input class="input" id="mnNome" required value="${editing ? escapeHtml(editing.nome) : ''}">
      </div>
      <div class="field">
        <label class="field-label">Valor mensal (R$)</label>
        <input class="input" type="number" min="0" step="0.01" id="mnValor" required value="${editing ? editing.valor : ''}">
      </div>
      <div class="field">
        <label class="field-label">Descrição (opcional)</label>
        <textarea class="input" id="mnDescricao" style="min-height:70px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelMensalidade">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelMensalidade').onclick = closeModal;
  qs('#mensalidadeForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = qs('#mnNome').value.trim();
    const valor = Number(qs('#mnValor').value);
    if (!nome || valor < 0) return;
    const data = { nome, valor, descricao: qs('#mnDescricao').value.trim() };
    const mensalidades = getMensalidades();
    if (editing) {
      const idx = mensalidades.findIndex(p => p.id === editing.id);
      mensalidades[idx] = { ...editing, ...data };
    } else {
      mensalidades.push({ id: uid(), ...data });
    }
    saveMensalidades(mensalidades);
    closeModal();
    renderMensalidades();
  };
}

// ---------- SAÍDAS ----------
// Registro de tudo que sai do caixa. O "recebido" vem das cobranças já pagas
// (as vendas), então o saldo = o que entrou − o que você registrou aqui.
const CATEGORIAS_SAIDA = [
  'Hospedagem e domínio',
  'Ferramentas e assinaturas',
  'Comissão de parceria',
  'Impostos e taxas',
  'Marketing',
  'Equipamentos',
  'Retirada pessoal',
  'Outros'
];
let _saidasPeriodo = null; // 'AAAA-MM' (sempre um mês específico)

function financeWalletSwitch(ativa) {
  return `<div class="portfolio-switch finance-wallet-switch" aria-label="Carteira financeira">
    <button type="button" data-finance-wallet="pessoal" class="${ativa === 'pessoal' ? 'active' : ''}">Meu financeiro</button>
    <button type="button" data-finance-wallet="orvyn" class="${ativa === 'orvyn' ? 'active' : ''}">ORVYN Studio</button>
  </div>`;
}
function wireFinanceWalletSwitch() {
  qsa('[data-finance-wallet]').forEach(b => b.onclick = () => {
    if (b.dataset.financeWallet === 'orvyn') navigate('orvyn', { orvynSubpage: 'finance' });
    else navigate('saidas');
  });
}

function hojeLocalISO() { return todayISO(); }
function mesAnteriorISO(mes) {
  let [a, m] = mes.split('-').map(Number);
  m--;
  if (m < 1) { m = 12; a--; }
  return `${a}-${String(m).padStart(2, '0')}`;
}
// cobranças pagas dentro do mês (pela data em que o dinheiro entrou)
function recebidosDoMes(mes) {
  return getCharges()
    .filter(c => c.status === 'pago' && !c.isenta && (c.dataPagamento || '').slice(0, 7) === mes && (!c.clientId || clientById(c.clientId)?.origem !== 'orvyn'))
    .sort((a, b) => (b.dataPagamento || '').localeCompare(a.dataPagamento || ''));
}
function totalRecebidoPeriodo(mes) {
  return recebidosDoMes(mes).reduce((s, c) => s + Number(c.valor || 0), 0);
}

function renderFinanceiroHub() {
  qs('#main').innerHTML = `
    <div class="view-header">
      <div><div class="view-title">Financeiro</div><div class="view-desc">Escolha qual carteira quer consultar. Os valores ficam dentro de cada área.</div></div>
    </div>
    <div class="finance-hub-grid">
      <button type="button" class="finance-hub-card" id="abrirFinanceiroPessoal">
        <span class="finance-hub-icon">◉</span><strong>Meu financeiro</strong>
        <span>Entradas e saídas da carteira pessoal</span><i>Abrir carteira <b>→</b></i>
      </button>
      <button type="button" class="finance-hub-card finance-hub-orvyn" id="abrirFinanceiroOrvyn">
        <span class="finance-hub-icon">O</span><strong>ORVYN Studio</strong>
        <span>Recebimentos, despesas e repasses da agência</span><i>Abrir carteira <b>→</b></i>
      </button>
    </div>`;
  qs('#abrirFinanceiroPessoal').onclick = () => navigate('saidas');
  qs('#abrirFinanceiroOrvyn').onclick = () => navigate('orvyn', { orvynSubpage: 'finance' });
}

function renderSaidas() {
  const mesAtual = hojeLocalISO().slice(0, 7);
  if (!_saidasPeriodo || _saidasPeriodo === 'tudo') _saidasPeriodo = mesAtual;
  const periodo = _saidasPeriodo;

  const todas = getSaidas();
  const doPeriodo = todas
    .filter(s => (s.data || '').slice(0, 7) === periodo)
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));

  const recebimentos = recebidosDoMes(periodo);
  const entradas = recebimentos.reduce((s, c) => s + Number(c.valor || 0), 0);
  const saidas = doPeriodo.reduce((s, x) => s + Number(x.valor || 0), 0);
  const saldo = entradas - saidas;
  const pct = entradas > 0 ? Math.round(saidas / entradas * 100) : (saidas > 0 ? 100 : 0);
  const classePct = pct <= 60 ? 'ok' : (pct <= 90 ? 'alerta' : 'perigo');

  const porCategoria = {};
  doPeriodo.forEach(s => { const k = s.categoria || 'Outros'; porCategoria[k] = (porCategoria[k] || 0) + Number(s.valor || 0); });
  const categorias = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Saídas</div>
        <div class="view-desc">Cada mês é separado: o que saiu, comparado com o que você recebeu das vendas naquele mês</div>
      </div>
      <button class="btn btn-primary" id="btnNovaSaida">+ Nova saída</button>
    </div>

    ${financeWalletSwitch('pessoal')}

    <div class="periodo-nav">
      <button class="btn btn-ghost btn-sm" id="perAnt" aria-label="Mês anterior">‹</button>
      <div class="periodo-label">${mesAnoLabel(periodo)}</div>
      <button class="btn btn-ghost btn-sm" id="perProx" ${periodo >= mesAtual ? 'disabled' : ''} aria-label="Próximo mês">›</button>
      ${periodo !== mesAtual ? '<button class="btn btn-ghost btn-sm" id="perHoje">Mês atual</button>' : ''}
    </div>

    <div class="cards-grid">
      <div class="stat-card">
        <div class="stat-label">Recebido em ${mesAnoLabel(periodo)}</div>
        <div class="stat-value emerald">${formatCurrency(entradas)}</div>
        <div class="stat-sub">${recebimentos.length} pagamento${recebimentos.length === 1 ? '' : 's'} no mês</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Saídas</div>
        <div class="stat-value brick">${formatCurrency(saidas)}</div>
        <div class="stat-sub">${doPeriodo.length} lançamento${doPeriodo.length === 1 ? '' : 's'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Saldo</div>
        <div class="stat-value ${saldo >= 0 ? 'emerald' : 'brick'}">${formatCurrency(saldo)}</div>
        <div class="stat-sub">${saldo >= 0 ? 'sobrou do que entrou no mês' : 'saiu mais do que entrou no mês'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Já saiu do recebido</div>
        <div class="stat-value">${pct}%</div>
        <div class="gasto-bar"><div class="gasto-bar-fill ${classePct}" style="width:${Math.min(pct, 100)}%;"></div></div>
      </div>
    </div>

    <details class="entradas-box">
      <summary>💰 O que entrou em ${mesAnoLabel(periodo)} (${recebimentos.length}) — ${formatCurrency(entradas)}</summary>
      ${recebimentos.length === 0 ? '<div class="view-desc" style="padding:10px 4px;">Nenhum pagamento recebido neste mês.</div>' : `
      <div class="ledger" style="margin-top:10px;">
        ${recebimentos.map(c => {
          const cli = c.clientId ? clientById(c.clientId) : null;
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(cli ? cli.nome : (c.avulsoNome || 'Cliente removido'))}</div>
              <div class="ledger-sub">${escapeHtml(c.descricao)} · pago em ${formatDateBR(c.dataPagamento)}</div>
            </div>
            <div class="ledger-value" style="color:var(--emerald);">+ ${formatCurrency(c.valor)}</div>
          </div>`;
        }).join('')}
      </div>`}
    </details>

    ${categorias.length > 0 ? `
      <div class="section-title">Para onde foi o dinheiro</div>
      <div class="cat-list">
        ${categorias.map(([nome, valor]) => `
          <div class="cat-row">
            <div class="cat-row-top"><span>${escapeHtml(nome)}</span><span class="cat-valor">${formatCurrency(valor)} · ${saidas > 0 ? Math.round(valor / saidas * 100) : 0}%</span></div>
            <div class="gasto-bar"><div class="gasto-bar-fill neutro" style="width:${saidas > 0 ? Math.round(valor / saidas * 100) : 0}%;"></div></div>
          </div>`).join('')}
      </div>
    ` : ''}

    <div class="section-title">Lançamentos</div>
    ${doPeriodo.length === 0
      ? emptyState('Nenhuma saída neste mês', 'Clique em "Nova saída" pra registrar um gasto.')
      : `
      <div class="ledger">
        ${doPeriodo.map(s => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(s.descricao)} <span class="avulso-tag">${escapeHtml(s.categoria || 'Outros')}</span></div>
              <div class="ledger-sub">${formatDateBR(s.data)}${s.observacoes ? ' · ' + escapeHtml(s.observacoes) : ''}</div>
            </div>
            <div class="ledger-value saida-valor">− ${formatCurrency(s.valor)}</div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-edit-saida="${s.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-saida="${s.id}">Excluir</button>
            </div>
          </div>`).join('')}
      </div>`}
  `;

  wireFinanceWalletSwitch();
  qs('#btnNovaSaida').onclick = () => openSaidaModal();
  qs('#perAnt').onclick = () => { _saidasPeriodo = mesAnteriorISO(periodo); renderSaidas(); };
  qs('#perProx').onclick = () => { _saidasPeriodo = proximoMesISO(periodo); renderSaidas(); };
  const perHoje = qs('#perHoje');
  if (perHoje) perHoje.onclick = () => { _saidasPeriodo = mesAtual; renderSaidas(); };
  qsa('[data-edit-saida]').forEach(b => b.onclick = () => openSaidaModal(b.dataset.editSaida));
  qsa('[data-del-saida]').forEach(b => b.onclick = () => {
    if (confirm('Excluir esta saída?')) {
      saveSaidas(getSaidas().filter(s => s.id !== b.dataset.delSaida));
      renderSaidas();
    }
  });
}

function openSaidaModal(id) {
  const editing = id ? getSaidas().find(s => s.id === id) : null;
  openModal(`
    <div class="modal-title">${editing ? 'Editar saída' : 'Nova saída'}</div>
    <form id="saidaForm">
      <div class="field">
        <label class="field-label">Descrição</label>
        <input class="input" id="sdDescricao" required placeholder="Ex: Domínio do site da Ana, assinatura do Canva..." value="${editing ? escapeHtml(editing.descricao) : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor (R$)</label>
          <input class="input" id="sdValor" type="number" min="0.01" step="0.01" required value="${editing ? Number(editing.valor).toFixed(2) : ''}">
        </div>
        <div class="field">
          <label class="field-label">Data</label>
          <input class="input" id="sdData" type="date" required value="${editing ? editing.data : hojeLocalISO()}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Categoria</label>
        <select class="input" id="sdCategoria">
          ${CATEGORIAS_SAIDA.map(c => `<option value="${c}" ${(editing ? editing.categoria : '') === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="sdObs" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.observacoes || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelSaida">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Registrar saída'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelSaida').onclick = closeModal;
  qs('#saidaForm').onsubmit = (e) => {
    e.preventDefault();
    const valor = Number(qs('#sdValor').value);
    if (!(valor > 0)) { alert('Informe um valor maior que zero.'); return; }
    const data = {
      descricao: qs('#sdDescricao').value.trim(),
      valor,
      data: qs('#sdData').value,
      categoria: qs('#sdCategoria').value,
      observacoes: qs('#sdObs').value.trim()
    };
    const lista = getSaidas().slice();
    if (editing) {
      const idx = lista.findIndex(s => s.id === editing.id);
      lista[idx] = { ...editing, ...data };
    } else {
      lista.push({ id: uid(), criadoEm: todayISO(), ...data });
    }
    saveSaidas(lista);
    // se a saída é de outro mês, mostra o mês dela pra ela não "sumir"
    _saidasPeriodo = data.data.slice(0, 7);
    closeModal();
    renderSaidas();
  };
}

// ---------- TICKETS (solicitações dos clientes) ----------
// Fluxo: Aberto (prazo de 7 dias úteis) → Em andamento → Concluído (mostra o tempo gasto).
// A cada etapa abre a mensagem pronta pro cliente (você só clica em enviar no WhatsApp).
// Merge/descrição técnica ficam só na visão interna — não vão pro cliente.
const TICKET_PRIORIDADES = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };
const TICKET_PRIORIDADE_STAMP = { baixa: 'stamp-pausado', media: 'stamp-pendente', alta: 'stamp-atrasado', urgente: 'stamp-atrasado' };
const TICKET_STATUS = { aberto: 'Aberto', em_andamento: 'Em andamento', concluido: 'Concluído' };
const TICKET_STATUS_STAMP = { aberto: 'stamp-pausado', em_andamento: 'stamp-pendente', concluido: 'stamp-pago' };
const TICKET_TIPOS = { bug: '🐞 Bug', manutencao: '🔧 Manutenção', melhoria: '✨ Melhoria' };
const TICKET_TIPOS_TEXTO = { bug: 'Bug', manutencao: 'Manutenção', melhoria: 'Melhoria' };
const ticketTipo = t => TICKET_TIPOS[t.tipo] ? t.tipo : 'manutencao';
let _ticketAba = 'tickets'; // tickets | documentacao
let _ticketTipoFiltro = 'todos';
const TICKET_PRAZO_DIAS_UTEIS = 7; // sábados e domingos não contam (feriados não são considerados)
let _ticketFiltro = 'ativos'; // ativos | aberto | em_andamento | concluido | todos

function addDiasUteis(inicio, n) {
  const d = new Date(inicio);
  let contados = 0;
  while (contados < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) contados++;
  }
  d.setHours(23, 59, 0, 0);
  return d;
}
function ticketProximoNumero() {
  const max = getTickets().reduce((m, t) => Math.max(m, parseInt(String(t.numero).replace(/\D/g, ''), 10) || 0), 0);
  return 'TCK-' + String(max + 1).padStart(4, '0');
}
function formatarDuracao(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  const partes = [];
  if (d) partes.push(`${d} dia${d > 1 ? 's' : ''}`);
  if (h) partes.push(`${h} h`);
  if (m && !d) partes.push(`${m} min`);
  return partes.join(' ') || '1 min';
}
// tempo gasto = do início do atendimento até a conclusão (se nunca foi iniciado, conta da abertura)
function ticketTempoGastoMs(t) {
  if (!t.concluidoEm) return null;
  if (t.tempoManualMs != null && Number(t.tempoManualMs) > 0) return Number(t.tempoManualMs); // ajuste manual
  return new Date(t.concluidoEm) - new Date(t.iniciadoEm || t.abertoEm);
}
// tempo calculado sozinho (ignora o ajuste manual) — usado de referência no formulário
function ticketTempoAutoMs(t) {
  return (t.concluidoEm ? new Date(t.concluidoEm) : new Date()) - new Date(t.iniciadoEm || t.abertoEm);
}
function diasUteisEntre(inicio, fim) {
  const d = new Date(inicio); d.setHours(0, 0, 0, 0);
  const f = new Date(fim); f.setHours(0, 0, 0, 0);
  let n = 0;
  while (d < f) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n++; }
  return n;
}
function primeiroNome(nome) {
  const p = String(nome || '').trim().split(/\s+/)[0] || '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}
function ticketAtrasado(t) { return t.status !== 'concluido' && t.prazoEm && new Date(t.prazoEm) < new Date(); }
function ticketDataISO(iso) { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

function ticketMensagemCliente(t, evento) {
  const cliTk = getClients().find(c => c.id === t.clienteId);
  const trat = cliTk && primeiroNome(cliTk.nome) ? `Prezado(a) *${primeiroNome(cliTk.nome)}*` : 'Prezado cliente';
  const cab = {
    aberto: `${trat}, recebemos a sua solicitação e abrimos o ticket *${t.numero}*. 📩`,
    em_andamento: `${trat}, o ticket *${t.numero}* entrou em *andamento*. 🛠️ Nossa equipe já começou a trabalhar na sua solicitação.`,
    concluido: `${trat}, o ticket *${t.numero}* foi *concluído*. ✅`
  }[evento];
  let msg = `${cab}\n\n📌 *Assunto:* ${t.titulo}\n🏷️ *Tipo:* ${TICKET_TIPOS_TEXTO[ticketTipo(t)]}`;
  if (evento === 'aberto') msg += `\n⚡ *Prioridade:* ${TICKET_PRIORIDADES[t.prioridade] || ''}`;
  if (evento !== 'concluido') msg += `\n📅 *Prazo para conclusão:* até ${formatDateBR(ticketDataISO(t.prazoEm))} ${(() => { const du = diasUteisEntre(t.abertoEm, t.prazoEm); return du > 0 ? ` (até ${du} ${du === 1 ? 'dia útil' : 'dias úteis'})` : ''; })()}`;
  if (evento === 'concluido') msg += `\n⏱️ *Tempo gasto:* ${formatarDuracao(ticketTempoGastoMs(t))}`;
  if (evento === 'concluido' && ticketTipo(t) === 'melhoria') msg += `\n\n📄 Segue em anexo o relatório com os ajustes realizados, para a sua ciência. Acesse o arquivo acima para ver os detalhes.`;
  msg += evento === 'concluido'
    ? `\n\nSe precisar de algo mais, é só abrir uma nova solicitação. 🙏`
    : `\n\nAvisaremos você a cada atualização. 🙏`;
  return `${msg}\n\n${rodapeAutomaticoTexto()}`;
}
function ticketNotificar(ticketId, evento) {
  const t = getTickets().find(x => x.id === ticketId);
  if (!t) return;
  const cli = clientById(t.clienteId);
  if (!cli) { alert('Cliente do ticket não encontrado.'); return; }
  const comRelatorio = evento === 'concluido' && ticketTipo(t) === 'melhoria';
  openSendWhatsappModal(`Avisar cliente — ${t.numero}`, { nome: cli.nome, telefone: cli.telefone || '' }, ticketMensagemCliente(t, evento), () => {
    saveTickets(getTickets().map(x => x.id !== ticketId ? x : { ...x, avisos: [...(x.avisos || []), { evento, em: new Date().toISOString() }] }));
    if (currentView === 'tickets') renderTickets();
  }, comRelatorio ? { pdf: () => gerarRelatorioMelhoriaPDF(ticketId) } : undefined);
}

function ticketIniciar(id) {
  const agora = new Date().toISOString();
  saveTickets(getTickets().map(t => t.id !== id ? t : { ...t, status: 'em_andamento', iniciadoEm: t.iniciadoEm || agora }));
  renderTickets();
  ticketNotificar(id, 'em_andamento');
}


// ---------- PDF: relatório de melhoria (ciência do cliente) ----------
function formatarDocumentoBR(d) {
  const n = String(d || '').replace(/\D/g, '');
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return String(d || '');
}
async function gerarRelatorioMelhoriaPDF(ticketId) {
  const t = getTickets().find(x => x.id === ticketId);
  if (!t) throw new Error('Ticket não encontrado.');
  const cli = clientById(t.clienteId) || { nome: 'Cliente' };
  const { doc, page, f, cor, W, H, M, yInicio, rodape, texto, orvyn, rodapeTexto } = await pdfCriarBase(`Relatório de melhoria — ${t.numero}`, 'RELATÓRIO DE MELHORIA', { marca: marcaPdfDoCliente(cli) });
  const largura = W - 2 * M;
  let pg = page, y = yInicio - 34;
  const T = (txt, x, yy, size, font, color) => pg.drawText(pdfSeguro(txt), { x, y: yy, size, font, color });
  const rodapeExtra = (p) => {
    p.drawLine({ start: { x: M, y: 70 }, end: { x: W - M, y: 70 }, thickness: 0.6, color: cor.linha });
    p.drawText(pdfSeguro(rodapeTexto), { x: M, y: 54, size: 8.5, font: f.reg, color: cor.suave });
    if (orvyn) { const sl = pdfSeguro(ORVYN_SLOGAN); p.drawText(sl, { x: W - M - f.bold.widthOfTextAtSize(sl, 8.5), y: 42, size: 8.5, font: f.bold, color: cor.azul }); }
  };
  const garantir = (altura) => {
    if (y - altura < 90) { pg = doc.addPage([W, H]); rodapeExtra(pg); y = H - M; }
  };
  const bloco = (titulo, corpo) => {
    const linhas = pdfQuebrar(corpo || '—', f.reg, 11, largura);
    garantir(40);
    T(titulo, M, y, 8, f.bold, cor.suave); y -= 15;
    linhas.forEach(l => { garantir(16); T(l, M, y, 11, f.reg, cor.tinta); y -= 15.5; });
    y -= 12;
  };

  T('Melhoria realizada', M, y, 24, f.bold, cor.tinta); y -= 20;
  T(`${t.numero} · ${t.titulo}`, M, y, 11, f.reg, cor.suave); y -= 22;

  // dados do cliente
  const linhasCli = [
    ['CLIENTE', cli.nome], ['CPF/CNPJ', formatarDocumentoBR(cli.documento) || '—'],
    ['E-MAIL', cli.email || '—'], ['CIDADE', cli.cidade || '—']
  ];
  const altCard = 110;
  pg.drawRectangle({ x: M, y: y - altCard, width: largura, height: altCard, color: cor.fundo, borderColor: cor.linha, borderWidth: 0.8 });
  linhasCli.forEach(([rot, val], i) => {
    const x = M + 16 + (i % 2) * (largura * 0.5), yy = y - 22 - Math.floor(i / 2) * 46;
    T(rot, x, yy, 8, f.bold, cor.suave);
    T(pdfQuebrar(val, f.reg, 11.5, largura * 0.5 - 24)[0] || '', x, yy - 15, 11.5, f.reg, cor.tinta);
  });
  y -= altCard + 22;

  // datas e responsáveis
  const gasto = ticketTempoGastoMs(t);
  const datas = [
    ['SOLICITADO EM', dataHoraBR(t.abertoEm)],
    ['INÍCIO DO ATENDIMENTO', t.iniciadoEm ? dataHoraBR(t.iniciadoEm) : '—'],
    ['CONCLUÍDO EM', t.concluidoEm ? dataHoraBR(t.concluidoEm) : '—'],
    ['TEMPO GASTO', gasto != null ? formatarDuracao(gasto) : '—']
  ];
  datas.forEach(([rot, val], i) => {
    const x = M + (i % 2) * (largura * 0.5), yy = y - Math.floor(i / 2) * 40;
    T(rot, x, yy, 8, f.bold, cor.suave); T(val, x, yy - 15, 11.5, f.reg, cor.tinta);
  });
  y -= 80;
  T('RESPONSÁVEL TÉCNICO', M, y, 8, f.bold, cor.suave); T(t.responsavelTecnico || '—', M, y - 15, 11.5, f.reg, cor.tinta);
  T('DESENVOLVIMENTO', M + largura * 0.5, y, 8, f.bold, cor.suave); T(t.responsavelDev || '—', M + largura * 0.5, y - 15, 11.5, f.reg, cor.tinta);
  y -= 46;

  pg.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.6, color: cor.linha });
  y -= 14;
  bloco('SOLICITAÇÃO', t.descricao || t.titulo);
  bloco('AJUSTES REALIZADOS', t.resumoCliente);
  garantir(40);
  T('Este relatório registra, para a sua ciência, os ajustes realizados na sua solicitação.', M, y, 9.5, f.reg, cor.suave);

  rodape();
  const bytes = await doc.save();
  return { blob: new Blob([bytes], { type: 'application/pdf' }), filename: `melhoria-${t.numero}-${nomeArquivoSeguro(cli.nome)}.pdf` };
}

function renderTickets() {
  if (_ticketAba === 'documentacao') { renderTicketsDocumentacao(); return; }
  const todos = getTickets().slice().sort((a, b) => new Date(b.abertoEm) - new Date(a.abertoEm));
  const abertos = todos.filter(t => t.status === 'aberto').length;
  const andamento = todos.filter(t => t.status === 'em_andamento').length;
  const atrasados = todos.filter(ticketAtrasado).length;
  const mes = mesAtualISO();
  const concluidosMes = todos.filter(t => t.status === 'concluido' && String(t.concluidoEm || '').startsWith(mes));
  const mediaMs = concluidosMes.length ? concluidosMes.reduce((s, t) => s + ticketTempoGastoMs(t), 0) / concluidosMes.length : null;

  const filtros = { ativos: 'Em aberto', aberto: 'Abertos', em_andamento: 'Em andamento', concluido: 'Concluídos', todos: 'Todos' };
  const lista = todos.filter(t => (_ticketFiltro === 'todos' ? true : _ticketFiltro === 'ativos' ? t.status !== 'concluido' : t.status === _ticketFiltro) && (_ticketTipoFiltro === 'todos' || ticketTipo(t) === _ticketTipoFiltro));

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Tickets</div>
        <div class="view-desc">O que os clientes solicitam e o que estamos fazendo — prazo de ${TICKET_PRAZO_DIAS_UTEIS} dias úteis e aviso ao cliente em cada etapa</div>
      </div>
      <button class="btn btn-primary" id="btnNovoTicket">+ Novo ticket</button>
    </div>

    ${ticketAbasHtml()}

    <div class="cards-grid">
      <div class="stat-card"><div class="stat-label">Abertos</div><div class="stat-value">${abertos}</div></div>
      <div class="stat-card"><div class="stat-label">Em andamento</div><div class="stat-value">${andamento}</div></div>
      <div class="stat-card"><div class="stat-label">Fora do prazo</div><div class="stat-value ${atrasados ? 'brick' : ''}">${atrasados}</div></div>
      <div class="stat-card"><div class="stat-label">Concluídos no mês${mediaMs != null ? ' · média ' + formatarDuracao(mediaMs) : ''}</div><div class="stat-value">${concluidosMes.length}</div></div>
    </div>

    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:8px;">
      <select class="input" id="tkFiltroTipo" style="max-width:200px;">
        <option value="todos">Todos os tipos</option>
        ${Object.entries(TICKET_TIPOS).map(([k, v]) => `<option value="${k}" ${_ticketTipoFiltro === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </div>
    <div class="tabs" role="tablist">
      ${Object.entries(filtros).map(([k, v]) => `<button class="tab-btn ${_ticketFiltro === k ? 'active' : ''}" data-ticket-filtro="${k}" role="tab">${v}</button>`).join('')}
    </div>

    ${lista.length === 0 ? emptyState(todos.length ? 'Nada neste filtro' : 'Nenhum ticket ainda', todos.length ? 'Troque o filtro acima para ver os outros tickets.' : 'Clique em "+ Novo ticket" para registrar a primeira solicitação de um cliente.') : `
    <div class="ledger">
      ${lista.map(t => {
        const cli = clientById(t.clienteId);
        const atras = ticketAtrasado(t);
        const gasto = ticketTempoGastoMs(t);
        const avisou = ev => (t.avisos || []).some(a => a.evento === ev);
        return `
        <div class="ledger-row ticket-row">
          <div class="ledger-main">
            <div class="ledger-title"><span class="ticket-num">${escapeHtml(t.numero)}</span> ${escapeHtml(t.titulo)} <span class="avulso-tag">${TICKET_TIPOS[ticketTipo(t)]}</span></div>
            <div class="ledger-sub">${escapeHtml(cli ? cli.nome : 'Cliente removido')} · aberto em ${dataHoraBR(t.abertoEm)} · prazo ${formatDateBR(ticketDataISO(t.prazoEm))}${atras ? ' <b style="color:var(--brick);">(fora do prazo)</b>' : ''}${gasto != null ? ' · ⏱️ ' + formatarDuracao(gasto) : ''}</div>
            <div class="ledger-sub">Técnico: ${escapeHtml(t.responsavelTecnico || '—')} · Desenvolvimento: ${escapeHtml(t.responsavelDev || '—')}</div>
            <details class="ticket-details">
              <summary>Detalhes internos</summary>
              <div class="ticket-detail-body">
                <div><b>Descrição:</b> ${escapeHtml(t.descricao || '—')}</div>
                <div><b>Merge / entrega:</b> ${escapeHtml(t.merge || '—')}</div>
                <div><b>O que foi feito:</b> ${escapeHtml(t.resumoTecnico || '—')}</div>
                ${ticketTipo(t) === 'melhoria' ? `<div><b>Texto para o cliente (relatório):</b> ${escapeHtml(t.resumoCliente || '—')}</div>` : ''}
                <div class="ledger-sub" style="margin-top:6px;">
                  Aberto ${dataHoraBR(t.abertoEm)}${t.iniciadoEm ? ' · iniciado ' + dataHoraBR(t.iniciadoEm) : ''}${t.concluidoEm ? ' · concluído ' + dataHoraBR(t.concluidoEm) : ''}
                  ${(t.avisos || []).length ? '<br>Avisos ao cliente: ' + t.avisos.map(a => `${TICKET_STATUS[a.evento]} (${dataHoraBR(a.em)})`).join(', ') : ''}
                </div>
              </div>
            </details>
          </div>
          <span class="stamp-badge ${TICKET_PRIORIDADE_STAMP[t.prioridade] || 'stamp-pausado'}">${TICKET_PRIORIDADES[t.prioridade] || ''}</span>
          <span class="stamp-badge ${TICKET_STATUS_STAMP[t.status]}">${TICKET_STATUS[t.status]}</span>
          <div class="ledger-actions" style="flex-wrap:wrap;">
            ${t.status === 'aberto' ? `<button class="btn btn-primary btn-sm" data-ticket-iniciar="${t.id}">▶ Iniciar</button>` : ''}
            ${t.status !== 'concluido' ? `<button class="btn btn-ghost btn-sm" data-ticket-concluir="${t.id}">✓ Concluir</button>` : ''}
            ${cli ? `<button class="btn btn-whatsapp btn-sm" data-ticket-avisar="${t.id}" title="${t.status === 'concluido' ? 'Abre a mensagem de conclusão (com o PDF, se for melhoria) para enviar de novo' : 'Avisar o cliente sobre a situação atual'}">${t.status === 'concluido' ? (avisou('concluido') ? '↻ Reenviar conclusão' : '📤 Enviar conclusão') : (avisou(t.status) ? '✓ Avisado' : 'Avisar')}</button>` : ''}
            <button class="btn btn-ghost btn-sm" data-ticket-edit="${t.id}">Editar</button>
            <button class="btn btn-danger btn-sm" data-ticket-del="${t.id}">Excluir</button>
          </div>
        </div>`;
      }).join('')}
    </div>`}
  `;

  qs('#btnNovoTicket').onclick = () => openTicketModal();
  ticketAbasBind();
  qs('#tkFiltroTipo').onchange = (e) => { _ticketTipoFiltro = e.target.value; renderTickets(); };
  qsa('[data-ticket-relatorio]').forEach(b => b.onclick = () => {
    const t = getTickets().find(x => x.id === b.dataset.ticketRelatorio);
    const cli = clientById(t.clienteId);
    if (!cli) { alert('Cliente do ticket não encontrado.'); return; }
    openSendWhatsappModal(`Relatório de melhoria — ${t.numero}`, { nome: cli.nome, telefone: cli.telefone || '' }, ticketMensagemCliente(t, 'concluido'), null, { pdf: () => gerarRelatorioMelhoriaPDF(t.id) });
  });
  qsa('[data-ticket-filtro]').forEach(b => b.onclick = () => { _ticketFiltro = b.dataset.ticketFiltro; renderTickets(); });
  qsa('[data-ticket-iniciar]').forEach(b => b.onclick = () => ticketIniciar(b.dataset.ticketIniciar));
  qsa('[data-ticket-concluir]').forEach(b => b.onclick = () => openTicketModal(b.dataset.ticketConcluir, { concluir: true }));
  qsa('[data-ticket-avisar]').forEach(b => b.onclick = () => ticketNotificar(b.dataset.ticketAvisar, getTickets().find(x => x.id === b.dataset.ticketAvisar).status));
  qsa('[data-ticket-edit]').forEach(b => b.onclick = () => openTicketModal(b.dataset.ticketEdit));
  qsa('[data-ticket-del]').forEach(b => b.onclick = () => {
    if (!confirm('Excluir este ticket? Essa ação não pode ser desfeita.')) return;
    saveTickets(getTickets().filter(t => t.id !== b.dataset.ticketDel));
    renderTickets();
  });
}


function ticketAbasHtml() {
  const nDocs = getTickets().filter(ticketTemDocumentacao).length;
  return `<div class="tabs" role="tablist" style="margin-bottom:14px;">
    <button class="tab-btn ${_ticketAba === 'tickets' ? 'active' : ''}" data-ticket-aba="tickets" role="tab">Tickets</button>
    <button class="tab-btn ${_ticketAba === 'documentacao' ? 'active' : ''}" data-ticket-aba="documentacao" role="tab">Documentação <span class="tab-count">${nDocs}</span></button>
  </div>`;
}
function ticketAbasBind() {
  qsa('[data-ticket-aba]').forEach(b => b.onclick = () => { _ticketAba = b.dataset.ticketAba; renderTickets(); });
}
// entra na documentação todo ticket concluído ou que já tenha algo documentado
function ticketTemDocumentacao(t) {
  return t.status === 'concluido' || !!(t.docCausa || t.docArquivos || t.docObservacoes || t.resumoTecnico || t.merge);
}

// Base de conhecimento: o que foi desenvolvido em cada ticket, pra consultar em casos futuros.
function renderTicketsDocumentacao() {
  const itens = getTickets().filter(ticketTemDocumentacao).sort((a, b) => new Date(b.concluidoEm || b.abertoEm) - new Date(a.concluidoEm || a.abertoEm));
  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Tickets</div>
        <div class="view-desc">Documentação do que foi desenvolvido — pesquise por cliente, problema, arquivo ou solução antes de repetir o trabalho</div>
      </div>
    </div>
    ${ticketAbasHtml()}
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
      <input class="input" id="docBusca" placeholder="Buscar na documentação…" style="flex:1; min-width:220px;">
      <select class="input" id="docTipo" style="max-width:200px;">
        <option value="todos">Todos os tipos</option>
        ${Object.entries(TICKET_TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select>
    </div>
    ${itens.length === 0 ? emptyState('Nada documentado ainda', 'Quando você concluir um ticket (ou preencher a documentação técnica nele), ele aparece aqui para consulta.') : `
    <div class="ledger" id="docLista">
      ${itens.map(t => {
        const cli = clientById(t.clienteId);
        const campos = [
          ['Descrição da solicitação', t.descricao], ['Causa / contexto', t.docCausa], ['O que foi feito', t.resumoTecnico],
          ['Arquivos / módulos afetados', t.docArquivos], ['Merge / entrega', t.merge], ['Cuidados para o futuro', t.docObservacoes]
        ];
        const busca = [t.numero, t.titulo, cli && cli.nome, TICKET_TIPOS_TEXTO[ticketTipo(t)], ...campos.map(c => c[1])].join(' ').toLowerCase();
        return `
        <div class="ledger-row ticket-row doc-item" data-tipo="${ticketTipo(t)}" data-busca="${escapeHtml(busca)}">
          <div class="ledger-main">
            <div class="ledger-title"><span class="ticket-num">${escapeHtml(t.numero)}</span> ${escapeHtml(t.titulo)} <span class="avulso-tag">${TICKET_TIPOS[ticketTipo(t)]}</span></div>
            <div class="ledger-sub">${escapeHtml(cli ? cli.nome : 'Cliente removido')} · ${t.concluidoEm ? 'concluído em ' + dataHoraBR(t.concluidoEm) : TICKET_STATUS[t.status]}${ticketTempoGastoMs(t) != null ? ' · ⏱️ ' + formatarDuracao(ticketTempoGastoMs(t)) : ''} · Dev: ${escapeHtml(t.responsavelDev || '—')}</div>
            <details class="ticket-details" open>
              <summary>Documentação</summary>
              <div class="ticket-detail-body">
                ${campos.map(([rot, val]) => `<div><b>${rot}:</b> ${escapeHtml(val || '—')}</div>`).join('')}
              </div>
            </details>
          </div>
          <div class="ledger-actions" style="flex-wrap:wrap;">${cli && t.status === 'concluido' ? `<button class="btn btn-whatsapp btn-sm" data-ticket-avisar="${t.id}" title="Abre a mensagem de conclusão (com o PDF, se for melhoria) para enviar de novo">${(t.avisos || []).some(a => a.evento === 'concluido') ? '↻ Reenviar conclusão' : '📤 Enviar conclusão'}</button>` : ''}<button class="btn btn-ghost btn-sm" data-ticket-edit="${t.id}">Editar</button></div>
        </div>`;
      }).join('')}
    </div>
    <div class="empty-state hidden" id="docVazio"><div class="empty-title">Nenhum resultado</div></div>`}
  `;
  ticketAbasBind();
  qsa('[data-ticket-edit]').forEach(b => b.onclick = () => openTicketModal(b.dataset.ticketEdit));
  qsa('[data-ticket-avisar]').forEach(b => b.onclick = () => ticketNotificar(b.dataset.ticketAvisar, 'concluido'));
  const filtrar = () => {
    const termo = (qs('#docBusca').value || '').trim().toLowerCase(), tipo = qs('#docTipo').value;
    let visiveis = 0;
    qsa('.doc-item').forEach(el => {
      const ok = (tipo === 'todos' || el.dataset.tipo === tipo) && (!termo || el.dataset.busca.includes(termo));
      el.style.display = ok ? '' : 'none';
      if (ok) visiveis++;
    });
    const v = qs('#docVazio'); if (v) v.classList.toggle('hidden', visiveis > 0);
  };
  if (qs('#docBusca')) { qs('#docBusca').addEventListener('input', filtrar); qs('#docTipo').onchange = filtrar; }
}

// ---------- RESUMO RÁPIDO → TICKET (interpretador por regras, sem IA/servidor) ----------
// Lê um texto solto (ou com linhas "Cliente: ...", "Assunto: ...") e devolve os
// campos do ticket que conseguiu deduzir. Tudo é conferido por você antes de salvar.
const TK_PALAVRAS_TIPO = {
  bug: ['erro', 'bug', 'bugado', 'nao funciona', 'nao esta funcionando', 'nao ta funcionando', 'parou de funcionar', 'parou', 'quebrou', 'quebrado', 'travando', 'trava', 'travou', 'falha', 'falhando', 'nao abre', 'nao carrega', 'nao aparece', 'nao consegue', 'nao consigo', 'fora do ar', 'problema', 'bugou', 'sumiu', 'nao envia', 'nao salva'],
  melhoria: ['adicionar', 'adiciona', 'incluir', 'inclui', 'novo ', 'nova ', 'melhorar', 'melhoria', 'criar', 'implementar', 'funcionalidade', 'gostaria', 'queria', 'quero', 'seria bom', 'seria legal', 'sugestao', 'integrar', 'integracao', 'nova pagina', 'novo botao', 'novo campo'],
  manutencao: ['atualizar', 'atualizacao', 'trocar', 'alterar', 'mudar', 'ajustar', 'ajuste', 'renovar', 'dominio', 'hospedagem', 'backup', 'migrar', 'manutencao', 'remover', 'tirar', 'substituir', 'corrigir texto', 'trocar foto', 'trocar imagem', 'certificado', 'ssl']
};
const TK_PALAVRAS_PRIORIDADE = {
  urgente: ['urgente', 'urgencia', 'emergencia', 'critico', 'imediato', 'imediatamente', 'fora do ar', 'parou tudo', 'agora mesmo', 'o mais rapido possivel', 'nao consigo vender', 'nao consegue vender', 'perdendo venda', 'perdendo vendas'],
  alta: ['importante', 'prioridade', 'prioritario', 'o quanto antes', 'quanto antes', 'rapido', 'amanha', 'hoje', 'prejudicando', 'reclamando', 'reclamacao', 'cliente reclamou'],
  baixa: ['sem pressa', 'quando puder', 'quando der', 'baixa prioridade', 'sem urgencia', 'nao e urgente', 'nao tem urgencia', 'com calma', 'sem correria']
};

function ticketInterpretarResumo(texto) {
  const res = { avisos: [] };
  const original = String(texto || '').trim();
  if (!original) return res;

  // 1) linhas rotuladas ("Cliente: Maria", "Assunto: ...")
  const ROTULOS = {
    cliente: 'cliente', assunto: 'titulo', titulo: 'titulo', tipo: 'tipo', prioridade: 'prioridade',
    descricao: 'descricao', causa: 'docCausa', contexto: 'docCausa', arquivos: 'docArquivos', modulos: 'docArquivos',
    cuidados: 'docObservacoes', observacao: 'docObservacoes', observacoes: 'docObservacoes', obs: 'docObservacoes',
    feito: 'resumoTecnico', resumo: 'resumoTecnico', merge: 'merge', pr: 'merge', link: 'merge',
    'tecnico': 'responsavelTecnico', 'responsavel': 'responsavelTecnico', dev: 'responsavelDev', desenvolvedor: 'responsavelDev'
  };
  const rot = {};
  const livres = [];
  original.split(/\r?\n/).forEach(linha => {
    const m = linha.match(/^\s*([A-Za-zÀ-ÿ ]{2,20})\s*[:\-–]\s*(.+)$/);
    const chave = m ? ROTULOS[semAcento(m[1]).trim()] : null;
    if (chave) rot[chave] = (rot[chave] ? rot[chave] + '\n' : '') + m[2].trim();
    else if (linha.trim()) livres.push(linha.trim());
  });
  const corpo = livres.join('\n');
  const tudo = original;
  const t = ' ' + semAcento(tkNormalizarTexto(tudo)).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ') + ' '; // abreviações ("add", "n funciona") já por extenso

  // 2) cliente: rótulo ou melhor correspondência de nome na lista
  const STOP = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'ltda', 'me', 'epp', 'eireli', 'the', 'cia', 'sa', 'loja', 'casa', 'studio']);
  const alvoCliente = semAcento(rot.cliente || tudo).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ');
  const alvoPalavras = new Set(alvoCliente.split(' ').filter(Boolean));
  let melhor = null, melhorScore = 0, empate = false;
  getClients().forEach(c => {
    const nomeN = semAcento(c.nome).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!nomeN) return;
    let score = 0;
    if ((' ' + alvoCliente + ' ').includes(' ' + nomeN + ' ')) score = 100 + nomeN.length; // nome completo
    else {
      const ps = nomeN.split(' ').filter(w => w.length >= 3 && !STOP.has(w));
      score = ps.filter(w => alvoPalavras.has(w)).length;
    }
    if (score > melhorScore) { melhor = c; melhorScore = score; empate = false; }
    else if (score === melhorScore && score > 0) empate = true;
  });
  if (melhor && !empate) res.clienteId = melhor.id;
  else if (melhor && empate) res.avisos.push('Mais de um cliente combina com o texto — escolha o cliente manualmente.');
  else res.avisos.push('Não achei o cliente no texto — escolha manualmente.');

  // 3) tipo
  const achadas = (lista) => lista.filter(w => t.includes(' ' + w.trim() + ' ')).map(w => w.trim()); // palavra inteira, sem pegar pedaços
  const conta = (lista) => achadas(lista).length;
  const tiposValidos = Object.keys(TICKET_TIPOS);
  const tipoRot = rot.tipo ? tiposValidos.find(k => semAcento(rot.tipo).startsWith(semAcento(TICKET_TIPOS_TEXTO[k]).slice(0, 4))) : null;
  if (tipoRot) res.tipo = tipoRot;
  else {
    const sc = { bug: conta(TK_PALAVRAS_TIPO.bug), melhoria: conta(TK_PALAVRAS_TIPO.melhoria), manutencao: conta(TK_PALAVRAS_TIPO.manutencao) };
    const max = Math.max(sc.bug, sc.melhoria, sc.manutencao);
    res.tipo = max === 0 ? 'manutencao' : (sc.bug === max ? 'bug' : sc.melhoria === max ? 'melhoria' : 'manutencao');
    if (max === 0) res.avisos.push('Não ficou claro o tipo — deixei como Manutenção, confira.');
    else res.motivoTipo = 'texto fala em "' + achadas(TK_PALAVRAS_TIPO[res.tipo]).slice(0, 2).join('", "') + '"';
  }

  // 4) prioridade (negações como "sem pressa" / "não é urgente" vêm antes)
  const prioRot = rot.prioridade ? Object.keys(TICKET_PRIORIDADES).find(k => semAcento(rot.prioridade).startsWith(semAcento(TICKET_PRIORIDADES[k]).slice(0, 4))) : null;
  const motivoPrio = (k) => { res.prioridade = k; res.motivoPrioridade = 'texto fala em "' + achadas(TK_PALAVRAS_PRIORIDADE[k])[0] + '"'; };
  if (prioRot) { res.prioridade = prioRot; res.motivoPrioridade = 'informada no texto'; }
  else if (conta(TK_PALAVRAS_PRIORIDADE.baixa) > 0) motivoPrio('baixa');
  else if (conta(TK_PALAVRAS_PRIORIDADE.urgente) > 0) motivoPrio('urgente');
  else if (conta(TK_PALAVRAS_PRIORIDADE.alta) > 0) motivoPrio('alta');
  else { res.prioridade = res.tipo === 'bug' ? 'alta' : 'media'; res.motivoPrioridade = res.tipo === 'bug' ? 'padrão para bug' : 'padrão'; }

  // 5) assunto e descrição — redigidos (sem nome do cliente, sem "falou que", sem "tá urgente", abreviações escritas por extenso)
  const cliRes = res.clienteId ? getClients().find(c => c.id === res.clienteId) : null;
  const textoBase = (rot.descricao || corpo || (Object.keys(rot).length ? '' : tudo)).replace(/https?:\/\/\S+/g, ' ').trim();
  const frases = tkFrasesLimpas(textoBase, cliRes);
  res.titulo = rot.titulo ? tkAjustarTitulo(tkNormalizarTexto(rot.titulo)) : tkAjustarTitulo(frases[0] || '');
  res.onde = tkDetectarOnde(tkNormalizarTexto(tudo));
  res.descricao = tkMontarDescricao(frases, res.tipo, res.onde);

  // 6) documentação técnica: o que veio com rótulo é usado como está; o resto é sugerido conforme o tipo
  ['docCausa', 'docObservacoes', 'resumoTecnico', 'responsavelTecnico', 'responsavelDev'].forEach(k => { if (rot[k]) res[k] = rot[k]; });
  const arquivos = rot.docArquivos || tkExtrairArquivos(tudo);
  if (arquivos) res.docArquivos = arquivos;
  const link = rot.merge || (tudo.match(/https?:\/\/(?:www\.)?(?:github|gitlab|bitbucket)\.com\/\S+/i) || [])[0];
  if (link) res.merge = link;
  const sug = tkDocsSugeridos({ tipo: res.tipo, titulo: res.titulo, frases, onde: res.onde });
  if (!res.docCausa) res.docCausa = sug.docCausa;
  if (!res.docObservacoes) res.docObservacoes = sug.docObservacoes;
  res.motivoTipo = tipoRot ? 'informado no texto' : res.motivoTipo;
  return res;
}

// ---------- redação automática do ticket ----------
// Abreviações e gírias comuns de WhatsApp → escrita por extenso (só palavra inteira).
const TK_ABREVIACOES = [
  ['tá', 'está'], ['ta', 'está'], ['tô', 'estou'], ['tb', 'também'], ['tbm', 'também'], ['vc', 'você'], ['vcs', 'vocês'],
  ['q', 'que'], ['pq', 'porque'], ['pra', 'para'], ['pro', 'para o'], ['pros', 'para os'], ['n', 'não'], ['nao', 'não'], ['ñ', 'não'],
  ['msm', 'mesmo'], ['td', 'tudo'], ['tds', 'todos'], ['hj', 'hoje'], ['qdo', 'quando'], ['qnd', 'quando'], ['cel', 'celular'],
  ['msg', 'mensagem'], ['add', 'adicionar'], ['pc', 'computador'], ['vlw', ''], ['obg', ''], ['pfv', ''], ['pf', ''], ['por favor', ''], ['né', ''],
  ['tipo assim', ''], ['sabe', '']
];
const TK_LOCAIS = [
  ['celular', 'celular'], ['iphone', 'iPhone'], ['android', 'Android'], ['tablet', 'tablet'], ['computador', 'computador'],
  ['notebook', 'computador'], ['pc', 'computador'], ['aplicativo', 'aplicativo'], ['app', 'aplicativo'], ['site', 'site'],
  ['loja virtual', 'loja virtual'], ['checkout', 'checkout'], ['carrinho', 'carrinho'], ['painel', 'painel administrativo'],
  ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['email', 'e-mail'], ['e mail', 'e-mail'], ['google', 'Google']
];
const TK_CONECTORES = new Set(['da', 'de', 'do', 'das', 'dos', 'na', 'no', 'nas', 'nos', 'a', 'o', 'e', 'que', 'com', 'para', 'em', 'um', 'uma', 'os', 'as', 'cliente', 'loja', 'casa', 'studio', 'empresa']);

function tkTrocarPalavra(s, de, para) {
  const esc = de.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return s.replace(new RegExp(`(^|[^\\p{L}\\d])${esc}(?=$|[^\\p{L}\\d])`, 'giu'), (m, ini) => ini + para);
}
function tkNormalizarTexto(s) {
  let r = ' ' + String(s || '') + ' ';
  TK_ABREVIACOES.forEach(([de, para]) => { r = tkTrocarPalavra(r, de, para); });
  return r.replace(/\b(k{3,}|rs+|ha(ha)+)\b/gi, '').replace(/\s+([,.!?])/g, '$1').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim();
}
function tkCapitalizar(s) { s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

// Limpa uma frase: tira saudação, "Fulano falou que", nome do cliente, urgência e conectores soltos.
function tkLimparFrase(frase, cliente) {
  let s = tkNormalizarTexto(frase);
  for (let i = 0; i < 2; i++) s = s.replace(/^(oi|olá|ola|bom dia|boa tarde|boa noite|e aí|tudo bem|tudo bom)[,!.\s]*/i, '');
  const prefixo = String.raw`^((o|a)\s+)?(cliente\s+)?(?:\S+\s+){0,6}?`;
  s = s.replace(new RegExp(prefixo + String.raw`(falou|disse|avisou|informou|relatou|reclamou|comentou|explicou|mandou mensagem dizendo|mandou dizendo|está dizendo|esta dizendo)\s+(que|de)\s+`, 'i'), '')
    .replace(new RegExp(prefixo + String.raw`(pediu|pede|solicitou|está pedindo|esta pedindo)\s+(para|que|de)?\s*`, 'i'), '')
    .replace(new RegExp(prefixo + String.raw`(quer|queria|precisa|precisaria|gostaria|deseja)\s+(de\s+|que\s+)?`, 'i'), '');
  s = s.replace(/[,;]?\s*(e|é|está|esta)?\s*(muito\s+|bem\s+)?(urgente|urgência|urgencia)\b[,.!]*/gi, '')
    .replace(/[,;]?\s*(com urgência|o mais rápido possível|o quanto antes|assim que possível|assim que der|para ontem|sem pressa|quando puder|quando der|com calma)\b[,.!]*/gi, '');
  if (cliente) {
    const STOPN = new Set(['da', 'de', 'do', 'das', 'dos', 'e', 'ltda', 'me', 'epp', 'eireli', 'cia', 'sa']);
    const tokens = new Set(semAcento(cliente.nome).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOPN.has(w)));
    const saida = [];
    let removeu = false;
    s.split(/\s+/).forEach(w => {
      const base = semAcento(w).replace(/[^a-z0-9]/g, '');
      if (tokens.has(base) || (removeu && ['ltda', 'me', 'epp', 'eireli', 'sa'].includes(base))) {
        while (saida.length && TK_CONECTORES.has(semAcento(saida[saida.length - 1]).replace(/[^a-z]/g, ''))) saida.pop();
        if (/[,.!?]$/.test(w) && saida.length) saida[saida.length - 1] += w.slice(-1);
        removeu = true;
      } else { saida.push(w); removeu = false; }
    });
    s = saida.join(' ');
  }
  return s.replace(/^[\s,;:.\-–]+/, '')
    .replace(/^(e|aí|ai|então|entao|que|daí|dai)\s+/i, '')
    .replace(/[,\s]+(obrigad[oa]|valeu|grat[oa]|abraços?|att)[!.]*$/i, '')
    .replace(/\s{2,}/g, ' ').replace(/[\s,;:\-–]+$/, '').trim();
}
// Quebra o relato em frases já limpas (descarta saudações e "obrigado").
function tkFrasesLimpas(texto, cliente) {
  return String(texto || '').split(/\n+|(?<=[.!?])\s+/)
    .map(f => tkLimparFrase(f.replace(/[.!?]+$/, ''), cliente))
    .filter(f => f.length >= 4 && !/^(obrigad[oa]|valeu|abraço|att|atenciosamente|grato|grata)\b/i.test(f))
    .map(tkCapitalizar);
}
// Título curto e direto: sem artigo no começo, até ~70 caracteres, cortado em lugar que faz sentido (sem "…").
function tkAjustarTitulo(frase) {
  let s = String(frase || '').replace(/^(o|a|os|as|um|uma)\s+/i, '').trim();
  if (s.length > 60) {
    const corte = s.search(/,\s|\s(porque|pois|já que|mas|só que|e também|então)\s/i);
    if (corte >= 15) s = s.slice(0, corte);
  }
  if (s.length > 70) s = s.slice(0, 71).replace(/\s+\S*$/, '');
  for (let i = 0; i < 3; i++) s = s.replace(/[\s,;:]+(de|da|do|e|que|no|na|com|para|em|o|a|os|as|um|uma|mas|porque)$/i, '').replace(/[\s,;:.]+$/, '');
  return tkCapitalizar(s);
}
function tkDetectarOnde(texto) {
  const t = ' ' + semAcento(texto).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  return Array.from(new Set(TK_LOCAIS.filter(([w]) => t.includes(' ' + w + ' ')).map(([, rot]) => rot)));
}
function tkExtrairArquivos(texto) {
  return Array.from(new Set(String(texto || '').match(/[\w./-]+\.(?:js|css|html|php|py|json|jsx|tsx|ts|vue|md|sql)\b/gi) || [])).join(', ');
}
function tkListaTexto(itens) { return itens.length <= 1 ? (itens[0] || '') : itens.slice(0, -1).join(', ') + ' e ' + itens[itens.length - 1]; }
// Descrição (vai também no PDF da melhoria): o relato reescrito + onde acontece, em linguagem simples.
function tkMontarDescricao(frases, tipo, onde) {
  if (!frases.length) return '';
  return frases.map(f => /[.!?]$/.test(f) ? f : f + '.').join(' ');
}
// Documentação interna sugerida conforme o tipo — nada é inventado: a causa fica marcada como "a confirmar".
const TK_CAUSA_PENDENTE = 'Causa ainda não confirmada — atualizar após a análise.';
function tkDocsSugeridos({ tipo, titulo, frases, onde }) {
  const extra = (frases || []).slice(1).map(f => /[.!?]$/.test(f) ? f : f + '.').join(' ');
  const ondeTxt = onde && onde.length ? tkListaTexto(onde) : '';
  const tit = String(titulo || '').replace(/[.!?]+$/, '');
  if (tipo === 'bug') return {
    docCausa: `Sintoma relatado pelo cliente: ${tit}.${extra ? ' Detalhes: ' + extra : ''}\n${TK_CAUSA_PENDENTE}`,
    docObservacoes: `Depois de corrigir, testar ${ondeTxt ? 'em: ' + ondeTxt + ' —' : 'no mesmo cenário relatado'} e conferir as outras telas que usam o mesmo recurso, para o problema não voltar.`
  };
  if (tipo === 'melhoria') return {
    docCausa: `Pedido de melhoria do cliente: ${tit}.${extra ? ' Contexto: ' + extra : ''}`,
    docObservacoes: 'Validar com o cliente antes de publicar e descrever o ajuste no texto "Ajustes realizados" (vai no PDF do relatório).'
  };
  return {
    docCausa: `Manutenção solicitada pelo cliente: ${tit}.${extra ? ' Detalhes: ' + extra : ''}`,
    docObservacoes: `Fazer backup antes de alterar e conferir${ondeTxt ? ' (' + ondeTxt + ')' : ' o site'} funcionando normalmente depois da mudança.`
  };
}
// Na edição/conclusão: completa só os campos de documentação que estão vazios, com base no que já foi preenchido.
function ticketCompletarDocumentacaoNoForm() {
  const v = id => (qs(id) ? qs(id).value.trim() : '');
  const tipo = v('#tkTipo'), titulo = v('#tkTitulo'), descricao = v('#tkDescricao'), feito = v('#tkResumo');
  const frases = tkFrasesLimpas(descricao, null);
  const onde = tkDetectarOnde(titulo + ' ' + descricao);
  const sug = tkDocsSugeridos({ tipo, titulo, frases, onde });
  const preenchidos = [], avisos = [];
  const set = (id, val, nome) => { if (qs(id) && !v(id) && val) { qs(id).value = val; preenchidos.push(nome); } };
  set('#tkDocCausa', sug.docCausa, 'causa');
  set('#tkDocArquivos', tkExtrairArquivos([feito, v('#tkMerge'), descricao].join(' ')), 'arquivos');
  set('#tkDocObs', sug.docObservacoes, 'cuidados');
  // texto do PDF do cliente: o detalhe técnico só entra se não tiver nome de arquivo/link (isso é interno)
  const feitoCliente = feito && !tkExtrairArquivos(feito) && !/https?:\/\//i.test(feito) ? ' ' + tkCapitalizar(tkNormalizarTexto(feito)).replace(/([^.!?])$/, '$1.') : '';
  if (tipo === 'melhoria' && feito) set('#tkResumoCliente', `Realizamos o ajuste solicitado: ${titulo.replace(/[.!?]+$/, '')}.${feitoCliente}`, 'texto para o cliente');
  if (v('#tkDocCausa').includes(TK_CAUSA_PENDENTE)) avisos.push('a causa ainda está como "não confirmada" — escreva a causa real');
  if (!feito) avisos.push('"O que foi feito" está vazio');
  if (!v('#tkDocArquivos')) avisos.push('informe os arquivos/módulos alterados');
  return { preenchidos, avisos };
}

function ticketAplicarResumoNoForm(r) {
  const set = (id, v) => { if (v !== undefined && v !== null && v !== '') qs(id).value = v; };
  set('#tkCliente', r.clienteId);
  if (r.tipo) { qs('#tkTipo').value = r.tipo; qs('#tkTipo').dispatchEvent(new Event('change')); }
  set('#tkPrioridade', r.prioridade);
  set('#tkTitulo', r.titulo);
  set('#tkDescricao', r.descricao);
  set('#tkResumo', r.resumoTecnico);
  set('#tkDocCausa', r.docCausa);
  set('#tkDocArquivos', r.docArquivos);
  set('#tkDocObs', r.docObservacoes);
  set('#tkMerge', r.merge);
  set('#tkTecnico', r.responsavelTecnico);
  set('#tkDev', r.responsavelDev);
}

function openTicketModal(id, opts) {
  opts = opts || {};
  const editing = id ? getTickets().find(t => t.id === id) : null;
  const clients = getClients();
  if (!clients.length) { alert('Cadastre um cliente primeiro para abrir um ticket.'); return; }
  const s = getSettings();
  const nomes = Array.from(new Set([
    s.seuNome, 'Dalton',
    ...getColaboradores().map(c => c.apelido),
    ...getNegociacoes().map(n => n.colaboradora),
    ...getTickets().flatMap(t => [t.responsavelTecnico, t.responsavelDev])
  ].filter(Boolean)));
  const statusInicial = opts.concluir ? 'concluido' : (editing ? editing.status : 'aberto');
  const numero = editing ? editing.numero : ticketProximoNumero();
  const prazoISO = ticketDataISO(editing ? editing.prazoEm : addDiasUteis(new Date(), TICKET_PRAZO_DIAS_UTEIS).toISOString());
  const tempoManualMin = editing && editing.tempoManualMs > 0 ? Math.round(editing.tempoManualMs / 60000) : null;
  const tempoManualH = tempoManualMin != null ? Math.floor(tempoManualMin / 60) : '';
  const tempoManualM = tempoManualMin != null ? tempoManualMin % 60 : '';

  openModal(`
    <div class="modal-title">${opts.concluir ? 'Concluir ' + escapeHtml(numero) : editing ? 'Editar ' + escapeHtml(numero) : 'Novo ticket'}</div>
    <form id="ticketForm">
      ${editing ? '' : `
      <div class="field" style="background:var(--paper-2, rgba(5,89,245,.06)); border:1px dashed var(--line, #9bb); border-radius:8px; padding:12px;">
        <label class="field-label">⚡ Resumo rápido (opcional) — escreva do seu jeito que eu preencho o formulário</label>
        <textarea class="input" id="tkResumoRapido" style="min-height:70px; font-family:inherit; font-size:14px;" placeholder="Ex.: A Maria da Padaria Sol falou que o botão de pagar não funciona no celular, tá urgente  (Ctrl+Enter preenche)"></textarea>
        <div style="display:flex; gap:8px; align-items:center; margin-top:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-sm" id="btnPreencherResumo">Preencher automaticamente</button>
          <span class="view-desc" id="tkResumoRapidoMsg" style="margin:0;"></span>
        </div>
      </div>`}
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nº do ticket</label>
          <input class="input" value="${escapeHtml(numero)}" readonly>
        </div>
        <div class="field">
          <label class="field-label">Aberto em (automático)</label>
          <input class="input" value="${dataHoraBR(editing ? editing.abertoEm : new Date().toISOString())}" readonly>
        </div>
      </div>
      <div class="field">
        <label class="field-label">Cliente</label>
        <select class="input" id="tkCliente" required>
          ${clients.map(c => `<option value="${c.id}" ${editing && editing.clienteId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Tipo</label>
          <select class="input" id="tkTipo">
            ${Object.entries(TICKET_TIPOS).map(([k, v]) => `<option value="${k}" ${(editing ? ticketTipo(editing) : 'bug') === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label">Prioridade</label>
          <select class="input" id="tkPrioridade">
            ${Object.entries(TICKET_PRIORIDADES).map(([k, v]) => `<option value="${k}" ${(editing ? editing.prioridade : 'media') === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
        ${editing ? `<div class="field">
          <label class="field-label">Status do andamento</label>
          <select class="input" id="tkStatus">
            ${Object.entries(TICKET_STATUS).map(([k, v]) => `<option value="${k}" ${statusInicial === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>` : ''}
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Prazo para conclusão (o cliente vê)</label>
          <input type="date" class="input" id="tkPrazo" required value="${prazoISO}">
        </div>
        ${editing ? `<div class="field">
          <label class="field-label">Tempo gasto — ajuste manual</label>
          <div style="display:flex; gap:6px; align-items:center;">
            <input type="number" min="0" class="input" id="tkTempoH" value="${tempoManualH}" placeholder="0" style="width:45%;"> <span>h</span>
            <input type="number" min="0" max="59" class="input" id="tkTempoM" value="${tempoManualM}" placeholder="0" style="width:45%;"> <span>min</span>
          </div>
          <div class="view-desc" style="margin:4px 0 0;">Vazio = automático (${formatarDuracao(ticketTempoAutoMs(editing))}${editing.concluidoEm ? '' : ' até agora'}). Só vale depois de concluído.</div>
        </div>` : ''}
      </div>
      <div class="field">
        <label class="field-label">Assunto (o cliente vê este título)</label>
        <input class="input" id="tkTitulo" required value="${editing ? escapeHtml(editing.titulo) : ''}" placeholder="Ex.: Ajustar o formulário de contato">
      </div>
      <div class="field">
        <label class="field-label">Descrição da solicitação</label>
        <textarea class="input" id="tkDescricao" style="min-height:80px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.descricao || '') : ''}</textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Responsável técnico</label>
          <input class="input" id="tkTecnico" list="tkNomes" value="${escapeHtml(editing ? editing.responsavelTecnico || '' : (s.seuNome || ''))}">
        </div>
        <div class="field">
          <label class="field-label">Responsável pelo desenvolvimento</label>
          <input class="input" id="tkDev" list="tkNomes" value="${escapeHtml(editing ? editing.responsavelDev || '' : '')}">
        </div>
        <datalist id="tkNomes">${nomes.map(n => `<option value="${escapeHtml(n)}">`).join('')}</datalist>
      </div>
      <div class="field">
        <label class="field-label">Merge / entrega (link do pull request, branch ou commit — interno)</label>
        <input class="input" id="tkMerge" value="${editing ? escapeHtml(editing.merge || '') : ''}" placeholder="Opcional até concluir">
      </div>
      <div class="field">
        <label class="field-label">O que foi feito (interno — o cliente não vê)</label>
        <textarea class="input" id="tkResumo" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.resumoTecnico || '') : ''}</textarea>
      </div>
      <div class="field hidden" id="tkResumoClienteField">
        <label class="field-label">Ajustes realizados — texto para o cliente (vai no PDF da melhoria; obrigatório para concluir)</label>
        <textarea class="input" id="tkResumoCliente" style="min-height:80px; font-family:inherit; font-size:14px;" placeholder="Explique em linguagem simples o que mudou, para o cliente ter ciência.">${editing ? escapeHtml(editing.resumoCliente || '') : ''}</textarea>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin:6px 0 10px;">
        <div class="section-title" style="margin:0; font-size:15px;">Documentação técnica (interna — fica na aba Documentação)</div>
        ${editing ? `<button type="button" class="btn btn-ghost btn-sm" id="btnCompletarDoc" title="Preenche só os campos de documentação que estão vazios, com base no assunto, descrição e no que foi feito">✨ Completar documentação</button>` : ''}
      </div>
      ${editing ? `<div class="view-desc" id="tkCompletarMsg" style="margin:-4px 0 10px;"></div>` : ''}
      <div class="field">
        <label class="field-label">Causa / contexto do problema</label>
        <textarea class="input" id="tkDocCausa" style="min-height:56px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.docCausa || '') : ''}</textarea>
      </div>
      <div class="field">
        <label class="field-label">Arquivos / módulos afetados</label>
        <textarea class="input" id="tkDocArquivos" style="min-height:48px; font-family:inherit; font-size:14px;" placeholder="Ex.: app.js (gerarCobrancaPDF), style.css">${editing ? escapeHtml(editing.docArquivos || '') : ''}</textarea>
      </div>
      <div class="field">
        <label class="field-label">Cuidados para o futuro</label>
        <textarea class="input" id="tkDocObs" style="min-height:48px; font-family:inherit; font-size:14px;" placeholder="O que olhar se isso voltar a acontecer">${editing ? escapeHtml(editing.docObservacoes || '') : ''}</textarea>
      </div>
      ${editing ? '' : `<p class="view-desc" style="margin:0 0 12px;">Ao salvar, abre a mensagem pronta para avisar o cliente, com prazo de até ${TICKET_PRAZO_DIAS_UTEIS} dias úteis.</p>`}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelTicket">Cancelar</button>
        <button type="submit" class="btn btn-primary">${opts.concluir ? 'Concluir ticket' : editing ? 'Salvar' : 'Abrir ticket'}</button>
      </div>
    </form>
  `);
  qs('#btnCancelTicket').onclick = closeModal;
  const syncTipo = () => qs('#tkResumoClienteField').classList.toggle('hidden', qs('#tkTipo').value !== 'melhoria');
  qs('#tkTipo').addEventListener('change', syncTipo);
  syncTipo();
  if (!editing) {
    qs('#btnPreencherResumo').onclick = () => {
      const txt = qs('#tkResumoRapido').value;
      const msg = qs('#tkResumoRapidoMsg');
      if (!txt.trim()) { msg.textContent = 'Escreva um resumo primeiro.'; return; }
      const r = ticketInterpretarResumo(txt);
      ticketAplicarResumoNoForm(r);
      const cli = r.clienteId ? getClients().find(c => c.id === r.clienteId) : null;
      const partes = [];
      if (cli) partes.push('cliente: ' + cli.nome);
      partes.push('tipo: ' + TICKET_TIPOS_TEXTO[r.tipo] + (r.motivoTipo ? ` (${r.motivoTipo})` : ''));
      partes.push('prioridade: ' + TICKET_PRIORIDADES[r.prioridade] + (r.motivoPrioridade ? ` (${r.motivoPrioridade})` : ''));
      if (r.onde && r.onde.length) partes.push('onde: ' + tkListaTexto(r.onde));
      msg.textContent = 'Preenchido → ' + partes.join(' · ') + '. Título, descrição e documentação foram redigidos — confira antes de abrir.' + (r.avisos.length ? ' ⚠️ ' + r.avisos.join(' ') : '');
    };
    qs('#tkResumoRapido').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); qs('#btnPreencherResumo').click(); } });
  } else {
    qs('#btnCompletarDoc').onclick = () => {
      const { preenchidos, avisos } = ticketCompletarDocumentacaoNoForm();
      qs('#tkCompletarMsg').textContent = (preenchidos.length ? 'Preenchido: ' + preenchidos.join(', ') + '.' : 'Nenhum campo vazio para completar.') + (avisos.length ? ' ⚠️ Falta: ' + avisos.join('; ') + '.' : ' ✓ Documentação completa.');
    };
  }
  qs('#ticketForm').onsubmit = (e) => {
    e.preventDefault();
    const agora = new Date();
    const dados = {
      clienteId: qs('#tkCliente').value,
      tipo: qs('#tkTipo').value,
      prioridade: qs('#tkPrioridade').value,
      titulo: qs('#tkTitulo').value.trim(),
      descricao: qs('#tkDescricao').value.trim(),
      responsavelTecnico: qs('#tkTecnico').value.trim(),
      responsavelDev: qs('#tkDev').value.trim(),
      merge: qs('#tkMerge').value.trim(),
      resumoTecnico: qs('#tkResumo').value.trim(),
      resumoCliente: qs('#tkResumoCliente').value.trim(),
      docCausa: qs('#tkDocCausa').value.trim(),
      docArquivos: qs('#tkDocArquivos').value.trim(),
      docObservacoes: qs('#tkDocObs').value.trim(),
      prazoEm: qs('#tkPrazo').value ? new Date(qs('#tkPrazo').value + 'T23:59:00').toISOString() : (editing ? editing.prazoEm : addDiasUteis(agora, TICKET_PRAZO_DIAS_UTEIS).toISOString()),
      tempoManualMs: editing ? ((((parseInt(qs('#tkTempoH').value, 10) || 0) * 60) + (parseInt(qs('#tkTempoM').value, 10) || 0)) * 60000 || null) : null
    };
    if (!dados.titulo) return;
    const statusFinal = editing ? qs('#tkStatus').value : 'aberto';
    if (dados.tipo === 'melhoria' && statusFinal === 'concluido' && !dados.resumoCliente) {
      alert('Para concluir uma melhoria, preencha o texto "Ajustes realizados" — ele vai no PDF que o cliente recebe.');
      return;
    }
    const lista = getTickets().slice();
    let ticket, evento = null;
    if (!editing) {
      ticket = { id: uid(), numero, abertoEm: agora.toISOString(), prazoEm: addDiasUteis(agora, TICKET_PRAZO_DIAS_UTEIS).toISOString(), status: 'aberto', avisos: [], ...dados };
      lista.push(ticket);
      evento = 'aberto';
    } else {
      const novoStatus = qs('#tkStatus').value;
      ticket = { ...editing, ...dados };
      if (novoStatus !== editing.status) {
        ticket.status = novoStatus;
        if (novoStatus === 'em_andamento' && !ticket.iniciadoEm) ticket.iniciadoEm = agora.toISOString();
        if (novoStatus === 'concluido') ticket.concluidoEm = ticket.concluidoEm || agora.toISOString();
        else ticket.concluidoEm = null; // reabrir limpa a conclusão
        if (novoStatus !== 'aberto') evento = novoStatus;
      }
      lista[lista.findIndex(t => t.id === editing.id)] = ticket;
    }
    saveTickets(lista);
    closeModal();
    if (evento === 'concluido') { _ticketAba = 'tickets'; _ticketFiltro = 'concluido'; } // não some da tela depois de concluir
    renderTickets();
    if (evento) ticketNotificar(ticket.id, evento);
  };
}

// ---------- NEGOCIAÇÕES (parcerias com colaboradora(s)) ----------
// Aqui você registra, por projeto/cliente, o valor de contratação (pago
// uma vez), a mensalidade (recorrente) e o percentual que a pessoa que te
// ajuda recebe. O valor a receber dela é calculado automaticamente sobre
// cada um dos dois — contratação é comissão única, mensalidade é todo mês.
function comissaoContratacao(n) { return (Number(n.valorContratacao) || 0) * (Number(n.percentual) || 0) / 100; }
function comissaoMensal(n) { return (Number(n.valorMensalidade) || 0) * (Number(n.percentual) || 0) / 100; }
function mesAtualISO() { return todayISO().slice(0, 7); }
function mesAnoLabel(isoMonth) {
  const [y, m] = isoMonth.split('-');
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(Number(y), Number(m) - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}
// a mensalidade "renova" sozinha todo dia 01: comparamos o mês salvo em
// mensalidadePagaMes com o mês atual — se não bater, volta a pendente.
function mensalidadeEstaPagaEsteMes(n) { return n.mensalidadePagaMes === mesAtualISO(); }

function renderNegociacoes() {
  const negociacoes = getNegociacoes();
  const clients = getClients();

  const totalMensal = negociacoes.reduce((sum, n) => sum + comissaoMensal(n), 0);
  const totalContratacaoAberta = negociacoes.filter(n => !n.contratacaoPaga).reduce((sum, n) => sum + comissaoContratacao(n), 0);
  const totalMensalidadePendente = negociacoes.filter(n => Number(n.valorMensalidade) > 0 && !mensalidadeEstaPagaEsteMes(n)).reduce((sum, n) => sum + comissaoMensal(n), 0);
  const colaboradorasAtivas = new Set(negociacoes.map(n => n.colaboradora.trim().toLowerCase())).size;

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Negociações</div>
        <div class="view-desc">Projetos em parceria — cliente, contratação, mensalidade e quanto cada colaboradora recebe</div>
      </div>
      <button class="btn btn-primary" id="btnNovaNegociacao">+ Nova negociação</button>
    </div>

    ${negociacoes.length > 0 ? `
      <div class="cards-grid">
        <div class="stat-card">
          <div class="stat-label">Comissão recorrente / mês</div>
          <div class="stat-value">${formatCurrency(totalMensal)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Mensalidades pendentes (${mesAnoLabel(mesAtualISO())})</div>
          <div class="stat-value brick">${formatCurrency(totalMensalidadePendente)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Comissão de contratação em aberto</div>
          <div class="stat-value brick">${formatCurrency(totalContratacaoAberta)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Colaboradoras com projetos</div>
          <div class="stat-value">${colaboradorasAtivas}</div>
        </div>
      </div>
    ` : ''}

    ${negociacoes.length === 0 ? emptyState('Nenhuma negociação registrada', 'Registre um projeto em parceria: escolha o cliente, o valor de contratação, a mensalidade e o percentual que a colaboradora recebe.') : (() => {
      const grupos = new Map();
      negociacoes.forEach(n => {
        const nome = (n.colaboradora || 'Sem nome').trim();
        const chave = nome.toLowerCase();
        if (!grupos.has(chave)) grupos.set(chave, { nome, itens: [] });
        grupos.get(chave).itens.push(n);
      });
      const mesLabel = mesAnoLabel(mesAtualISO());
      return Array.from(grupos.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(g => {
        const recMes = g.itens.reduce((s, n) => s + comissaoMensal(n), 0);
        const pendente =
          g.itens.filter(n => !n.contratacaoPaga).reduce((s, n) => s + comissaoContratacao(n), 0) +
          g.itens.filter(n => Number(n.valorMensalidade) > 0 && !mensalidadeEstaPagaEsteMes(n)).reduce((s, n) => s + comissaoMensal(n), 0);
        return `
        <div class="neg-group">
          <div class="neg-group-head">
            <div>
              <div class="neg-group-name">${escapeHtml(g.nome)}</div>
              <div class="ledger-sub">${g.itens.length} projeto${g.itens.length > 1 ? 's' : ''}</div>
            </div>
            <div class="neg-group-totais">
              <span class="stamp-badge stamp-pausado">${formatCurrency(recMes)}/mês recorrente</span>
              <span class="stamp-badge ${pendente > 0 ? 'stamp-pendente' : 'stamp-pago'}">${pendente > 0 ? formatCurrency(pendente) + ' a pagar agora' : 'tudo em dia'}</span>
            </div>
          </div>
          <div class="ledger">
            ${g.itens.map(n => {
              const cliente = clientById(n.clienteId);
              const temContr = Number(n.valorContratacao) > 0;
              const temMens = Number(n.valorMensalidade) > 0;
              const mensalidadePaga = mensalidadeEstaPagaEsteMes(n);
              return `
              <div class="ledger-row neg-row">
                <div class="neg-client">
                  <div class="ledger-title">${escapeHtml(cliente ? cliente.nome : (n.projeto || 'Cliente removido'))}${!n.clienteId && n.projeto ? ' <span class="avulso-tag">outro projeto</span>' : ''}</div>
                  <div class="ledger-sub">${Number(n.percentual) || 0}% de comissão</div>
                  ${n.observacoes ? `<div class="ledger-sub" style="margin-top:4px;">${escapeHtml(n.observacoes)}</div>` : ''}
                </div>
                <div class="neg-col">
                  <div class="neg-col-label">Contratação (uma vez)</div>
                  ${temContr ? `
                    <div class="neg-col-valor">${formatCurrency(comissaoContratacao(n))} <span class="neg-col-base">de ${formatCurrency(n.valorContratacao)}</span></div>
                    <div class="neg-col-acao">
                      <span class="stamp-badge ${n.contratacaoPaga ? 'stamp-pago' : 'stamp-pendente'}">${n.contratacaoPaga ? 'paga' : 'pendente'}</span>
                      <button class="btn btn-ghost btn-sm" data-toggle-paga-negociacao="${n.id}">${n.contratacaoPaga ? 'Desfazer' : 'Marcar paga'}</button>
                    </div>` : '<div class="neg-col-vazio">—</div>'}
                </div>
                <div class="neg-col">
                  <div class="neg-col-label">Mensalidade (${mesLabel})</div>
                  ${temMens ? `
                    <div class="neg-col-valor">${formatCurrency(comissaoMensal(n))}/mês <span class="neg-col-base">de ${formatCurrency(n.valorMensalidade)}</span></div>
                    <div class="neg-col-acao">
                      <span class="stamp-badge ${mensalidadePaga ? 'stamp-pago' : 'stamp-pendente'}">${mensalidadePaga ? 'paga' : 'pendente'}</span>
                      <button class="btn btn-ghost btn-sm" data-toggle-mensalidade-negociacao="${n.id}">${mensalidadePaga ? 'Desfazer' : 'Marcar paga'}</button>
                    </div>` : '<div class="neg-col-vazio">—</div>'}
                </div>
                <div class="ledger-actions">
                  <button class="btn btn-ghost btn-sm" data-edit-negociacao="${n.id}">Editar</button>
                  <button class="btn btn-danger btn-sm" data-del-negociacao="${n.id}">Excluir</button>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>`;
      }).join('');
    })()}
  `;

  qs('#btnNovaNegociacao').onclick = () => openNegociacaoModal();
  qsa('[data-edit-negociacao]').forEach(b => b.onclick = () => openNegociacaoModal(b.dataset.editNegociacao));
  qsa('[data-toggle-paga-negociacao]').forEach(b => b.onclick = () => {
    const list = getNegociacoes();
    const idx = list.findIndex(n => n.id === b.dataset.togglePagaNegociacao);
    if (idx === -1) return;
    list[idx] = { ...list[idx], contratacaoPaga: !list[idx].contratacaoPaga };
    saveNegociacoes(list);
    renderNegociacoes();
  });
  qsa('[data-toggle-mensalidade-negociacao]').forEach(b => b.onclick = () => {
    const list = getNegociacoes();
    const idx = list.findIndex(n => n.id === b.dataset.toggleMensalidadeNegociacao);
    if (idx === -1) return;
    const jaPaga = mensalidadeEstaPagaEsteMes(list[idx]);
    list[idx] = { ...list[idx], mensalidadePagaMes: jaPaga ? null : mesAtualISO() };
    saveNegociacoes(list);
    renderNegociacoes();
  });
  qsa('[data-del-negociacao]').forEach(b => b.onclick = () => {
    if (confirm('Excluir esta negociação? Isso não mexe em nada já cadastrado no cliente, só remove o registro da parceria.')) {
      saveNegociacoes(getNegociacoes().filter(n => n.id !== b.dataset.delNegociacao));
      renderNegociacoes();
    }
  });
}

function openNegociacaoModal(id) {
  const editing = id ? getNegociacoes().find(n => n.id === id) : null;
  const clients = getClients();
  const colaboradorasConhecidas = Array.from(new Set(getNegociacoes().map(n => n.colaboradora).filter(Boolean)));

  openModal(`
    <div class="modal-title">${editing ? 'Editar negociação' : 'Nova negociação'}</div>
    <form id="negociacaoForm">
      <div class="field">
        <label class="field-label">Cliente</label>
        <select class="input" id="ngCliente">
          ${clients.map(c => `<option value="${c.id}" ${editing && editing.clienteId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
          <option value="" ${editing && !editing.clienteId ? 'selected' : ''}>— Outro projeto (sem cliente cadastrado) —</option>
        </select>
      </div>
      <div class="field" id="ngProjetoField" style="display:none;">
        <label class="field-label">Nome do projeto</label>
        <input class="input" id="ngProjeto" placeholder="Ex.: Site da loja X" value="${editing ? escapeHtml(editing.projeto || '') : ''}">
      </div>
      <div class="field">
        <label class="field-label">Colaboradora</label>
        <input class="input" id="ngColaboradora" list="ngColaboradorasList" required placeholder="Nome de quem vai receber a comissão" value="${editing ? escapeHtml(editing.colaboradora) : ''}">
        <datalist id="ngColaboradorasList">
          ${colaboradorasConhecidas.map(nome => `<option value="${escapeHtml(nome)}">`).join('')}
        </datalist>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor de contratação (R$)</label>
          <input class="input" type="number" min="0" step="0.01" id="ngContratacao" value="${editing ? editing.valorContratacao : ''}" placeholder="Pago uma vez só">
        </div>
        <div class="field">
          <label class="field-label">Mensalidade (R$)</label>
          <input class="input" type="number" min="0" step="0.01" id="ngMensalidade" value="${editing ? editing.valorMensalidade : ''}" placeholder="Cobrado todo mês">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Percentual da colaboradora (%)</label>
        <input class="input" type="number" min="0" max="100" step="0.1" id="ngPercentual" required value="${editing ? editing.percentual : ''}">
      </div>
      <div class="field" id="ngPreview" style="font-size:13px; color:var(--ink-soft);"></div>
      <div class="field">
        <label class="field-label">Observações (opcional)</label>
        <textarea class="input" id="ngObservacoes" style="min-height:60px; font-family:inherit; font-size:14px;">${editing ? escapeHtml(editing.observacoes || '') : ''}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelNegociacao">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>
  `);

  const atualizarPreview = () => {
    const contratacao = Number(qs('#ngContratacao').value) || 0;
    const mensalidade = Number(qs('#ngMensalidade').value) || 0;
    const percentual = Number(qs('#ngPercentual').value) || 0;
    qs('#ngPreview').textContent =
      `Ela recebe ${formatCurrency(contratacao * percentual / 100)} na contratação (uma vez) e ${formatCurrency(mensalidade * percentual / 100)}/mês enquanto a mensalidade continuar.`;
  };
  ['ngContratacao', 'ngMensalidade', 'ngPercentual'].forEach(idInput => qs('#' + idInput).addEventListener('input', atualizarPreview));
  atualizarPreview();
  const syncProjeto = () => { qs('#ngProjetoField').style.display = qs('#ngCliente').value === '' ? '' : 'none'; };
  qs('#ngCliente').addEventListener('change', syncProjeto);
  syncProjeto();

  qs('#btnCancelNegociacao').onclick = closeModal;
  qs('#negociacaoForm').onsubmit = (e) => {
    e.preventDefault();
    const data = {
      clienteId: qs('#ngCliente').value,
      projeto: qs('#ngCliente').value === '' ? qs('#ngProjeto').value.trim() : '',
      colaboradora: qs('#ngColaboradora').value.trim(),
      valorContratacao: Number(qs('#ngContratacao').value) || 0,
      valorMensalidade: Number(qs('#ngMensalidade').value) || 0,
      percentual: Number(qs('#ngPercentual').value) || 0,
      observacoes: qs('#ngObservacoes').value.trim()
    };
    if (!data.colaboradora) return;
    if (!data.clienteId && !data.projeto) { alert('Informe o nome do projeto.'); return; }
    const negociacoes = getNegociacoes();
    if (editing) {
      const idx = negociacoes.findIndex(n => n.id === editing.id);
      negociacoes[idx] = { ...editing, ...data };
    } else {
      negociacoes.push({ id: uid(), contratacaoPaga: false, mensalidadePagaMes: null, ...data });
    }
    saveNegociacoes(negociacoes);
    closeModal();
    renderNegociacoes();
  };
}

// ---------- ORVYN STUDIO (ambiente de agência isolado dos dados pessoais) ----------
function orvynTotals() {
  const o = getOrvyn();
  const recebido = o.payments.filter(x => x.status === 'recebido').reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const pendenteCliente = o.payments.filter(x => x.status !== 'recebido').reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const repassado = o.transfers.reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const despesas = o.expenses.reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const percentual = Number(o.settings?.partnerPercent) || 50;
  const parteSocio = recebido * percentual / 100;
  return { recebido, pendenteCliente, repassado, despesas, percentual, parteSocio, faltaRepassar: Math.max(0, parteSocio - repassado) };
}

let _orvynSubpage = 'home';

function abrirClientesOrvyn() {
  _clientesFiltro = { ..._clientesFiltro, busca: '', status: 'todos', ordem: 'nome', origem: 'orvyn' };
  navigate('clientes');
}

function renderOrvyn() {
  if (_orvynSubpage === 'finance') return renderOrvynFinance();

  const nome = getNomeSaudacao();
  qs('#main').innerHTML = `
    <section class="orvyn-view orvyn-home">
      <header class="orvyn-home-hero">
        <img src="images/orvyn-logo.png" alt="ORVYN Studio">
        <div class="orvyn-home-copy">
          <span class="orvyn-eyebrow">ORVYN STUDIO</span>
          <h1>${getGreeting()}${nome ? `, ${escapeHtml(nome)}` : ''}.</h1>
          <p>Bem-vindo ao seu espaço de gestão. Escolha uma área para continuar.</p>
        </div>
      </header>
      <div class="orvyn-home-grid">
        <button class="orvyn-home-card" id="orvynAbrirFinanceiro">
          <span class="orvyn-home-icon">↗</span><span class="orvyn-home-kicker">CONTROLE</span>
          <strong>Financeiro do Studio</strong><span>Recebimentos, despesas e repasses</span>
          <i>Entrar na área <b>→</b></i>
        </button>
        <button class="orvyn-home-card" id="orvynAbrirClientes">
          <span class="orvyn-home-icon">◎</span><span class="orvyn-home-kicker">RELACIONAMENTO</span>
          <strong>Clientes da agência</strong><span>Consulte e gerencie a carteira ORVYN</span>
          <i>Entrar na área <b>→</b></i>
        </button>
        <button class="orvyn-home-card" id="orvynAbrirContratos">
          <span class="orvyn-home-icon">▤</span><span class="orvyn-home-kicker">DOCUMENTOS</span>
          <strong>Contratos</strong><span>Gere e acompanhe os contratos</span>
          <i>Entrar na área <b>→</b></i>
        </button>
      </div>
      <footer class="orvyn-footer"><span>ORVYN STUDIO</span><span>O mundo digital, já viu o suficiente!</span></footer>
    </section>`;

  qs('#orvynAbrirFinanceiro').onclick = () => { _orvynSubpage = 'finance'; renderOrvyn(); };
  qs('#orvynAbrirClientes').onclick = abrirClientesOrvyn;
  qs('#orvynAbrirContratos').onclick = () => navigate('contratos', { origem: 'orvyn' });
}

function renderOrvynFinance() {
  const o = getOrvyn();
  const t = orvynTotals();
  const main = qs('#main');
  main.innerHTML = `
    <section class="orvyn-view">
      <button class="orvyn-btn orvyn-btn-light" id="orvynVoltarInicio" style="margin:0 0 12px;">← Início ORVYN</button>
      ${financeWalletSwitch('orvyn')}
      <header class="orvyn-hero">
        <div class="orvyn-brand-lockup"><img class="orvyn-logo" src="images/orvyn-logo.png" alt="ORVYN — O mundo digital, já viu o suficiente!"></div>
        <div class="orvyn-hero-copy"><span class="orvyn-eyebrow">FINANCEIRO · AGÊNCIA</span><h1>Studio</h1><p>Recebimentos, despesas e repasses da operação ORVYN.</p></div>
        <div class="orvyn-share-pill"><strong>${t.percentual}%</strong><span>parte do sócio<br>sobre o recebido</span></div>
      </header>

      <div class="orvyn-section-head"><div><span class="orvyn-kicker">VISÃO GERAL</span><h2>Resumo financeiro</h2></div><div class="orvyn-quick-actions"><button class="orvyn-btn orvyn-btn-primary" id="orvynNovoRecebimento">+ Lançar recebimento</button></div></div>

      <div class="orvyn-stats">
        <article class="orvyn-stat"><span>Recebido dos clientes</span><strong>${formatCurrency(t.recebido)}</strong><small>${o.payments.filter(x => x.status === 'recebido').length} lançamentos confirmados</small></article>
        <article class="orvyn-stat"><span>Parte do sócio · ${t.percentual}%</span><strong>${formatCurrency(t.parteSocio)}</strong><small>Calculada apenas sobre valores recebidos</small></article>
        <article class="orvyn-stat"><span>Repasses registrados</span><strong>${formatCurrency(t.repassado)}</strong><small>Histórico de valores já repassados</small></article>
        <article class="orvyn-stat orvyn-stat-highlight"><span>Pendente de repasse</span><strong>${formatCurrency(t.faltaRepassar)}</strong><small>Saldo da participação do sócio</small></article>
      </div>

      <div class="orvyn-overview-grid">
        <section class="orvyn-panel orvyn-route-panel"><div class="orvyn-panel-head"><div><span class="orvyn-kicker">CARTEIRA ÚNICA</span><h2>Clientes e contratos</h2></div><span class="orvyn-share-icon">${getOrvynClients().length}</span></div>
          <p class="orvyn-share-note">Cadastre e acompanhe todos os clientes, projetos e contratos na carteira Clientes. Marque a origem como ORVYN para vinculá-los ao financeiro da agência.</p><div class="orvyn-route-actions"><button class="orvyn-btn orvyn-btn-light" id="orvynGerenciarClientes">Abrir carteira de clientes</button><button class="orvyn-text-btn" id="orvynGerenciarContratos">Ir para contratos ↗</button></div>
        </section>
        <section class="orvyn-panel orvyn-share-panel"><div class="orvyn-panel-head"><div><span class="orvyn-kicker">PARTICIPAÇÃO</span><h2>Repasse ao sócio</h2></div><span class="orvyn-share-icon">↗</span></div>
          <p class="orvyn-share-note">Cada recebimento confirmado gera automaticamente <strong>${t.percentual}%</strong> de participação.</p><div class="orvyn-share-equation"><div><span>Parte acumulada</span><strong>${formatCurrency(t.parteSocio)}</strong></div><b>−</b><div><span>Já repassado</span><strong>${formatCurrency(t.repassado)}</strong></div></div><div class="orvyn-due-line"><span>Em aberto</span><strong>${formatCurrency(t.faltaRepassar)}</strong></div><button class="orvyn-btn orvyn-btn-dark" id="orvynRegistrarRepasse" ${t.faltaRepassar <= 0 ? 'disabled' : ''}>Registrar repasse</button>
          ${o.transfers.length ? `<div class="orvyn-recent-transfer"><span>Último repasse</span><strong>${formatDateBR(o.transfers.slice().sort((a,b) => String(b.data).localeCompare(String(a.data)))[0].data)} · ${formatCurrency(o.transfers.slice().sort((a,b) => String(b.data).localeCompare(String(a.data)))[0].valor)}</strong></div>` : ''}
        </section>
      </div>

      <div class="orvyn-section-head orvyn-ledger-head"><div><span class="orvyn-kicker">MOVIMENTAÇÕES</span><h2>Financeiro da agência</h2></div><div class="orvyn-quick-actions"><button class="orvyn-btn orvyn-btn-outline" id="orvynNovaDespesa">+ Registrar saída</button></div></div>
      <section class="orvyn-panel orvyn-ledger-panel"><div class="orvyn-ledger-summary"><span>Em recebimentos pendentes <strong>${formatCurrency(t.pendenteCliente)}</strong></span><span>Saídas registradas <strong>${formatCurrency(t.despesas)}</strong></span></div>
        ${o.payments.length || o.expenses.length ? `<div class="orvyn-ledger">${[
          ...o.payments.map(x => ({...x, kind:'payment'})), ...o.expenses.map(x => ({...x, kind:'expense'}))
        ].sort((a,b) => String(b.data || '').localeCompare(String(a.data || ''))).map(x => { const cliente = getClients().find(c => c.id === x.clientId); const despesa = x.kind === 'expense'; return `<div class="orvyn-ledger-row"><span class="orvyn-ledger-symbol ${despesa ? 'is-out' : x.status === 'recebido' ? 'is-in' : 'is-pending'}">${despesa ? '−' : x.status === 'recebido' ? '+' : '·'}</span><div class="orvyn-ledger-desc"><strong>${escapeHtml(x.descricao || (despesa ? 'Saída da agência' : 'Recebimento'))}</strong><span>${escapeHtml(cliente?.nome || (despesa ? 'Despesa ORVYN' : 'Cliente não informado'))} · ${formatDateBR(x.data)}</span></div><span class="orvyn-ledger-status ${despesa ? 'is-out' : x.status === 'recebido' ? 'is-paid' : 'is-pending'}">${despesa ? 'Saída' : x.status === 'recebido' ? 'Recebido' : 'Pendente'}</span><strong class="orvyn-ledger-amount ${despesa ? 'is-out' : ''}">${despesa ? '− ' : ''}${formatCurrency(x.valor)}</strong>${!despesa && x.status !== 'recebido' ? `<button class="orvyn-small-action" data-orvyn-mark-payment="${escapeHtml(x.id)}">Confirmar</button>` : ''}<button class="orvyn-small-action is-delete" data-orvyn-delete-entry="${escapeHtml(x.id)}" data-orvyn-kind="${x.kind}">Remover</button></div>`; }).join('')}</div>` : `<div class="orvyn-empty orvyn-empty-compact"><strong>Nenhuma movimentação por enquanto.</strong><p>Lance recebimentos de clientes para acompanhar automaticamente a participação do sócio.</p></div>`}
      </section>
      ${o.transfers.length ? `<section class="orvyn-panel orvyn-transfers-panel"><div class="orvyn-panel-head"><div><span class="orvyn-kicker">HISTÓRICO</span><h2>Repasses registrados</h2></div></div><div class="orvyn-ledger">${o.transfers.slice().sort((a,b) => String(b.data).localeCompare(String(a.data))).map(x => `<div class="orvyn-ledger-row"><span class="orvyn-ledger-symbol is-transfer">↗</span><div class="orvyn-ledger-desc"><strong>Repasse ao sócio</strong><span>${escapeHtml(x.nota || 'Participação ORVYN')} · ${formatDateBR(x.data)}</span></div><span class="orvyn-ledger-status is-paid">Registrado</span><strong class="orvyn-ledger-amount">${formatCurrency(x.valor)}</strong></div>`).join('')}</div></section>` : ''}
      <footer class="orvyn-footer"><span>ORVYN STUDIO</span><span>O mundo digital, já viu o suficiente!</span></footer>
    </section>`;

  wireFinanceWalletSwitch();
  qs('#orvynVoltarInicio').onclick = () => { _orvynSubpage = 'home'; renderOrvyn(); };
  qs('#orvynGerenciarClientes').onclick = abrirClientesOrvyn;
  qs('#orvynGerenciarContratos').onclick = () => navigate('contratos', { origem: 'orvyn' });
  qs('#orvynNovoRecebimento').onclick = () => openOrvynPaymentModal();
  qs('#orvynRegistrarRepasse').onclick = () => { if (t.faltaRepassar > 0) openOrvynTransferModal(t.faltaRepassar); };
  qs('#orvynNovaDespesa').onclick = () => openOrvynExpenseModal();
  qsa('[data-orvyn-mark-payment]').forEach(b => b.onclick = () => {
    saveOrvyn({ payments: o.payments.map(x => x.id === b.dataset.orvynMarkPayment ? { ...x, status: 'recebido', data: todayISO() } : x) }); renderOrvyn();
  });
  qsa('[data-orvyn-delete-entry]').forEach(b => b.onclick = () => {
    if (!confirm('Remover este lançamento do financeiro da ORVYN?')) return;
    const key = b.dataset.orvynKind === 'expense' ? 'expenses' : 'payments';
    saveOrvyn({ [key]: o[key].filter(x => x.id !== b.dataset.orvynDeleteEntry) }); renderOrvyn();
  });
}

function openOrvynPaymentModal() {
  const clients = getOrvynClients();
  openModal(`<div class="modal-title">Lançar recebimento</div><form id="orvynPaymentForm"><div class="field"><label class="field-label">Cliente</label><select class="input" id="ovPaymentClient"><option value="">Recebimento avulso</option>${clients.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nome)}</option>`).join('')}</select></div><div class="field"><label class="field-label">Descrição</label><input class="input" id="ovPaymentDesc" required placeholder="Ex.: Mensalidade de novembro"></div><div class="field-row"><div class="field"><label class="field-label">Valor (R$)</label><input class="input" type="number" min="0.01" step="0.01" id="ovPaymentValue" required></div><div class="field"><label class="field-label">Data</label><input class="input" type="date" id="ovPaymentDate" value="${todayISO()}" required></div></div><div class="field"><label class="field-label">Situação</label><select class="input" id="ovPaymentStatus"><option value="recebido">Já recebido</option><option value="pendente">A receber</option></select></div><p class="orvyn-form-note">O repasse de 50% só é calculado quando a situação estiver como recebido.</p><div class="modal-actions"><button type="button" class="btn btn-ghost" id="ovPaymentCancel">Cancelar</button><button class="btn btn-primary" type="submit">Salvar recebimento</button></div></form>`);
  qs('#ovPaymentCancel').onclick = closeModal;
  qs('#orvynPaymentForm').onsubmit = e => { e.preventDefault(); const o = getOrvyn(); const item = { id: uid(), clientId: qs('#ovPaymentClient').value, descricao: qs('#ovPaymentDesc').value.trim(), valor: Number(qs('#ovPaymentValue').value) || 0, data: qs('#ovPaymentDate').value, status: qs('#ovPaymentStatus').value }; saveOrvyn({ payments: [...o.payments, item] }); closeModal(); renderOrvyn(); };
}

function openOrvynTransferModal(pendente) {
  openModal(`<div class="modal-title">Registrar repasse ao sócio</div><p class="view-desc">O saldo estimado em aberto é <strong>${formatCurrency(pendente)}</strong>. Este registro documenta um repasse já realizado.</p><form id="orvynTransferForm"><div class="field-row"><div class="field"><label class="field-label">Valor repassado (R$)</label><input class="input" type="number" min="0.01" step="0.01" max="${pendente.toFixed(2)}" id="ovTransferValue" value="${pendente.toFixed(2)}" required></div><div class="field"><label class="field-label">Data do repasse</label><input class="input" type="date" id="ovTransferDate" value="${todayISO()}" required></div></div><div class="field"><label class="field-label">Observação (opcional)</label><input class="input" id="ovTransferNote" placeholder="Ex.: repasse referente à primeira quinzena"></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="ovTransferCancel">Cancelar</button><button class="btn btn-primary" type="submit">Salvar registro</button></div></form>`);
  qs('#ovTransferCancel').onclick = closeModal;
  qs('#orvynTransferForm').onsubmit = e => { e.preventDefault(); const valor = Number(qs('#ovTransferValue').value) || 0; if (valor <= 0 || valor > pendente + 0.001) { alert(`Informe um valor entre R$ 0,01 e ${formatCurrency(pendente)}.`); return; } const o = getOrvyn(); saveOrvyn({ transfers: [...o.transfers, { id: uid(), valor, data: qs('#ovTransferDate').value, nota: qs('#ovTransferNote').value.trim() }] }); closeModal(); renderOrvyn(); };
}

function openOrvynExpenseModal() {
  openModal(`<div class="modal-title">Registrar saída da agência</div><form id="orvynExpenseForm"><div class="field"><label class="field-label">Descrição</label><input class="input" id="ovExpenseDesc" required placeholder="Ex.: Ferramenta de criação"></div><div class="field-row"><div class="field"><label class="field-label">Valor (R$)</label><input class="input" type="number" min="0.01" step="0.01" id="ovExpenseValue" required></div><div class="field"><label class="field-label">Data</label><input class="input" type="date" id="ovExpenseDate" value="${todayISO()}" required></div></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="ovExpenseCancel">Cancelar</button><button class="btn btn-primary" type="submit">Salvar saída</button></div></form>`);
  qs('#ovExpenseCancel').onclick = closeModal;
  qs('#orvynExpenseForm').onsubmit = e => { e.preventDefault(); const o = getOrvyn(); saveOrvyn({ expenses: [...o.expenses, { id: uid(), descricao: qs('#ovExpenseDesc').value.trim(), valor: Number(qs('#ovExpenseValue').value) || 0, data: qs('#ovExpenseDate').value }] }); closeModal(); renderOrvyn(); };
}

// ---------- RELATÓRIOS ----------
// ---------- REPOSITÓRIOS DOS CLIENTES + BLOQUEIO POR FALTA DE PAGAMENTO ----------
// Cada cliente pode ter um ou mais repositórios (link). Se o pagamento não foi
// identificado (venceu e já passou das 18h do dia, ou está atrasado), o cliente
// aparece em destaque: dá pra abrir o repositório direto dali, fazer o bloqueio
// e registrar aqui que ele foi bloqueado (e depois liberar, após o pagamento).
let _repoFiltro = { busca: '', filtro: 'todos' };

function normalizarUrlRepo(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try {
    const x = new URL(u);
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch (e) { return ''; }
}

// Cobrança em aberto cujo pagamento "não foi identificado": venceu antes de hoje,
// ou vence hoje e já passou das 18h.
function cobrancaNaoIdentificada(client) {
  const hoje = hojeLocalISO();
  const passou18 = new Date().getHours() >= 18;
  return getCharges()
    .filter(c => c.clientId === client.id && c.status !== 'pago' && !c.isenta && Number(c.valor) > 0 &&
      c.vencimento && (c.vencimento < hoje || (c.vencimento === hoje && passou18)))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] || null;
}

function dataHoraBR(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}h`;
}

function statusRepositorio(client) {
  const bloqueado = !!(client.bloqueio && client.bloqueio.ativo);
  const pend = cobrancaNaoIdentificada(client);
  if (bloqueado && !pend) return { chave: 'liberar', prioridade: 1, bloqueado, pend };
  if (bloqueado) return { chave: 'bloqueado', prioridade: 2, bloqueado, pend };
  if (pend) return { chave: 'atencao', prioridade: 0, bloqueado, pend };
  return { chave: 'ok', prioridade: 3, bloqueado, pend };
}

function renderRepositorios() {
  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">🔒 Bloqueios e repositórios</div>
        <div class="view-desc">Quem não teve o pagamento identificado aparece primeiro. Abra o repositório, bloqueie e registre aqui — o cliente não recebe aviso.</div>
      </div>
      <button class="btn btn-ghost" id="btnRepAddCli">+ Adicionar cliente à tela</button>
    </div>
    <div class="field-row" style="margin-bottom:14px;">
      <div class="field">
        <input class="input" id="repBusca" placeholder="Buscar cliente..." value="${escapeHtml(_repoFiltro.busca)}">
      </div>
      <div class="field">
        <select class="input" id="repFiltro">
          <option value="todos" ${_repoFiltro.filtro === 'todos' ? 'selected' : ''}>Todos os clientes</option>
          <option value="atencao" ${_repoFiltro.filtro === 'atencao' ? 'selected' : ''}>Pagamento não identificado</option>
          <option value="bloqueados" ${_repoFiltro.filtro === 'bloqueados' ? 'selected' : ''}>Bloqueados</option>
        </select>
      </div>
    </div>
    <div id="repLista"></div>
  `;

  function pintar() {
    const busca = _repoFiltro.busca.trim().toLowerCase();
    let lista = getClients()
      .filter(c => !c.repoOculto)
      .map(c => ({ c, st: statusRepositorio(c) }))
      .filter(x => !busca || String(x.c.nome || '').toLowerCase().includes(busca));
    if (_repoFiltro.filtro === 'atencao') lista = lista.filter(x => x.st.chave === 'atencao');
    if (_repoFiltro.filtro === 'bloqueados') lista = lista.filter(x => x.st.bloqueado);
    lista.sort((a, b) => a.st.prioridade - b.st.prioridade || String(a.c.nome).localeCompare(String(b.c.nome)));

    const atencao = getClients().filter(c => !c.repoOculto && statusRepositorio(c).chave === 'atencao').length;
    const aviso = atencao
      ? `<div class="view-desc" style="margin-bottom:12px; color:var(--brick); font-weight:600;">⚠️ ${atencao} cliente${atencao > 1 ? 's' : ''} com pagamento não identificado</div>`
      : '';

    qs('#repLista').innerHTML = aviso + (lista.length === 0
      ? emptyState('Nenhum cliente aqui', 'Nada encontrado com esse filtro.')
      : `<div class="ledger">${lista.map(({ c, st }) => {
        const repos = (c.repositorios || []).filter(r => r && r.url);
        let badge, info = '';
        if (st.chave === 'atencao') {
          badge = '<span class="stamp-badge stamp-atrasado">Pagamento não identificado</span>';
          info = `${escapeHtml(st.pend.descricao || 'Cobrança')} · venceu ${formatDateBR(st.pend.vencimento)} · ${formatCurrency(st.pend.valor)}`;
        } else if (st.chave === 'bloqueado') {
          badge = '<span class="stamp-badge stamp-atrasado">🔒 Bloqueado</span>';
          info = `bloqueado desde ${dataHoraBR(c.bloqueio.desde)} · liberar só depois do pagamento`;
        } else if (st.chave === 'liberar') {
          badge = '<span class="stamp-badge stamp-pendente">🔒 Bloqueado — pago, liberar</span>';
          info = `bloqueado desde ${dataHoraBR(c.bloqueio.desde)} · pagamento identificado, liberar em até 48h`;
        } else {
          badge = '<span class="stamp-badge stamp-pago">Em dia</span>';
          if (c.bloqueio && c.bloqueio.liberadoEm) info = `liberado em ${dataHoraBR(c.bloqueio.liberadoEm)}`;
        }
        const links = repos.length
          ? repos.map(r => `<a class="btn btn-ghost btn-sm" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(r.nome || 'Repositório')}</a>`).join('')
          : '';
        return `
          <div class="ledger-row" style="flex-wrap:wrap;">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">${info || (repos.length ? '' : 'Nenhum repositório cadastrado')}</div>
            </div>
            ${badge}
            <div class="ledger-actions" style="flex-wrap:wrap;">
              ${links}
              <button class="btn btn-ghost btn-sm" data-repos-edit="${c.id}">${repos.length ? 'Editar links' : '+ Repositório'}</button>
              ${st.bloqueado
                ? `<button class="btn btn-primary btn-sm" data-repo-liberar="${c.id}">Liberar</button>`
                : `<button class="btn btn-danger btn-sm" data-repo-bloquear="${c.id}">Marcar bloqueado</button>`}
              ${!st.bloqueado && c.bloqueio && c.bloqueio.liberadoEm ? `<button class="btn btn-ghost btn-sm" data-repo-avisar="${c.id}:liberacao">📩 Avisar liberação</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-repo-ocultar="${c.id}" title="Tira o cliente desta tela (não exclui o cliente)">Remover da tela</button>
            </div>
          </div>`;
      }).join('')}</div>`);

    qsa('[data-repos-edit]').forEach(b => b.onclick = () => openRepositoriosModal(b.dataset.reposEdit, pintar));
    qsa('[data-repo-avisar]').forEach(b => b.onclick = () => { const [id, tipo] = b.dataset.repoAvisar.split(':'); openAvisoSistemaWhatsappModal(id, tipo); });
    qsa('[data-repo-ocultar]').forEach(b => b.onclick = () => {
      const cli = clientById(b.dataset.repoOcultar);
      if (!confirm(`Tirar ${cli.nome} desta tela?\n\nO cliente NÃO é excluído, só deixa de aparecer em Repositórios. Você pode trazer de volta em "+ Adicionar cliente à tela".`)) return;
      saveClients(getClients().map(x => x.id === cli.id ? { ...x, repoOculto: true } : x));
      pintar();
    });
    qsa('[data-repo-bloquear]').forEach(b => b.onclick = () => {
      const cli = clientById(b.dataset.repoBloquear);
      if (!confirm(`Registrar o bloqueio de ${cli.nome}?\n\n(Faça o bloqueio no repositório e confirme aqui para ficar registrado. O cliente não recebe mensagem.)`)) return;
      registrarBloqueio(cli.id);
      pintar();
      atualizarBadgesMenu();
    });
    qsa('[data-repo-liberar]').forEach(b => b.onclick = () => {
      const cli = clientById(b.dataset.repoLiberar);
      const aindaPend = cobrancaNaoIdentificada(cli);
      if (aindaPend && !confirm(`${cli.nome} ainda tem cobrança em aberto sem pagamento identificado. Liberar mesmo assim?`)) return;
      saveClients(getClients().map(x => x.id === cli.id
        ? { ...x, bloqueio: { ...(x.bloqueio || {}), ativo: false, liberadoEm: new Date().toISOString() } } : x));
      pintar();
      atualizarBadgesMenu();
      openAvisoSistemaWhatsappModal(cli.id, 'liberacao');
    });
  }

  qs('#btnRepAddCli').onclick = () => openAdicionarClientesRepoModal(pintar);
  qs('#repBusca').oninput = (e) => { _repoFiltro.busca = e.target.value; pintar(); };
  qs('#repFiltro').onchange = (e) => { _repoFiltro.filtro = e.target.value; pintar(); };
  pintar();
}


// ---------- ALERTA DAS 18h: PAGAMENTO NÃO IDENTIFICADO ----------
// Não existe envio automático ao cliente. Quando passa das 18h (ou já venceu) e a
// mensalidade de quem usa sistema continua em aberto, o app pergunta aqui, na tela:
// "não identificamos o pagamento de fulano. Vamos bloquear?"
function registrarBloqueio(clientId) {
  saveClients(getClients().map(x => x.id === clientId
    ? { ...x, bloqueio: { ativo: true, desde: new Date().toISOString(), liberadoEm: null } } : x));
}

const BLOQ_ADIAR_KEY = 'ca_bloq_adiado';
function bloqAdiados() {
  try { const o = JSON.parse(localStorage.getItem(BLOQ_ADIAR_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; }
  catch (e) { return {}; }
}
function adiarBloqueio(clientId, minutos) {
  const o = bloqAdiados();
  o[clientId] = Date.now() + minutos * 60000;
  try { localStorage.setItem(BLOQ_ADIAR_KEY, JSON.stringify(o)); } catch (e) {}
}

// Mensalidade em aberto, vencida (ou vencendo hoje e já passou das 18h).
function mensalidadeNaoIdentificada(client) {
  const hoje = hojeLocalISO();
  const passou18 = new Date().getHours() >= 18;
  return getCharges()
    .filter(c => c.clientId === client.id && c.status !== 'pago' && !c.isenta && Number(c.valor) > 0 &&
      cobrancaEhMensalidade(c) && c.vencimento && (c.vencimento < hoje || (c.vencimento === hoje && passou18)))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] || null;
}

function clientesParaDecidirBloqueio() {
  return getClients()
    .filter(c => clienteUsaSistema(c) && !clienteSuspenso(c) && !(c.bloqueio && c.bloqueio.ativo))
    .map(c => ({ c, pend: mensalidadeNaoIdentificada(c) }))
    .filter(x => x.pend);
}

function verificarBloqueiosPendentes() {
  const app = qs('#app');
  if (!app || app.classList.contains('hidden')) return;
  const root = qs('#modalRoot');
  if (!root || root.innerHTML.trim()) return; // não atropela outro modal aberto
  const agora = Date.now(), adiados = bloqAdiados();
  const fila = clientesParaDecidirBloqueio().filter(x => !(adiados[x.c.id] > agora));
  atualizarBadgesMenu();
  if (!fila.length) return;

  const { c, pend } = fila[0];
  const meu = primeiroNome(getNomeSaudacao());
  const repos = (c.repositorios || []).filter(r => r && r.url);
  openModal(`
    <div class="modal-title">🔒 Pagamento não identificado${fila.length > 1 ? ` · 1 de ${fila.length}` : ''}</div>
    <p class="bloq-alerta-texto">Oi${meu ? ', <b>' + escapeHtml(meu) + '</b>' : ''}, não identificamos o pagamento de <b>${escapeHtml(c.nome)}</b>. Vamos bloquear?</p>
    <div class="view-desc" style="margin-bottom:12px;">${escapeHtml(pend.descricao || 'Mensalidade')} · venceu ${formatDateBR(pend.vencimento)} · ${formatCurrency(pend.valor)}</div>
    ${repos.length ? `<div class="bloq-alerta-links">${repos.map(r => `<a class="btn btn-ghost btn-sm" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(r.nome || 'Repositório')}</a>`).join('')}</div>` : ''}
    <div class="modal-actions" style="flex-wrap:wrap;">
      <button type="button" class="btn btn-ghost" id="bqMaisTarde">Mais tarde</button>
      <button type="button" class="btn btn-ghost" id="bqPago">Já pagou</button>
      <button type="button" class="btn btn-danger" id="bqSim">Sim, bloquear até ser pago</button>
    </div>
    <p class="view-desc" style="margin:12px 0 0;">Faça o bloqueio no repositório e confirme aqui para ficar registrado. O cliente não recebe mensagem.</p>
  `);
  const proximo = () => { closeModal(); setTimeout(verificarBloqueiosPendentes, 300); };
  qs('#bqSim').onclick = () => { registrarBloqueio(c.id); atualizarBadgesMenu(); if (currentView === 'repositorios') renderRepositorios(); proximo(); };
  qs('#bqMaisTarde').onclick = () => { adiarBloqueio(c.id, 180); proximo(); };
  qs('#bqPago').onclick = () => { closeModal(); openMarkPaidModal(pend.id); };
}

let _bloqTimer = null;
function iniciarMonitorBloqueios() {
  setTimeout(verificarBloqueiosPendentes, 4000); // dá tempo de os dados carregarem
  if (!_bloqTimer) {
    _bloqTimer = setInterval(verificarBloqueiosPendentes, 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) verificarBloqueiosPendentes(); });
  }
}

// Bolinhas de aviso no menu: Bloqueios (decidir/liberar) e Cobranças (avisos de hoje)
function atualizarBadgesMenu() {
  const setar = (id, n) => {
    const el = qs('#' + id);
    if (!el) return;
    el.textContent = n > 99 ? '99+' : String(n);
    el.classList.toggle('hidden', !n);
  };
  try {
    const nBloq = getClients().filter(c => { const k = statusRepositorio(c).chave; return !c.repoOculto && (k === 'atencao' || k === 'liberar'); }).length;
    setar('navBloqBadge', nBloq);
    setar('navCobBadge', avisosDeHoje().length);
  } catch (e) { /* dados ainda carregando */ }
}

// ---------- AVISOS DE HOJE: dia 1º do mês e dia do vencimento ----------
// São os 2 avisos ao cliente. O envio final é um clique (abre o WhatsApp com a
// mensagem pronta) — o navegador não consegue mandar sozinho.
function avisosDeHoje() {
  const hoje = hojeLocalISO();
  const ehDia1 = hoje.slice(8, 10) === '01';
  const mes = hoje.slice(0, 7);
  const out = [];
  getCharges().forEach(ch => {
    if (ch.status === 'pago' || ch.isenta || !(Number(ch.valor) > 0) || !ch.vencimento) return;
    const cli = ch.clientId ? clientById(ch.clientId) : { nome: ch.avulsoNome, telefone: ch.avulsoTelefone };
    if (!cli || !cli.telefone) return;
    if (ch.clientId && clienteSuspenso(cli)) return;
    const av = ch.avisosAuto || {};
    if (ch.vencimento === hoje) {
      if (av.vencimento !== hoje) out.push({ ch, cli, tipo: 'vencimento' });
    } else if (ehDia1 && cobrancaEhMensalidade(ch) && ch.vencimento.slice(0, 7) === mes && av.dia1 !== hoje &&
               (ch.enviadaEm || '').slice(0, 10) !== hoje) {
      out.push({ ch, cli, tipo: 'dia1' });
    }
  });
  return out.sort((a, b) => a.ch.vencimento.localeCompare(b.ch.vencimento) || String(a.cli.nome).localeCompare(String(b.cli.nome)));
}

function blocoAvisosHoje() {
  const lista = avisosDeHoje();
  if (!lista.length) return '';
  return `
    <div class="avisos-hoje">
      <div class="avisos-hoje-titulo">📬 Avisos de hoje (${lista.length})</div>
      <div class="avisos-hoje-sub">Dia 1º do mês e dia do vencimento. Um clique abre o WhatsApp com a mensagem pronta.</div>
      ${lista.map(({ ch, cli, tipo }) => `
        <div class="avisos-hoje-row">
          <div class="ah-nome">${escapeHtml(cli.nome || 'Cliente')}<small>${tipo === 'dia1' ? 'Aviso do dia 1º' : 'Vence hoje'} · ${escapeHtml(ch.descricao || 'Cobrança')} · ${formatCurrency(ch.valor)}</small></div>
          <button type="button" class="btn btn-whatsapp btn-sm" data-aviso-dia="${ch.id}:${tipo}">Enviar</button>
        </div>`).join('')}
    </div>`;
}

function bindAvisosHoje() {
  qsa('[data-aviso-dia]').forEach(b => b.onclick = () => { const [id, tipo] = b.dataset.avisoDia.split(':'); openAvisoDiaModal(id, tipo); });
}

function buildAvisoVencimentoMessage(charge, client) {
  const pagamento = String(buildLinhasPagamento(charge, getSettings()) || '').trim();
  return `${nomeCurto(client)}, passando pra lembrar que *hoje* vence${charge.descricao ? ' (' + charge.descricao + ')' : ''}: *${formatCurrency(charge.valor)}*.` +
    (pagamento ? `\n\n${pagamento}` : '') +
    `\n\nSe já pagou, pode desconsiderar. 🙏` +
    `\n\n${rodapeAutomaticoTexto()}`;
}

function openAvisoDiaModal(chargeId, tipo) {
  const ch = getCharges().find(c => c.id === chargeId);
  if (!ch) return;
  const cli = ch.clientId ? clientById(ch.clientId) : { nome: ch.avulsoNome, telefone: ch.avulsoTelefone };
  if (!cli || !cli.telefone) { alert('Esse cliente não tem WhatsApp cadastrado.'); return; }
  const marcar = () => {
    if (tipo === 'dia1') marcarCobrancaEnviada(chargeId);
    saveCharges(getCharges().map(x => x.id !== chargeId ? x : { ...x, avisosAuto: { ...(x.avisosAuto || {}), [tipo]: hojeLocalISO() } }));
    atualizarBadgesMenu();
    if (currentView === 'dashboard' || currentView === 'cobrancas') setTimeout(() => navigate(currentView), 0);
  };
  const opts = cobrancaSoCartao(ch) ? {} : { pdf: () => gerarCobrancaPDF(chargeId) };
  if (tipo === 'dia1') {
    openSendWhatsappModal(`Aviso do dia 1º — ${cli.nome}`, cli, buildMessage(ch, cli), marcar, opts);
  } else {
    openSendWhatsappModal(`Aviso de vencimento — ${cli.nome}`, cli, buildAvisoVencimentoMessage(ch, cli), marcar, opts);
  }
}

// ---------- RECORRÊNCIAS: clientes suspensos (pra reativar sem sair da tela) ----------
function blocoSuspensosRec() {
  const lista = getClients().filter(c => c.recorrente && clienteSuspenso(c) &&
    (_recFiltro.carteira === 'todos' || (_recFiltro.carteira === 'orvyn' ? c.origem === 'orvyn' : c.origem !== 'orvyn')));
  if (!lista.length) return '';
  return `
    <section class="rec-grupo">
      <div class="rec-grupo-titulo">⏸ Suspensos <span class="rec-grupo-n">${lista.length}</span><small>não geram mensalidade até serem reativados</small></div>
      <div class="ledger">
        ${lista.map(c => `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.nome)}</div>
              <div class="ledger-sub">desde ${formatDateBR(suspensaoAtual(c).inicio)}${suspensaoAtual(c).motivo ? ' · ' + escapeHtml(suspensaoAtual(c).motivo) : ''}</div>
            </div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-rec-ver="${c.id}">Ver cliente</button>
              <button class="btn btn-primary btn-sm" data-rec-reativar="${c.id}">▶ Reativar</button>
            </div>
          </div>`).join('')}
      </div>
    </section>`;
}
function bindSuspensosRec() {
  qsa('[data-rec-reativar]').forEach(b => b.onclick = () => openSuspensaoModal(b.dataset.recReativar, () => renderRecorrencias()));
  qsa('[data-rec-ver]').forEach(b => b.onclick = () => renderClienteDetalhe(b.dataset.recVer));
}

function openAdicionarClientesRepoModal(onSaved) {
  const ocultos = getClients().filter(c => c.repoOculto).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  openModal(`
    <div class="modal-title">Adicionar cliente à tela</div>
    ${ocultos.length === 0
      ? `<div class="view-desc" style="margin-bottom:14px;">Todos os clientes já estão na tela. Para tirar algum, use <b>Remover da tela</b> na linha dele.</div>
         <div class="modal-actions"><button type="button" class="btn btn-ghost" id="btnRepAddFechar">Fechar</button></div>`
      : `<form id="repAddForm">
          <div class="view-desc" style="margin-bottom:10px;">Marque os clientes que devem voltar para a tela de Repositórios.</div>
          <div style="max-height:320px; overflow:auto; margin-bottom:14px;">
            ${ocultos.map(c => `
              <label style="display:flex; align-items:center; gap:8px; padding:6px 0; font-size:14px; cursor:pointer;">
                <input type="checkbox" class="rep-add-chk" value="${c.id}">
                <span>${escapeHtml(c.nome)}</span>
              </label>`).join('')}
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" id="btnRepAddFechar">Cancelar</button>
            <button type="submit" class="btn btn-primary">Adicionar</button>
          </div>
        </form>`}
  `);
  qs('#btnRepAddFechar').onclick = closeModal;
  const form = qs('#repAddForm');
  if (form) form.onsubmit = (e) => {
    e.preventDefault();
    const ids = qsa('.rep-add-chk').filter(x => x.checked).map(x => x.value);
    if (!ids.length) { closeModal(); return; }
    saveClients(getClients().map(x => ids.includes(x.id) ? { ...x, repoOculto: false } : x));
    closeModal();
    if (onSaved) onSaved();
  };
}

function openRepositoriosModal(clientId, onSaved) {
  const cli = clientById(clientId);
  if (!cli) return;
  openModal(`
    <div class="modal-title">Repositórios — ${escapeHtml(cli.nome)}</div>
    <form id="repForm">
      <div id="repRows"></div>
      <button type="button" class="btn btn-ghost btn-sm" id="btnRepAdd" style="margin-bottom:14px;">+ Adicionar outro link</button>
      <div class="view-desc" style="margin-bottom:10px;">Cole o link do repositório (GitHub, painel de hospedagem etc.). Use o ✕ para excluir um link e + Adicionar outro link para incluir mais.</div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnRepCancel">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  `);
  const rows = qs('#repRows');
  function addRow(nome, url) {
    const div = document.createElement('div');
    div.className = 'field-row';
    div.innerHTML = `
      <div class="field"><input class="input rep-nome" placeholder="Nome (ex: Site)" value="${escapeHtml(nome || '')}"></div>
      <div class="field"><input class="input rep-url" placeholder="https://github.com/..." value="${escapeHtml(url || '')}"></div>
      <button type="button" class="btn btn-danger btn-sm rep-del" title="Excluir este link" style="align-self:flex-start;">✕</button>`;
    div.querySelector('.rep-del').onclick = () => div.remove();
    rows.appendChild(div);
  }
  const atuais = (cli.repositorios || []).filter(r => r && r.url);
  (atuais.length ? atuais : [{}]).forEach(r => addRow(r.nome, r.url));
  qs('#btnRepAdd').onclick = () => addRow('', '');
  qs('#btnRepCancel').onclick = closeModal;
  qs('#repForm').onsubmit = (e) => {
    e.preventDefault();
    const lista = [];
    let invalido = false;
    qsa('#repRows .field-row').forEach(row => {
      const nome = row.querySelector('.rep-nome').value.trim();
      const bruto = row.querySelector('.rep-url').value.trim();
      if (!bruto) return;
      const url = normalizarUrlRepo(bruto);
      if (!url) { invalido = true; return; }
      lista.push({ nome: nome || 'Repositório', url });
    });
    if (invalido) { alert('Um dos links não parece válido. Confira e tente de novo.'); return; }
    saveClients(getClients().map(x => x.id === cli.id ? { ...x, repositorios: lista } : x));
    closeModal();
    if (onSaved) onSaved();
  };
}

function renderRelatorios() {
  const charges = getCharges();
  const hoje = new Date();
  const mesAtualKey = todayISO().slice(0, 7);
  const mesAnterior = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  const mesAnteriorKey = `${mesAnterior.getFullYear()}-${String(mesAnterior.getMonth() + 1).padStart(2, '0')}`;

  function resumoDoMes(mesKey) {
    const pagas = charges.filter(c => c.status === 'pago' && (c.dataPagamento || '').slice(0, 7) === mesKey);
    const recebido = pagas.reduce((s, c) => s + Number(c.valor), 0);
    return { recebido, qtdPagas: pagas.length };
  }

  const atual = resumoDoMes(mesAtualKey);
  const anterior = resumoDoMes(mesAnteriorKey);
  const variacao = anterior.recebido > 0 ? ((atual.recebido - anterior.recebido) / anterior.recebido) * 100 : null;

  const emAberto = charges.filter(c => chargeStatus(c) !== 'pago')
    .reduce((s, c) => s + Number(c.valor), 0);
  const atrasado = charges.filter(c => chargeStatus(c) === 'atrasado')
    .reduce((s, c) => s + Number(c.valor), 0);

  const chargesDoMes = charges.filter(c => c.status === 'pago' && (c.dataPagamento || '').slice(0, 7) === mesAtualKey)
    .sort((a, b) => (a.dataPagamento || '').localeCompare(b.dataPagamento || ''));

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Relatórios</div>
        <div class="view-desc">Resumo financeiro do mês e exportação pra imposto de renda / contador</div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-ghost" id="btnExportCSV">⬇️ Exportar CSV</button>
      </div>
    </div>

    <div class="cards-grid">
      <div class="stat-card">
        <div class="stat-label">Recebido este mês</div>
        <div class="stat-value emerald">${formatCurrency(atual.recebido)}</div>
        ${variacao != null ? `<div class="view-desc" style="margin-top:4px;">${variacao >= 0 ? '▲' : '▼'} ${Math.abs(variacao).toFixed(0)}% vs. mês anterior</div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">Recebido mês anterior</div>
        <div class="stat-value">${formatCurrency(anterior.recebido)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Em aberto (todos)</div>
        <div class="stat-value amber">${formatCurrency(emAberto)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Atrasado</div>
        <div class="stat-value brick">${formatCurrency(atrasado)}</div>
      </div>
    </div>

    <div class="section-title">Recebimentos deste mês (${chargesDoMes.length})</div>
    ${chargesDoMes.length === 0 ? emptyState('Nada recebido ainda este mês', 'Assim que marcar cobranças como pagas, elas aparecem aqui.') : `
      <div class="ledger">
        ${chargesDoMes.map(c => {
          const client = c.clientId ? clientById(c.clientId) : null;
          const nome = client ? client.nome : (c.avulsoNome || 'Cliente removido');
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(nome)}</div>
              <div class="ledger-sub">${escapeHtml(c.descricao)} · pago em ${formatDateBR(c.dataPagamento)}</div>
            </div>
            <div class="ledger-value">${formatCurrency(c.valor)}</div>
          </div>`;
        }).join('')}
      </div>
    `}
  `;

  qs('#btnExportCSV').onclick = () => exportarRelatorioCSV(charges);
}

function exportarRelatorioCSV(charges) {
  const linhas = [['Cliente', 'Descrição', 'Valor', 'Status', 'Vencimento', 'Data do pagamento']];
  charges.forEach(c => {
    const client = c.clientId ? clientById(c.clientId) : null;
    const nome = client ? client.nome : (c.avulsoNome || 'Cliente removido');
    linhas.push([
      nome,
      c.descricao,
      String(c.valor).replace('.', ','),
      chargeStatus(c),
      formatDateBR(c.vencimento),
      c.dataPagamento ? formatDateBR(c.dataPagamento) : ''
    ]);
  });
  const csv = linhas.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `relatorio-caixa-aberto-${todayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- CONTRATOS ----------
const CONTRATADO_PADRAO = {
  contratado_nome: 'Dalton José Neres',
  contratado_profissao: 'Desenvolvedor Full Stack | Desenvolvedor de Software',
  contratado_cpf: '122.515.479-08',
  contratado_endereco: 'Linha Nova União, 0, Zona Rural',
  contratado_cidade_uf: 'Salto do Lontra – PR',
  contratado_cep: '85670-000',
  contratado_email: 'dev.neresdalton@gmail.com',
  contratado_telefone: '(46) 99971-1937'
};
const CONTRATADO_ORVYN_PADRAO = {
  contratado_nome: 'ORVYN Studio',
  contratado_profissao: 'Agência de marketing',
  contratado_cpf: '',
  contratado_endereco: '',
  contratado_cidade_uf: '',
  contratado_cep: '',
  contratado_email: '',
  contratado_telefone: ''
};
function getContratadoInfo(registro) {
  const origem = registro?._origem || clientById(registro?._clientId)?.origem;
  if (origem === 'orvyn') {
    const contratadoOrvyn = getOrvyn().settings?.contratado || {};
    // Use the personal identity until the agency's CNPJ is configured.
    if (contratadoOrvyn.contratado_cpf && contratadoOrvyn.contratado_cpf.trim()) {
      return { ...CONTRATADO_ORVYN_PADRAO, ...contratadoOrvyn };
    }
  }
  return { ...CONTRATADO_PADRAO, ...(getSettings().contratado || {}) };
}
function contratoUsaOrvyn(registro) {
  return (registro?._origem || clientById(registro?._clientId)?.origem) === 'orvyn';
}
const MARCADOR_PENDENTE = '【A PREENCHER】';
let _contratosOrigemFiltro = 'pessoal';

function renderContratos() {
  const contratosTodos = getContratos();
  const contratos = contratosTodos.filter(c => {
    const origem = c._origem || clientById(c._clientId)?.origem || 'pessoal';
    return origem === _contratosOrigemFiltro;
  }).slice().reverse();
  const totalPessoal = contratosTodos.filter(c => (c._origem || clientById(c._clientId)?.origem || 'pessoal') === 'pessoal').length;
  const totalOrvyn = contratosTodos.filter(c => (c._origem || clientById(c._clientId)?.origem || 'pessoal') === 'orvyn').length;
  const nomeCarteira = _contratosOrigemFiltro === 'orvyn' ? 'da ORVYN' : 'pessoais';
  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Contratos ${nomeCarteira}</div>
        <div class="view-desc">Gera o contrato já com os dados do cliente e do plano — o resto (prazos, percentuais, cronograma, valores detalhados) vem marcado pra você completar no Word.</div>
      </div>
      <button class="btn btn-primary" id="btnNovoContrato">+ Gerar contrato</button>
    </div>
    <div class="portfolio-switch" aria-label="Carteira de contratos">
      <button type="button" data-contrato-origem="pessoal" class="${_contratosOrigemFiltro === 'pessoal' ? 'active' : ''}">Pessoal <span>${totalPessoal}</span></button>
      <button type="button" data-contrato-origem="orvyn" class="${_contratosOrigemFiltro === 'orvyn' ? 'active' : ''}">ORVYN Studio <span>${totalOrvyn}</span></button>
    </div>
    ${contratos.length === 0 ? emptyState(_contratosOrigemFiltro === 'orvyn' ? 'Nenhum contrato da ORVYN ainda' : 'Nenhum contrato pessoal ainda', 'Clique em "Gerar contrato" pra montar o primeiro.') : `
      <div class="ledger">
        ${contratos.map(c => {
          const origem = c._origem || clientById(c._clientId)?.origem || 'pessoal';
          return `
          <div class="ledger-row">
            <div class="ledger-main">
              <div class="ledger-title">${escapeHtml(c.contratante_nome || 'Sem nome')}${origem === 'orvyn' ? ' <span class="orvyn-badge">ORVYN</span>' : ''}</div>
              <div class="ledger-sub">${c.planoNome ? escapeHtml(c.planoNome) + ' · ' : ''}gerado em ${formatDateBR(c.criadoEm)}</div>
            </div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-baixar-docx="${c.id}">⬇️ Word</button>
              <button class="btn btn-ghost btn-sm" data-baixar-pdf="${c.id}">⬇️ PDF</button>
              <button class="btn btn-ghost btn-sm" data-editar-contrato="${c.id}">Editar</button>
              <button class="btn btn-danger btn-sm" data-del-contrato="${c.id}">Excluir</button>
            </div>
          </div>
        `;
        }).join('')}
      </div>
    `}
  `;
  qsa('[data-contrato-origem]').forEach(b => b.onclick = () => navigate('contratos', { origem: b.dataset.contratoOrigem }));
  qs('#btnNovoContrato').onclick = () => openContratoModal();
  qsa('[data-baixar-docx]').forEach(b => b.onclick = () => gerarContratoDocx(getContratos().find(x => x.id === b.dataset.baixarDocx)));
  qsa('[data-baixar-pdf]').forEach(b => b.onclick = () => gerarContratoPDF(getContratos().find(x => x.id === b.dataset.baixarPdf)));
  qsa('[data-editar-contrato]').forEach(b => b.onclick = () => openContratoModal(b.dataset.editarContrato));
  qsa('[data-del-contrato]').forEach(b => b.onclick = () => {
    if (confirm('Excluir este contrato do histórico?')) {
      saveContratos(getContratos().filter(c => c.id !== b.dataset.delContrato));
      renderContratos();
    }
  });
}

const CONTRATO_CAMPOS_EXTRA = [
  { grupo: 'Cronograma', key: 'etapa1_prazo', label: '1. Assinatura + entrada', readonly: true },
  { grupo: 'Cronograma', key: 'etapa2_prazo', label: '2. Envio do briefing/materiais', readonly: true },
  { grupo: 'Cronograma', key: 'etapa3_prazo', label: '3. Planejamento/wireframes', readonly: true },
  { grupo: 'Cronograma', key: 'etapa4_prazo', label: '4. Desenvolvimento', readonly: true },
  { grupo: 'Cronograma', key: 'etapa5_prazo', label: '5. Apresentação da 1ª versão', readonly: true },
  { grupo: 'Cronograma', key: 'etapa6_prazo', label: '6. Ajustes e revisões', readonly: true },
  { grupo: 'Cronograma', key: 'etapa7_prazo', label: '7. Testes e homologação', readonly: true },
  { grupo: 'Cronograma', key: 'etapa8_prazo', label: '8. Publicação e entrega final', readonly: true },
  { grupo: 'Cronograma', key: 'prazo_total_dias', label: 'Prazo total (dias corridos)', tipo: 'number', min: '0' },

  { grupo: 'Revisões e materiais', key: 'rodadas_revisao', label: 'Rodadas de revisão inclusas', default: '2' },
  { grupo: 'Revisões e materiais', key: 'prazo_envio_materiais', label: 'Prazo p/ cliente enviar materiais', tipo: 'date' },
  { grupo: 'Revisões e materiais', key: 'prazo_homologacao_dias', label: 'Prazo de homologação (dias úteis)', default: '5' },

  { grupo: 'Domínio, hospedagem e suporte', key: 'periodo_manutencao_gratuita', label: 'Período de manutenção grátis', placeholder: 'ex: 30 dias' },
  { grupo: 'Domínio, hospedagem e suporte', key: 'periodo_hospedagem_gratuita', label: 'Período de hospedagem/domínio grátis', placeholder: 'ex: 3 meses' },
  { grupo: 'Domínio, hospedagem e suporte', key: 'canal_suporte', label: 'Canal de suporte', default: 'WhatsApp, em horário comercial' },
  { grupo: 'Domínio, hospedagem e suporte', key: 'prazo_resposta_suporte', label: 'Prazo de resposta do suporte (dias úteis)', default: '1' },

  { grupo: 'Foro e assinatura', key: 'foro_comarca', label: 'Comarca do foro' },
  { grupo: 'Foro e assinatura', key: 'foro_uf', label: 'UF do foro' },
  { grupo: 'Foro e assinatura', key: 'local_assinatura', label: 'Local da assinatura' },
  { grupo: 'Foro e assinatura', key: 'data_assinatura_extenso', label: 'Data da assinatura', tipo: 'date' }
];

function openContratoModal(editingId) {
  const clients = getClients();
  const mensalidades = getMensalidades();
  const orcamentosFechados = getOrcamentos().filter(o => o.status === 'fechado');
  const editing = editingId ? getContratos().find(c => c.id === editingId) : null;

  openModal(`
    <div class="modal-title">${editing ? 'Editar contrato' : 'Gerar contrato'}</div>
    <p class="view-desc" style="margin:-10px 0 16px;">Preenche o que já se sabe. O resto das cláusulas (prazos, percentuais, cronograma, valores detalhados por item) vem marcado como <strong>${MARCADOR_PENDENTE}</strong> no arquivo, pra você completar direto no Word.</p>
    <form id="contratoForm">
      <div class="field">
        <label class="field-label">Preencher com cliente já cadastrado (opcional)</label>
        <select class="input" id="ctClienteExistente">
          <option value="">— digitar manualmente —</option>
          ${clients.map(c => `<option value="${c.id}" ${editing && editing._clientId === c.id ? 'selected' : ''}>${escapeHtml(c.nome)}${c.origem === 'orvyn' ? ' · ORVYN' : ''}</option>`).join('')}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Tipo</label>
          <select class="input" id="ctTipo">
            <option value="pf" ${!editing || editing._tipo !== 'pj' ? 'selected' : ''}>Pessoa física</option>
            <option value="pj" ${editing && editing._tipo === 'pj' ? 'selected' : ''}>Pessoa jurídica</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">Nome / Razão social</label>
          <input class="input" id="ctNome" required value="${editing ? escapeHtml(editing.contratante_nome || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">CPF/CNPJ</label>
          <input class="input" id="ctDoc" value="${editing ? escapeHtml(editing.contratante_doc || '') : ''}">
        </div>
        <div class="field" id="ctRepresentanteField">
          <label class="field-label">Representante legal (se PJ)</label>
          <input class="input" id="ctRepresentante" value="${editing ? escapeHtml(editing.contratante_representante || '') : ''}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Forma de pagamento principal</label>
        <select class="input" id="campo_forma_pagamento">
          <option value="PIX" ${editing && editing.forma_pagamento === 'PIX' ? 'selected' : ''}>PIX</option>
          <option value="Transferência bancária" ${editing && editing.forma_pagamento === 'Transferência bancária' ? 'selected' : ''}>Transferência bancária</option>
          <option value="Cartão de crédito" ${editing && editing.forma_pagamento === 'Cartão de crédito' ? 'selected' : ''}>Cartão de crédito</option>
          <option value="Boleto bancário" ${editing && editing.forma_pagamento === 'Boleto bancário' ? 'selected' : ''}>Boleto bancário</option>
          <option value="Dinheiro" ${editing && editing.forma_pagamento === 'Dinheiro' ? 'selected' : ''}>Dinheiro</option>
        </select>
      </div>
      <div class="field">
        <label class="field-label">Endereço</label>
        <input class="input" id="ctEndereco" value="${editing ? escapeHtml(editing.contratante_endereco || '') : ''}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Cidade/UF</label>
          <input class="input" id="ctCidadeUf" value="${editing ? escapeHtml(editing.contratante_cidade_uf || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">CEP</label>
          <input class="input" id="ctCep" value="${editing ? escapeHtml(editing.contratante_cep || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">E-mail</label>
          <input class="input" type="email" id="ctEmail" value="${editing ? escapeHtml(editing.contratante_email || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Telefone/WhatsApp</label>
          <input class="input" id="ctTelefone" value="${editing ? escapeHtml(editing.contratante_telefone || '') : ''}">
        </div>
      </div>

      <div class="field">
        <label class="field-label">Plano de mensalidade contratado (opcional)</label>
        <select class="input" id="ctPlano">
          <option value="">— nenhum / a combinar —</option>
          ${mensalidades.map(p => `<option value="${p.id}" ${editing && editing._planoId === p.id ? 'selected' : ''}>${p.nome} — ${formatCurrency(p.valor)}/mês</option>`).join('')}
        </select>
      </div>

      ${orcamentosFechados.length > 0 ? `
      <div class="field">
        <label class="field-label">Puxar valor de um orçamento fechado (opcional)</label>
        <select class="input" id="ctOrcamento">
          <option value="">— nenhum —</option>
          ${orcamentosFechados.map(o => `<option value="${o.id}" ${editing && editing._orcamentoId === o.id ? 'selected' : ''}>${escapeHtml(o.nomeContato)} — ${escapeHtml(o.resumo)}</option>`).join('')}
        </select>
      </div>
      ` : ''}

      <div class="section-title" style="font-size:14px; margin-top:20px;">Pagamento</div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Valor total do projeto (R$)</label>
          <input class="input" type="number" min="0" step="0.01" id="campo_valor_total" value="${editing && editing.valor_total ? editing.valor_total.replace(',', '.') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Entrada (%)</label>
          <input class="input" type="number" min="0" max="100" id="campo_entrada_percentual" value="${editing ? escapeHtml(editing.entrada_percentual || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Entrada (R$) — calculado sozinho, mas dá pra ajustar</label>
          <input class="input" type="number" min="0" step="0.01" id="campo_entrada_valor" value="${editing ? escapeHtml(editing.entrada_valor || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Saldo (R$) — calculado sozinho</label>
          <input class="input" type="number" min="0" step="0.01" id="campo_saldo_valor" value="${editing ? escapeHtml(editing.saldo_valor || '') : ''}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Parcelas sem acréscimo (até nº vezes)</label>
          <input class="input" id="campo_parcelas_sem_juros" value="${editing ? escapeHtml(editing.parcelas_sem_juros || '') : ''}">
        </div>
        <div class="field">
          <label class="field-label">Parcelas com acréscimo no cartão (até nº vezes)</label>
          <input class="input" id="campo_parcelas_com_juros" value="${editing ? escapeHtml(editing.parcelas_com_juros || '') : ''}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Valor promocional válido até</label>
        <input class="input" type="date" id="campo_validade_promocional" value="${editing ? escapeHtml(editing.validade_promocional || '') : ''}">
      </div>

      <div class="section-title" style="font-size:14px; margin-top:20px;">Manutenção avulsa (sem plano mensal)</div>
      <div class="field">
        <label class="field-label">O cliente vai querer a opção de manutenção avulsa?</label>
        <select class="input" id="campo_avulsaOpcao">
          <option value="sim" ${editing && editing._avulsaOpcao === 'nao' ? '' : 'selected'}>Sim, oferecer alteração avulsa (sem plano)</option>
          <option value="nao" ${editing && editing._avulsaOpcao === 'nao' ? 'selected' : ''}>Não — só via plano mensal</option>
        </select>
      </div>
      <div class="field" id="linhaValorAvulso" style="${editing && editing._avulsaOpcao === 'nao' ? 'display:none;' : ''}">
        <label class="field-label">Valor da alteração avulsa (R$ por solicitação)</label>
        <input class="input" type="number" min="0" step="0.01" id="campo_valor_alteracao_avulsa" value="${editing ? escapeHtml(editing._valorAvulsoDigitado || '') : ''}">
      </div>

      ${['Cronograma', 'Revisões e materiais', 'Domínio, hospedagem e suporte', 'Foro e assinatura'].map(grupo => `
        <div class="section-title" style="font-size:14px; margin-top:20px;">${grupo}</div>
        <div class="field-row" style="flex-wrap:wrap;">
          ${CONTRATO_CAMPOS_EXTRA.filter(c => c.grupo === grupo).map(c => `
            <div class="field" style="flex:1 1 47%; min-width:180px;">
              <label class="field-label">${c.label}</label>
              <input class="input" type="${c.tipo || 'text'}" id="campo_${c.key}" placeholder="${c.placeholder || ''}" ${c.min != null ? `min="${c.min}"` : ''} ${c.readonly ? 'readonly' : ''} value="${c.key === 'data_assinatura_extenso' ? (editing ? escapeHtml(editing.data_assinatura || '') : todayISO()) : (editing && editing[c.key] ? escapeHtml(editing[c.key]) : (c.default || ''))}">
            </div>
          `).join('')}
        </div>
      `).join('')}

      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="btnCancelContrato">Cancelar</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Salvar e baixar Word' : 'Gerar contrato (Word)'}</button>
      </div>
    </form>
  `);

  function recalcularPagamento() {
    const total = Number(qs('#campo_valor_total').value) || 0;
    const pct = Number(qs('#campo_entrada_percentual').value) || 0;
    if (total && pct) {
      qs('#campo_entrada_valor').value = (total * pct / 100).toFixed(2);
      qs('#campo_saldo_valor').value = (total - (total * pct / 100)).toFixed(2);
    }
  }
  qs('#campo_valor_total').addEventListener('input', recalcularPagamento);
  qs('#campo_entrada_percentual').addEventListener('input', recalcularPagamento);

  function atualizarTipoContratante() {
    const pj = qs('#ctTipo').value === 'pj';
    qs('#ctRepresentanteField').style.display = pj ? '' : 'none';
    qs('#ctRepresentante').required = pj;
    if (!pj) qs('#ctRepresentante').value = '';
    const doc = qs('#ctDoc');
    doc.placeholder = pj ? '00.000.000/0000-00' : '000.000.000-00';
    doc.value = formatDocumento(onlyDigits(doc.value).slice(0, pj ? 14 : 11));
  }
  function atualizarCronograma() {
    const inicio = qs('#campo_data_assinatura_extenso').value;
    const total = Number(qs('#campo_prazo_total_dias').value);
    distribuirCronograma(inicio, total).forEach((data, i) => {
      qs(`#campo_etapa${i + 1}_prazo`).value = data;
    });
  }
  qs('#ctTipo').onchange = atualizarTipoContratante;
  qs('#ctDoc').addEventListener('input', e => { e.target.value = formatDocumento(onlyDigits(e.target.value).slice(0, qs('#ctTipo').value === 'pj' ? 14 : 11)); });
  qs('#ctTelefone').addEventListener('input', e => { e.target.value = formatTelefoneBR(e.target.value); });
  qs('#campo_data_assinatura_extenso').addEventListener('change', atualizarCronograma);
  qs('#campo_prazo_total_dias').addEventListener('input', atualizarCronograma);
  atualizarTipoContratante();
  if (!editing || !editing.etapa1_prazo) atualizarCronograma();

  const ctOrcamentoSelect = qs('#ctOrcamento');
  if (ctOrcamentoSelect) {
    ctOrcamentoSelect.onchange = () => {
      const o = getOrcamentos().find(x => x.id === ctOrcamentoSelect.value);
      if (o && o.totalUnico > 0) {
        qs('#campo_valor_total').value = o.totalUnico;
        recalcularPagamento();
      }
    };
  }

  qs('#campo_avulsaOpcao').onchange = () => {
    qs('#linhaValorAvulso').style.display = qs('#campo_avulsaOpcao').value === 'nao' ? 'none' : '';
  };

  qs('#ctClienteExistente').onchange = () => {
    const c = clientById(qs('#ctClienteExistente').value);
    if (!c) return;
    qs('#ctTipo').value = c.tipo === 'pj' ? 'pj' : 'pf';
    atualizarTipoContratante();
    qs('#ctNome').value = c.nome || '';
    qs('#ctDoc').value = formatDocumento(c.documento || '') || '';
    qs('#ctEndereco').value = c.endereco || '';
    qs('#ctCidadeUf').value = c.cidade || '';
    qs('#ctEmail').value = c.email || '';
    qs('#ctTelefone').value = formatTelefoneBR(c.telefone || '');
  };

  qs('#btnCancelContrato').onclick = closeModal;
  qs('#contratoForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = qs('#ctNome').value.trim();
    if (!nome) { alert('Digite o nome do contratante.'); return; }
    const tipo = qs('#ctTipo').value;
    const documento = onlyDigits(qs('#ctDoc').value);
    if (!documentoValido(documento, tipo)) {
      alert(tipo === 'pj' ? 'Informe um CNPJ válido.' : 'Informe um CPF válido.');
      return;
    }
    const telefone = onlyDigits(qs('#ctTelefone').value);
    if (telefone.length !== 10 && telefone.length !== 11) {
      alert('Informe um telefone válido com DDD (ex.: (45) 99999-8888).');
      return;
    }

    const planoId = qs('#ctPlano').value;
    const plano = planoId ? planoById(planoId) : null;
    const orcamentoSel = qs('#ctOrcamento');
    const orcamentoId = orcamentoSel ? orcamentoSel.value : '';
    const orcamento = orcamentoId ? getOrcamentos().find(o => o.id === orcamentoId) : null;

    const valorTotalDigitado = qs('#campo_valor_total').value;
    const valorTotalFinal = valorTotalDigitado !== '' ? Number(valorTotalDigitado)
      : (orcamento && orcamento.totalUnico > 0 ? orcamento.totalUnico : null);
    const entradaPct = qs('#campo_entrada_percentual').value;

    const avulsaOpcao = qs('#campo_avulsaOpcao').value;
    const valorAvulsoDigitado = qs('#campo_valor_alteracao_avulsa').value;

    const extras = {};
    CONTRATO_CAMPOS_EXTRA.forEach(c => { extras[c.key] = qs('#campo_' + c.key).value.trim(); });
    const dataAssinatura = extras.data_assinatura_extenso;
    extras.data_assinatura_extenso = dataPorExtenso(dataAssinatura);

    const dados = {
      _clientId: qs('#ctClienteExistente').value || null,
      _origem: (clientById(qs('#ctClienteExistente').value)?.origem || editing?._origem || _contratosOrigemFiltro || 'pessoal'),
      _tipo: tipo,
      _planoId: planoId || null,
      _orcamentoId: orcamentoId || null,
      _avulsaOpcao: avulsaOpcao,
      _valorAvulsoDigitado: valorAvulsoDigitado,
      contratante_nome: nome,
      contratante_doc: formatDocumento(documento),
      contratante_representante: tipo === 'pj' ? qs('#ctRepresentante').value.trim() : '',
      contratante_endereco: qs('#ctEndereco').value.trim(),
      contratante_cidade_uf: qs('#ctCidadeUf').value.trim(),
      contratante_cep: qs('#ctCep').value.trim(),
      contratante_email: qs('#ctEmail').value.trim(),
      contratante_telefone: formatTelefoneBR(telefone),
      forma_pagamento: qs('#campo_forma_pagamento').value,
      data_assinatura: dataAssinatura,
      planoNome: plano ? plano.nome : '',
      valor_mensalidade_base: plano ? String(plano.valor).replace('.', ',') : '',
      valor_total: valorTotalFinal != null ? String(valorTotalFinal).replace('.', ',') : '',
      valor_dev_principal: valorTotalFinal != null ? String(valorTotalFinal).replace('.', ',') : '',
      entrada_percentual: entradaPct ? String(entradaPct) : '',
      entrada_valor: qs('#campo_entrada_valor').value ? String(qs('#campo_entrada_valor').value).replace('.', ',') : '',
      saldo_percentual: entradaPct ? String(100 - Number(entradaPct)) : '',
      saldo_valor: qs('#campo_saldo_valor').value ? String(qs('#campo_saldo_valor').value).replace('.', ',') : '',
      valor_alteracao_avulsa: avulsaOpcao === 'nao'
        ? 'Não aplicável — manutenção somente via plano mensal contratado'
        : (valorAvulsoDigitado ? String(valorAvulsoDigitado).replace('.', ',') : ''),
      ...extras,
      criadoEm: editing ? editing.criadoEm : todayISO()
    };

    const lista = getContratos();
    let registro;
    if (editing) {
      const idx = lista.findIndex(c => c.id === editing.id);
      registro = { ...editing, ...dados };
      lista[idx] = registro;
    } else {
      registro = { id: uid(), ...dados };
      lista.push(registro);
    }
    saveContratos(lista);
    closeModal();
    renderContratos();
    gerarContratoDocx(registro);
  };
}

async function gerarContratoDocx(registro) {
  if (!registro) return;
  try {
    if (typeof PizZip === 'undefined') throw new Error('A biblioteca PizZip não carregou. Confira sua internet ou se algum bloqueador de anúncios/rastreadores está travando o unpkg.com.');
    if (typeof window.docxtemplater === 'undefined') throw new Error('A biblioteca docxtemplater não carregou. Confira sua internet ou se algum bloqueador de anúncios/rastreadores está travando o unpkg.com.');
    const resp = await fetch('assets/contrato-template.docx');
    if (!resp.ok) throw new Error(`Não achei o arquivo assets/contrato-template.docx (status ${resp.status}). Confira se ele está na pasta certa.`);
    const buf = await resp.arrayBuffer();
    const zip = new PizZip(buf);
    const dados = { ...getContratadoInfo(registro), ...registro };
    const doc = new window.docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => MARCADOR_PENDENTE
    });
    doc.render(dados);
    const pacote = doc.getZip();
    const logoOrvyn = contratoUsaOrvyn(registro);
    const logoResp = await fetch(logoOrvyn ? 'images/orvyn-logo-contract.png' : 'images/dalton-neres-colorida.png');
    if (!logoResp.ok) throw new Error('Não consegui carregar a logo para inserir no contrato.');
    pacote.file('word/media/contrato-logo.png', new Uint8Array(await logoResp.arrayBuffer()));
    const largura = 1371600; // 1,5 pol em EMU
    const altura = logoOrvyn ? 367700 : 265190; // mantém a proporção de cada logomarca horizontal
    const paragrafoLogo = `<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:after="120"/></w:pPr><w:r><w:drawing xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${largura}" cy="${altura}"/><wp:docPr id="1" name="Dalton Neres Developer"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Dalton Neres Developer"/><pic:cNvPicPr><a:picLocks noChangeAspect="1"/></pic:cNvPicPr></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId8"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${largura}" cy="${altura}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    let documentXml = pacote.file('word/document.xml').asText();
    documentXml = documentXml.replace('<w:body>', '<w:body>' + paragrafoLogo);
    pacote.file('word/document.xml', documentXml);
    let relsXml = pacote.file('word/_rels/document.xml.rels').asText();
    relsXml = relsXml.replace('</Relationships>', '<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/contrato-logo.png"/></Relationships>');
    pacote.file('word/_rels/document.xml.rels', relsXml);
    let contentTypesXml = pacote.file('[Content_Types].xml').asText();
    if (!contentTypesXml.includes('Extension="png"')) {
      contentTypesXml = contentTypesXml.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
      pacote.file('[Content_Types].xml', contentTypesXml);
    }
    const out = pacote.generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const url = URL.createObjectURL(out);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contrato-${(registro.contratante_nome || 'cliente').replace(/\s+/g, '-').toLowerCase()}.docx`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert('Não consegui gerar o Word agora.\n\nErro técnico (me manda essa mensagem): ' + (err && err.message ? err.message : err));
  }
}

async function gerarContratoPDF(registro) {
  if (!registro) return;
  try {
    if (typeof html2pdf === 'undefined') throw new Error('A biblioteca html2pdf.js não carregou. Confira sua internet ou se algum bloqueador de anúncios/rastreadores está travando o cdnjs.cloudflare.com.');
    const resp = await fetch('assets/contrato-template.html');
    if (!resp.ok) throw new Error(`Não achei o arquivo assets/contrato-template.html (status ${resp.status}). Confira se ele está na pasta certa.`);
    let html = await resp.text();
    const dados = { ...getContratadoInfo(registro), ...registro };
    html = html.replace(/\{([a-z_0-9]+)\}/g, (m, key) => {
      const v = dados[key];
      return escapeHtml(v && String(v).trim() ? v : MARCADOR_PENDENTE);
    });
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'height:0; overflow:hidden;';
    const container = document.createElement('div');
    container.innerHTML = html;
    const usaOrvyn = contratoUsaOrvyn(registro);
    const logoUrl = usaOrvyn ? 'images/orvyn-logo-contract.png' : 'images/dalton-neres-colorida.png';
    const logoNome = usaOrvyn ? 'ORVYN Studio' : 'Dalton Neres Developer';
    if (!container.querySelector('img')) container.insertAdjacentHTML('afterbegin', '<div style="text-align:right; margin-bottom:12px;"><img src="images/dalton-neres-colorida.png" alt="Dalton Neres Developer" style="width:150px;"></div>');
    container.querySelectorAll('img').forEach(img => { img.src = logoUrl; img.alt = logoNome; img.style.width = usaOrvyn ? '150px' : '150px'; });
    container.style.cssText = 'width:720px; padding:20px; font-family:Georgia,serif; font-size:12.5px; line-height:1.5; background:#fff; color:#111;';
    wrapper.appendChild(container);
    document.body.appendChild(wrapper);
    await Promise.all(Array.from(container.querySelectorAll('img')).map(img => img.decode ? img.decode() : new Promise(resolve => { if (img.complete) resolve(); else { img.onload = resolve; img.onerror = resolve; } })));
    await new Promise(r => setTimeout(r, 50)); // dá tempo do navegador desenhar o conteúdo antes de capturar
    await html2pdf().from(container).set({
      margin: 15,
      filename: `contrato-${(registro.contratante_nome || 'cliente').replace(/\s+/g, '-').toLowerCase()}.pdf`,
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4' },
      pagebreak: { mode: ['css', 'legacy'] }
    }).save();
    document.body.removeChild(wrapper);
  } catch (err) {
    console.error(err);
    alert('Não consegui gerar o PDF agora.\n\nErro técnico (me manda essa mensagem): ' + (err && err.message ? err.message : err));
  }
}

// ---------- CONFIGURAÇÕES ----------
function renderConfig() {
  const s = getSettings();
  const clients = getClients();
  const charges = getCharges();

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Configurações</div>
        <div class="view-desc">Dados usados nas mensagens de cobrança e backup</div>
      </div>
    </div>

    <div class="section-title">Sua conta</div>
    <p class="view-desc" style="margin-bottom:10px;">
      Logado como <strong>${escapeHtml(auth.currentUser ? auth.currentUser.email : '')}</strong>.
      Use este e-mail e senha pra entrar em outros aparelhos.
    </p>
    <div class="field-row" style="align-items:flex-end; max-width:520px; margin-bottom:8px;">
      <div class="field" style="margin-bottom:0;">
        <label class="field-label">Seu nome (só aparece pra você, na saudação)</label>
        <input class="input" id="meuNomeExibicao" placeholder="Ex: Ana" value="${escapeHtml((auth.currentUser && auth.currentUser.displayName) || '')}">
      </div>
      <button class="btn btn-ghost" id="btnSalvarMeuNome" style="margin-bottom:0;">Salvar</button>
    </div>
    <p class="view-desc" style="margin-bottom:16px;">
      Esse nome é pessoal: cada pessoa (dono ou colaborador) que entra com seu
      próprio e-mail vê o próprio nome na tela inicial, mesmo compartilhando os
      mesmos dados.
    </p>
    <div class="field-row" style="align-items:flex-end; max-width:520px; margin-bottom:8px;">
      <div class="field" style="margin-bottom:0;">
        <label class="field-label">Seu ID de usuário (UID)</label>
        <input class="input" id="meuUidCampo" readonly value="${escapeHtml(_meuUid || '')}">
      </div>
      <button class="btn btn-ghost" id="btnCopiarUid" style="margin-bottom:0;">Copiar</button>
    </div>

    ${_syncTargetUid && _meuUid && _syncTargetUid !== _meuUid ? `
      <div class="colab-banner">
        🔗 Você está vendo os dados de outra conta (vinculado). Se algo parecer errado ou você não deveria mais ter esse acesso, clique em desvincular.
        <button class="btn btn-ghost btn-sm" id="btnDesvincular" style="margin-top:8px;">Desvincular e ver meus próprios dados</button>
      </div>
    ` : `
      <div class="section-title" style="font-size:15px; margin-top:20px;">Colaboradores</div>
      <p class="view-desc" style="margin-bottom:12px;">
        Pessoas com login próprio que acessam os mesmos dados que você. Peça pra
        pessoa criar a conta dela normalmente, copiar o "ID de usuário (UID)" dela
        aqui em Configurações, e te mandar esse código.
      </p>
      <div class="field-row" style="max-width:520px;">
        <div class="field">
          <label class="field-label">UID da pessoa</label>
          <input class="input" id="colabUidNovo" placeholder="Cole o UID que ela te mandou">
        </div>
        <div class="field">
          <label class="field-label">Apelido (opcional)</label>
          <input class="input" id="colabApelidoNovo" placeholder="Ex: Ana">
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" id="btnAddColaborador" style="margin-bottom:16px;">+ Adicionar colaborador(a)</button>
      ${getColaboradores().length > 0 ? `
        <div class="ledger" style="max-width:520px; margin-bottom:16px;">
          ${getColaboradores().map(c => `
            <div class="ledger-row">
              <div class="ledger-main">
                <div class="ledger-title">${escapeHtml(c.apelido || 'Sem apelido')}</div>
                <div class="ledger-sub">${escapeHtml(c.uid)}</div>
              </div>
              <button class="btn btn-danger btn-sm" data-del-colaborador="${escapeHtml(c.uid)}">Remover</button>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `}

    <div class="section-title" style="font-size:15px; margin-top:20px;">Vincular-se a outra conta</div>
    <p class="view-desc" style="margin-bottom:12px;">
      Se você é colaborador(a) de outra pessoa, cole aqui o UID <strong>dela</strong>
      (ela encontra o dela nesta mesma tela). Depois disso, você passa a ver os
      dados dela — mas ela também precisa ter te adicionado como colaborador(a)
      acima, senão o acesso é negado.
    </p>
    <div class="field-row" style="max-width:520px;">
      <div class="field">
        <label class="field-label">UID do dono da conta</label>
        <input class="input" id="donoUidCampo" placeholder="Cole aqui">
      </div>
    </div>
    <button class="btn btn-ghost btn-sm" id="btnVincular">Vincular</button>
    <button class="btn btn-ghost btn-sm" id="btnReconectar" style="margin-bottom:32px;">🔄 Tentar reconectar</button>

    <div class="section-title">Seus dados</div>
    <form id="settingsForm" style="max-width:420px; margin-bottom:32px;">
      <div class="field">
        <label class="field-label">Seu nome (usado na saudação do painel e nas mensagens de WhatsApp)</label>
        <input class="input" id="sSeuNome" value="${escapeHtml(s.seuNome || '')}">
      </div>
      <div class="field">
        <label class="field-label">Nome do seu negócio (opcional, aparece só no menu lateral)</label>
        <input class="input" id="sEmpresa" value="${escapeHtml(s.empresaNome || '')}">
      </div>
      <div class="field">
        <label class="field-label">Chave Pix principal (a única usada nas cobranças — se for telefone, comece com +55)</label>
        <input class="input" id="sPix" value="${escapeHtml(s.pix || '')}">
      </div>
      <div class="field">
        <label class="field-label">Banco da chave Pix</label>
        <input class="input" id="sPixBanco" value="${escapeHtml(s.pixBanco || PIX_BANCO_PADRAO)}">
      </div>
      <div class="field">
        <label class="field-label">Titular da conta</label>
        <input class="input" id="sPixTitular" value="${escapeHtml(s.pixTitular || PIX_TITULAR_PADRAO)}">
      </div>
      <div class="field">
        <label class="field-label">Cidade da conta Pix (aparece no QR Code do PDF)</label>
        <input class="input" id="sPixCidade" value="${escapeHtml(s.pixCidade || '')}" placeholder="Sua cidade">
      </div>
      <div class="field">
        <label class="field-label">Desconto por indicação (R$, opcional)</label>
        <input class="input" type="number" min="0" step="0.01" id="sDescontoIndicacao" value="${s.valorDescontoIndicacao != null ? s.valorDescontoIndicacao : ''}">
      </div>
      <button type="submit" class="btn btn-primary">Salvar</button>
    </form>

    <div class="section-title">Mensagem que acompanha o PDF da cobrança (WhatsApp)</div>
    <p class="view-desc" style="margin-bottom:12px;">
      Personalize o texto que é montado ao enviar uma cobrança — pra soar do
      seu jeito, e não igual em toda cobrança. Use as variáveis abaixo, elas
      são preenchidas automaticamente:
    </p>
    <p class="view-desc" style="margin-bottom:14px; font-family:var(--font-mono); font-size:12px;">
      {nome} {quem_fala} {descricao} {valor} {divisao} {vencimento_data} {vencimento_relativo} {pagamento} {aviso_bloqueio} {rodape_automatico}
    </p>
    <form id="modeloCobrancaForm" style="max-width:520px; margin-bottom:12px;">
      <div class="field">
        <textarea class="input" id="sModeloCobranca" style="min-height:190px; font-size:13px;">${escapeHtml(modeloCobrancaAtual(s))}</textarea>
      </div>
      <div style="display:flex; gap:10px; margin-bottom:16px;">
        <button type="submit" class="btn btn-primary">Salvar modelo</button>
        <button type="button" class="btn btn-ghost" id="btnRestaurarModelo">Restaurar padrão</button>
      </div>
    </form>
    <div class="field-label" style="margin-bottom:6px;">Pré-visualização (com dados de exemplo)</div>
    <div class="wa-preview" id="previewModeloCobranca" style="max-width:520px; margin-bottom:32px;"></div>

    <div class="section-title">Mensagem que acompanha o PDF da mensalidade (clientes recorrentes)</div>
    <p class="view-desc" style="margin-bottom:12px;">
      Texto usado só nas mensalidades dos clientes recorrentes. A parte do pagamento muda sozinha
      conforme o cliente paga (Pix, boleto ou cartão). Variáveis extras:
    </p>
    <p class="view-desc" style="margin-bottom:14px; font-family:var(--font-mono); font-size:12px;">
      {nome} {quem_fala} {plano} {competencia} {valor} {divisao} {vencimento_data} {vencimento_relativo} {pagamento} {aviso_bloqueio} {rodape_automatico}
    </p>
    <form id="modeloRecorrenteForm" style="max-width:520px; margin-bottom:12px;">
      <div class="field">
        <textarea class="input" id="sModeloRecorrente" style="min-height:190px; font-size:13px;">${escapeHtml(modeloRecorrenteAtual(s))}</textarea>
      </div>
      <div style="display:flex; gap:10px; margin-bottom:16px;">
        <button type="submit" class="btn btn-primary">Salvar modelo</button>
        <button type="button" class="btn btn-ghost" id="btnRestaurarModeloRec">Restaurar padrão</button>
      </div>
    </form>
    <div class="field" style="max-width:520px;">
      <label class="field-label">Pré-visualizar como cliente que paga com</label>
      <select class="input" id="sPreviewFormaRec">
        <option value="pix">Pix</option>
        <option value="boleto">Boleto (com boleto anexado)</option>
        <option value="boleto-sem">Boleto (ainda sem anexar)</option>
        <option value="cartao">Cartão (com link anexado)</option>
        <option value="cartao-sem">Cartão (ainda sem anexar)</option>
      </select>
    </div>
    <div class="wa-preview" id="previewModeloRecorrente" style="max-width:520px; margin-bottom:32px;"></div>

    <div class="section-title">Seus dados no contrato</div>
    <p class="view-desc" style="margin-bottom:14px;">Usados como CONTRATADO ao gerar contratos. Já vêm com os dados do seu modelo — mude só se algo tiver mudado.</p>
    <form id="contratadoForm" style="max-width:420px; margin-bottom:32px;">
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nome</label>
          <input class="input" id="cdNome" value="${escapeHtml((s.contratado && s.contratado.contratado_nome) || CONTRATADO_PADRAO.contratado_nome)}">
        </div>
        <div class="field">
          <label class="field-label">CPF</label>
          <input class="input" id="cdCpf" value="${escapeHtml((s.contratado && s.contratado.contratado_cpf) || CONTRATADO_PADRAO.contratado_cpf)}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Profissão</label>
        <input class="input" id="cdProfissao" value="${escapeHtml((s.contratado && s.contratado.contratado_profissao) || CONTRATADO_PADRAO.contratado_profissao)}">
      </div>
      <div class="field">
        <label class="field-label">Endereço</label>
        <input class="input" id="cdEndereco" value="${escapeHtml((s.contratado && s.contratado.contratado_endereco) || CONTRATADO_PADRAO.contratado_endereco)}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Cidade/UF</label>
          <input class="input" id="cdCidadeUf" value="${escapeHtml((s.contratado && s.contratado.contratado_cidade_uf) || CONTRATADO_PADRAO.contratado_cidade_uf)}">
        </div>
        <div class="field">
          <label class="field-label">CEP</label>
          <input class="input" id="cdCep" value="${escapeHtml((s.contratado && s.contratado.contratado_cep) || CONTRATADO_PADRAO.contratado_cep)}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">E-mail</label>
          <input class="input" id="cdEmail" value="${escapeHtml((s.contratado && s.contratado.contratado_email) || CONTRATADO_PADRAO.contratado_email)}">
        </div>
        <div class="field">
          <label class="field-label">Telefone/WhatsApp</label>
          <input class="input" id="cdTelefone" value="${escapeHtml((s.contratado && s.contratado.contratado_telefone) || CONTRATADO_PADRAO.contratado_telefone)}">
        </div>
      </div>
      <button type="submit" class="btn btn-primary">Salvar</button>
    </form>

    <div class="section-title">Dados da ORVYN nos contratos</div>
    <p class="view-desc" style="margin-bottom:14px; max-width:560px;">Quando o CNPJ da ORVYN estiver preenchido, estes dados serão usados nos contratos da agência. Até lá, o contrato mantém a logo ORVYN e usa seus dados pessoais como contratado.</p>
    <form id="orvynContratadoForm" style="max-width:560px; margin-bottom:32px;">
      <div class="field-row">
        <div class="field"><label class="field-label">Nome / Razão social</label><input class="input" id="ovNome" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_nome) || CONTRATADO_ORVYN_PADRAO.contratado_nome)}"></div>
        <div class="field"><label class="field-label">CNPJ (quando houver)</label><input class="input" id="ovCnpj" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_cpf) || '')}" placeholder="Ainda não definido"></div>
      </div>
      <div class="field"><label class="field-label">Atividade / profissão</label><input class="input" id="ovProfissao" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_profissao) || CONTRATADO_ORVYN_PADRAO.contratado_profissao)}"></div>
      <div class="field"><label class="field-label">Endereço</label><input class="input" id="ovEndereco" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_endereco) || '')}"></div>
      <div class="field-row">
        <div class="field"><label class="field-label">Cidade/UF</label><input class="input" id="ovCidadeUf" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_cidade_uf) || '')}"></div>
        <div class="field"><label class="field-label">CEP</label><input class="input" id="ovCep" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_cep) || '')}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label class="field-label">E-mail</label><input class="input" id="ovEmail" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_email) || '')}"></div>
        <div class="field"><label class="field-label">Telefone/WhatsApp</label><input class="input" id="ovTelefone" value="${escapeHtml((getOrvyn().settings?.contratado && getOrvyn().settings.contratado.contratado_telefone) || '')}"></div>
      </div>
      <button type="submit" class="btn btn-primary">Salvar dados da ORVYN</button>
    </form>

    <div class="section-title">Backup dos dados</div>
    <p class="view-desc" style="margin-bottom:14px; max-width:520px;">
      Seus dados já ficam salvos na nuvem (Firebase), então não somem se você trocar
      de aparelho. Ainda assim, é uma boa prática exportar um backup de vez em
      quando — serve como cópia extra de segurança.
    </p>
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:32px;">
      <button class="btn btn-ghost" id="btnExport">Exportar backup (.json)</button>
      <label class="btn btn-ghost" style="display:inline-flex; align-items:center;">
        Importar backup
        <input type="file" id="importFile" accept="application/json" class="hidden">
      </label>
    </div>

    <div class="section-title">Zona de risco</div>
    <p class="view-desc" style="margin-bottom:14px;">Isso apaga tudo (${clients.length} clientes, ${charges.length} cobranças, ${getMeetings().length} reuniões) permanentemente da sua conta.</p>
    <button class="btn btn-danger" id="btnWipe">Apagar todos os dados</button>
  `;

  const btnCopiarUid = qs('#btnCopiarUid');
  if (btnCopiarUid) btnCopiarUid.onclick = () => {
    qs('#meuUidCampo').select();
    navigator.clipboard.writeText(_meuUid || '').then(() => {
      btnCopiarUid.textContent = 'Copiado!';
      setTimeout(() => { btnCopiarUid.textContent = 'Copiar'; }, 1500);
    }).catch(() => alert('Não consegui copiar sozinho — seleciona o texto e copia manualmente (Ctrl+C).'));
  };

  const btnSalvarMeuNome = qs('#btnSalvarMeuNome');
  if (btnSalvarMeuNome) btnSalvarMeuNome.onclick = async () => {
    const novoNome = qs('#meuNomeExibicao').value.trim();
    try {
      await auth.currentUser.updateProfile({ displayName: novoNome });
      btnSalvarMeuNome.textContent = 'Salvo!';
      setTimeout(() => { btnSalvarMeuNome.textContent = 'Salvar'; }, 1500);
    } catch (err) {
      alert('Não consegui salvar seu nome agora. Confira sua internet e tente de novo.');
    }
  };

  const btnAddColaborador = qs('#btnAddColaborador');
  if (btnAddColaborador) btnAddColaborador.onclick = () => {
    const uid = qs('#colabUidNovo').value.trim();
    if (!uid) { alert('Cole o UID da pessoa.'); return; }
    if (uid === _meuUid) { alert('Esse é o seu próprio UID.'); return; }
    if (getColaboradores().some(c => c.uid === uid)) { alert('Esse UID já está na lista.'); return; }
    const apelido = qs('#colabApelidoNovo').value.trim();
    saveColaboradores([...getColaboradores(), { uid, apelido }]);
    renderConfig();
  };
  qsa('[data-del-colaborador]').forEach(b => b.onclick = () => {
    if (confirm('Remover o acesso dessa pessoa aos seus dados?')) {
      saveColaboradores(getColaboradores().filter(c => c.uid !== b.dataset.delColaborador));
      renderConfig();
    }
  });

  const btnVincular = qs('#btnVincular');
  if (btnVincular) btnVincular.onclick = () => vincularConta(qs('#donoUidCampo').value);
  const btnReconectar = qs('#btnReconectar');
  if (btnReconectar) btnReconectar.onclick = async () => {
    const donoUid = await resolveSyncTarget(_meuUid);
    stopFirestoreSync();
    startFirestoreSync(donoUid);
    alert(donoUid === _meuUid ? 'Você não está vinculado(a) a nenhuma conta no momento.' : 'Tentando de novo...');
  };
  const btnDesvincular = qs('#btnDesvincular');
  if (btnDesvincular) btnDesvincular.onclick = () => desvincularConta();

  qs('#settingsForm').onsubmit = (e) => {
    e.preventDefault();
    saveSettings({
      ...getSettings(),
      seuNome: qs('#sSeuNome').value.trim(),
      empresaNome: qs('#sEmpresa').value.trim(),
      pix: qs('#sPix').value.trim(),
      pixBanco: qs('#sPixBanco').value.trim(),
      pixTitular: qs('#sPixTitular').value.trim(),
      pixCidade: qs('#sPixCidade').value.trim(),
      valorDescontoIndicacao: qs('#sDescontoIndicacao').value === '' ? null : Number(qs('#sDescontoIndicacao').value)
    });
    refreshBrandBar();
    atualizarPreviewModeloCobranca();
    alert('Salvo.');
  };

  function atualizarPreviewModeloCobranca() {
    const template = qs('#sModeloCobranca').value;
    const settings = getSettings();
    const chargeExemplo = {
      descricao: 'Mensalidade de agosto',
      valor: 150,
      vencimento: todayISO(),
      status: 'pendente',
      formasPagamento: settings.pix ? ['pix'] : ['pix', 'cartao', 'dinheiro']
    };
    const clienteExemplo = { nome: 'Maria' };
    const vars = montarVariaveisMensagemCobranca(chargeExemplo, clienteExemplo, settings);
    qs('#previewModeloCobranca').textContent = renderTemplate(template, vars);
  }
  atualizarPreviewModeloCobranca();
  qs('#sModeloCobranca').addEventListener('input', atualizarPreviewModeloCobranca);

  qs('#btnRestaurarModelo').onclick = () => {
    qs('#sModeloCobranca').value = MODELO_COBRANCA_PADRAO;
    atualizarPreviewModeloCobranca();
  };

  qs('#modeloCobrancaForm').onsubmit = (e) => {
    e.preventDefault();
    saveSettings({ ...getSettings(), modeloCobranca: qs('#sModeloCobranca').value, modeloVersao: MODELO_VERSAO });
    alert('Modelo salvo.');
  };

  function atualizarPreviewModeloRecorrente() {
    const settings = getSettings();
    const v = qs('#sPreviewFormaRec').value;
    const forma = v.split('-')[0];
    const sem = v.endsWith('-sem');
    const chargeExemplo = {
      descricao: 'Mensalidade ' + competenciaLabel(todayISO().slice(0, 7)) + ' — Suporte Básico',
      valor: 150, vencimento: todayISO(), status: 'pendente',
      recorrente: true, competencia: todayISO().slice(0, 7),
      formasPagamento: [forma],
      boletoLink: forma === 'boleto' && !sem ? 'https://exemplo.com/boleto' : null,
      boletoCodigo: forma === 'boleto' && !sem ? '00000.00000 00000.000000 00000.000000 0 00000000000000' : null,
      linkPagamentoCartao: forma === 'cartao' && !sem ? 'https://exemplo.com/pagar' : null
    };
    const clienteExemplo = { nome: 'Maria', plano: 'Suporte Básico', recorrente: true, usaSistema: true };
    const vars = montarVariaveisMensagemCobranca(chargeExemplo, clienteExemplo, settings);
    qs('#previewModeloRecorrente').textContent = renderTemplate(qs('#sModeloRecorrente').value, vars);
  }
  atualizarPreviewModeloRecorrente();
  qs('#sModeloRecorrente').addEventListener('input', atualizarPreviewModeloRecorrente);
  qs('#sPreviewFormaRec').onchange = atualizarPreviewModeloRecorrente;
  qs('#btnRestaurarModeloRec').onclick = () => {
    qs('#sModeloRecorrente').value = MODELO_RECORRENTE_PADRAO;
    atualizarPreviewModeloRecorrente();
  };
  qs('#modeloRecorrenteForm').onsubmit = (e) => {
    e.preventDefault();
    saveSettings({ ...getSettings(), modeloCobrancaRecorrente: qs('#sModeloRecorrente').value, modeloVersao: MODELO_VERSAO });
    alert('Modelo de mensalidade salvo.');
  };

  qs('#contratadoForm').onsubmit = (e) => {
    e.preventDefault();
    saveSettings({
      ...getSettings(),
      contratado: {
        contratado_nome: qs('#cdNome').value.trim(),
        contratado_cpf: qs('#cdCpf').value.trim(),
        contratado_profissao: qs('#cdProfissao').value.trim(),
        contratado_endereco: qs('#cdEndereco').value.trim(),
        contratado_cidade_uf: qs('#cdCidadeUf').value.trim(),
        contratado_cep: qs('#cdCep').value.trim(),
        contratado_email: qs('#cdEmail').value.trim(),
        contratado_telefone: qs('#cdTelefone').value.trim()
      }
    });
    alert('Salvo.');
  };

  qs('#orvynContratadoForm').onsubmit = (e) => {
    e.preventDefault();
    const settings = getOrvyn().settings || {};
    saveOrvyn({ settings: { ...settings, contratado: {
      contratado_nome: qs('#ovNome').value.trim() || CONTRATADO_ORVYN_PADRAO.contratado_nome,
      contratado_cpf: qs('#ovCnpj').value.trim(),
      contratado_profissao: qs('#ovProfissao').value.trim() || CONTRATADO_ORVYN_PADRAO.contratado_profissao,
      contratado_endereco: qs('#ovEndereco').value.trim(),
      contratado_cidade_uf: qs('#ovCidadeUf').value.trim(),
      contratado_cep: qs('#ovCep').value.trim(),
      contratado_email: qs('#ovEmail').value.trim(),
      contratado_telefone: qs('#ovTelefone').value.trim()
    } } });
    alert('Dados da ORVYN salvos.');
  };

  qs('#btnExport').onclick = () => {
    const data = { clients: getClients(), charges: getCharges(), meetings: getMeetings(), settings: getSettings(), exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `caixa-aberto-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  qs('#importFile').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!confirm('Importar vai substituir todos os dados atuais deste navegador. Confirma?')) return;
        saveClients(data.clients || []);
        saveCharges(data.charges || []);
        saveMeetings(data.meetings || []);
        saveSettings(data.settings || {});
        alert('Backup importado com sucesso.');
        refreshBrandBar();
        navigate('dashboard');
      } catch (err) {
        alert('Arquivo inválido.');
      }
    };
    reader.readAsText(file);
  };

  qs('#btnWipe').onclick = () => {
    if (confirm('Tem certeza? Essa ação não pode ser desfeita.')) {
      if (confirm('Confirma de novo: apagar TUDO?')) {
        saveClients([]);
        saveCharges([]);
        saveMeetings([]);
        saveSettings({});
        navigate('dashboard');
      }
    }
  };
}

// ---------- utilitário de estado vazio ----------
function emptyState(title, sub) {
  return `
    <div class="empty-state">
      <img class="empty-brand-logo" src="images/dalton-neres-colorida.png" alt="Dalton Neres Developer">
      <div style="font-weight:600; font-size:15px; color:var(--ink); margin-bottom:4px;">${escapeHtml(title)}</div>
      <div style="font-size:13px;">${escapeHtml(sub)}</div>
    </div>
  `;
}

// ---------- BOOT ----------
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'escuro' ? 'escuro' : 'claro');
  const btn = qs('#themeToggle');
  if (btn) btn.textContent = theme === 'escuro' ? '☀️' : '🌙';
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
    sidebarMenu.classList.toggle('open');
    navToggle.classList.toggle('open');
  });

  qsa('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
    navigate(btn.dataset.view);
    sidebarMenu.classList.remove('open');
    navToggle.classList.remove('open');
  }));

  qs('#btnLogout').addEventListener('click', () => {
    sidebarMenu.classList.remove('open');
    navToggle.classList.remove('open');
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
