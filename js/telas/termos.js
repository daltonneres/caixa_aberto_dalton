/* Aba Termos: aditivo para clientes antigos, renovação e cancelamento. */
const TAXA_TEXTO = 'O cancelamento pedido pelo CONTRATANTE exige taxa de 1 (uma) mensalidade integral: se a do mês do pedido já estiver paga, paga mais uma; se não, paga somente essa. Não há taxa se o cancelamento for por recusa do reajuste ou por descumprimento do CONTRATADO.';
const temTermosNovos = c => !!c.aditivoAssinado || (contratoDoCliente(c.id) || {})._modelo === 3;
let _diasExclusao = '';
try { _diasExclusao = localStorage.getItem('diasExclusao') || ''; } catch (e) {}
const ativoRecorrente = c => !!c.recorrente && Number(c.valorPlano) > 0 && situacaoCliente(c) === 'ativo';
function guardarDias(v) { _diasExclusao = v; try { localStorage.setItem('diasExclusao', v); } catch (e) {} }
const ler = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
function enviarAditivo(id) {
  if (!_diasExclusao) return avisar('Preencha os dias para excluir os dados em "Assinatura e envio".');
  const c = clientById(id), link = ler('linkAssinatura');
  const msg = `${nomeCurto(c)}, segue em PDF o termo aditivo com o reajuste anual e as regras de cancelamento.\n\nVocê pode assinar pelo gov.br: https://assinador.iti.br` +
    (link ? `\nOu por este link: ${link}` : '') + '\n\nDepois é só me devolver o documento assinado.';
  openSendWhatsappModal(`Termo aditivo — ${c.nome}`, { ...c, telefone: c.telefone || '' }, msg, null, { pdf: () => montarAditivo(id), pdfLabel: 'Termo aditivo em PDF' });
}
// documento assinado pelo cliente: guardado no IndexedDB deste navegador
function arquivoAssinado(id, arquivo) {
  return new Promise((ok, erro) => {
    const abrir = indexedDB.open('documentos-assinados', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('docs');
    abrir.onerror = () => erro(abrir.error);
    abrir.onsuccess = () => {
      const tx = abrir.result.transaction('docs', arquivo ? 'readwrite' : 'readonly');
      const pedido = arquivo ? tx.objectStore('docs').put(arquivo, id) : tx.objectStore('docs').get(id);
      tx.oncomplete = () => ok(pedido.result);
      tx.onerror = () => erro(tx.error);
    };
  });
}
async function montarAditivo(id) {
  const c = clientById(id), p = qualificacaoDasPartes(c);
  const blocos = [
    { texto: p.texto },
    { texto: 'As partes alteram o contrato de manutenção, hospedagem e suporte, a partir da assinatura deste aditivo.' },
    { texto: '1. A mensalidade será reajustada a cada 12 meses, contados do vencimento da primeira mensalidade ou da última renovação, pela variação acumulada do IPCA (IBGE) nos 12 (doze) meses anteriores, arredondada para o número inteiro mais próximo, com aviso de pelo menos 30 dias. Quem não concordar pode cancelar sem taxa.' },
    { texto: '2. ' + TAXA_TEXTO },
    { texto: `3. Os dados e informações serão processados e excluídos em até ${_diasExclusao || '____'} dias após o encerramento, salvo os que a lei obrigue a guardar.` },
    { texto: 'As demais condições do contrato continuam em vigor.' },
    { local: `${p.cidade ? p.cidade + ', ' : ''}${dataPorExtenso(todayISO())}.`, assinaturas: [[c.nome, 'CONTRATANTE'], [p.prestador, 'CONTRATADO']] }
  ];
  const blob = await pdfDeBlocos('Termo Aditivo', 'ADITIVO DE CONTRATO', marcaPdfDoCliente(c), blocos);
  return { blob, filename: `aditivo-${nomeArquivoSeguro(c.nome)}.pdf` };
}
async function baixarAditivo(id) {
  try { const r = await montarAditivo(id); baixarArquivo(r.blob, r.filename); }
  catch (err) { console.error(err); avisar('Não consegui gerar o aditivo: ' + err.message, { tipo: 'erro' }); }
}
