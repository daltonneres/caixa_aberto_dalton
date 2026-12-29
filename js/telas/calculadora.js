/* Tela: Calculadora */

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
