/* Funções auxiliares: datas, moeda, textos e validações */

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
