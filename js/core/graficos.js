/* Gráfico de colunas por mês, feito só com HTML/CSS (sem biblioteca) */

// arredonda o topo do eixo pra um número "limpo" (1, 2, 2,5, 5 × 10ⁿ)
function graficoTopo(max) {
  if (!(max > 0)) return 100;
  const base = Math.pow(10, Math.floor(Math.log10(max)));
  return [1, 2, 2.5, 5, 10].map(m => m * base).find(v => v >= max);
}
// para contagens: topo par, de modo que o meio do eixo também seja inteiro
function graficoTopoInteiro(max) {
  let topo = [2, 4, 6, 10, 20, 40, 60, 100].find(v => v >= max);
  while (!topo || topo < max) topo = (topo || 100) * 2;
  return topo;
}
function graficoEixo(v) {
  return v >= 10000
    ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil'
    : v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

// meses: ['2026-01', ...]   series: [{ nome, classe: 'entrada' | 'saida' | 'pausa', valores: [n, ...] }]
// inteiro: contagem em vez de valor   extra: { nome, valor(i) } só na dica e na tabela
function graficoMensal({ titulo, meses, series, destaque, inteiro, formato = formatCurrency, extra }) {
  const topo = (inteiro ? graficoTopoInteiro : graficoTopo)(Math.max(0, ...series.flatMap(s => s.valores)));
  const legenda = series.length > 1
    ? `<div class="graf-legenda">${series.map(s => `<span><i class="graf-cor-${s.classe}"></i>${escapeHtml(s.nome)}</span>`).join('')}</div>` : '';
  const dica = i => `<strong>${mesAnoLabel(meses[i])}</strong>${series.map(s => `<span><i class="graf-cor-${s.classe}"></i>${escapeHtml(s.nome)} <b>${formato(s.valores[i])}</b></span>`).join('')}${extra ? `<span>${escapeHtml(extra.nome)} <b>${extra.valor(i)}</b></span>` : ''}`;
  return `
    <figure class="graf" aria-label="${escapeHtml(titulo)}">
      ${legenda}
      <div class="graf-area">
        <div class="graf-eixo" aria-hidden="true"><span>${graficoEixo(topo)}</span><span>${graficoEixo(topo / 2)}</span><span>0</span></div>
        <div class="graf-plot">
          ${meses.map((m, i) => `
            <div class="graf-mes ${m === destaque ? 'atual' : ''}" tabindex="0" aria-label="${mesAnoLabel(m)}: ${series.map(s => `${escapeHtml(s.nome)} ${formato(s.valores[i])}`).join(', ')}">
              <div class="graf-colunas">${series.map(s => `<i class="graf-coluna graf-cor-${s.classe}" style="height:${s.valores[i] > 0 ? Math.max(1, s.valores[i] / topo * 100).toFixed(1) : 0}%"></i>`).join('')}</div>
              <span class="graf-rotulo">${recMesCurto(m)}</span>
              <div class="graf-dica" aria-hidden="true">${dica(i)}</div>
            </div>`).join('')}
        </div>
      </div>
      <details class="graf-tabela">
        <summary>Ver em tabela</summary>
        <table>
          <thead><tr><th>Mês</th>${series.map(s => `<th>${escapeHtml(s.nome)}</th>`).join('')}${extra ? `<th>${escapeHtml(extra.nome)}</th>` : ''}</tr></thead>
          <tbody>${meses.map((m, i) => `<tr><td>${mesAnoLabel(m)}</td>${series.map(s => `<td>${formato(s.valores[i])}</td>`).join('')}${extra ? `<td>${extra.valor(i)}</td>` : ''}</tr>`).join('')}</tbody>
        </table>
      </details>
    </figure>`;
}

// lista dos últimos n meses terminando em "ate" (AAAA-MM)
function ultimosMeses(n, ate) {
  const lista = [ate];
  while (lista.length < n) lista.unshift(mesAnteriorISO(lista[0]));
  return lista;
}
