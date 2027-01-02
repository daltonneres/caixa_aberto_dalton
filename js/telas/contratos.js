/* Tela: Contratos */

// ---------- CONTRATOS ----------
// CPF, endereço e contato ficam só em Configurações > Contratos (na nuvem, protegidos pelo login).
// Nunca escreva esses dados aqui: os arquivos do site são públicos.
const CONTRATADO_PADRAO = {
  contratado_nome: 'Dalton José Neres',
  contratado_profissao: 'Desenvolvedor Full Stack | Desenvolvedor de Software'
};
const CONTRATADO_ORVYN_PADRAO = {
  contratado_nome: 'ORVYN Studio',
  contratado_profissao: 'Agência de marketing'
};
const CONTRATADO_OBRIGATORIOS = { contratado_nome: 'nome', contratado_cpf: 'CPF/CNPJ', contratado_endereco: 'endereço', contratado_cidade_uf: 'cidade', contratado_cep: 'CEP', contratado_email: 'e-mail', contratado_telefone: 'telefone' };
// campo vazio não conta como preenchido: no contrato ele sai como "A PREENCHER"
const soPreenchidos = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => String(v ?? '').trim()));
function avisarContratadoIncompleto(registro, campos = Object.keys(CONTRATADO_OBRIGATORIOS)) {
  const info = getContratadoInfo(registro);
  const falta = campos.filter(k => !info[k]).map(k => CONTRATADO_OBRIGATORIOS[k]);
  if (!falta.length) return;
  avisar(`Faltam dados seus neste documento: ${falta.join(', ')}. Preencha em Configurações e gere de novo.`, { tipo: 'atencao', acao: 'Preencher', aoClicar: () => { closeModal(); _configAba = 'contratos'; navigate('config'); } });
}
function getContratadoInfo(registro) {
  const origem = registro?._origem || clientById(registro?._clientId)?.origem;
  if (origem === 'orvyn') {
    const contratadoOrvyn = getOrvyn().settings?.contratado || {};
    // Use the personal identity until the agency's CNPJ is configured.
    if (contratadoOrvyn.contratado_cpf && contratadoOrvyn.contratado_cpf.trim()) {
      return { ...CONTRATADO_ORVYN_PADRAO, ...soPreenchidos(contratadoOrvyn) };
    }
  }
  return { ...CONTRATADO_PADRAO, ...soPreenchidos(getSettings().contratado) };
}
function contratoUsaOrvyn(registro) {
  return (registro?._origem || clientById(registro?._clientId)?.origem) === 'orvyn';
}
// Contratos gerados antes das cláusulas de renovação, pausa e cancelamento continuam saindo
// com o texto original (v1), que é o que foi assinado.
const MODELO_CONTRATO_ATUAL = 3;
const arquivoDoModelo = (registro, ext) => `assets/contrato-template${registro._modelo === MODELO_CONTRATO_ATUAL ? '' : registro._modelo === 2 ? '-v2' : '-v1'}.${ext}`;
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
              <div class="ledger-sub">${c.planoNome ? escapeHtml(c.planoNome) + ' · ' : ''}gerado em ${formatDateBR(c.criadoEm)}${c._modelo === MODELO_CONTRATO_ATUAL ? '' : ' · texto antigo'}</div>
            </div>
            <div class="ledger-actions">
              <button class="btn btn-ghost btn-sm" data-baixar-docx="${c.id}">⬇️ Word</button>
              <button type="button" class="btn btn-primary btn-sm" data-assinar="${c.id}">Assinatura</button>
              <button type="button" class="btn btn-ghost btn-sm" data-documentos="${c.id}">Documentos</button>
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
  qsa('[data-assinar]').forEach(b => b.onclick = () => openAssinatura(getContratos().find(x => x.id === b.dataset.assinar)));
  qsa('[data-documentos]').forEach(b => b.onclick = () => openDocumentos(getContratos().find(x => x.id === b.dataset.documentos)));
  qsa('[data-baixar-pdf]').forEach(b => b.onclick = () => gerarContratoPDF(getContratos().find(x => x.id === b.dataset.baixarPdf)));
  qsa('[data-editar-contrato]').forEach(b => b.onclick = () => openContratoModal(b.dataset.editarContrato));
  qsa('[data-del-contrato]').forEach(b => b.onclick = async () => {
    if (await confirmar('Excluir este contrato do histórico?')) {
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

  { grupo: 'Renovação e pausa', key: 'prazo_exclusao_dados', label: 'Excluir dados após o encerramento (dias)', default: '' },
  { grupo: 'Renovação e pausa', key: 'indice_reajuste', label: 'Índice do reajuste anual', default: 'IPCA (IBGE)' },
  { grupo: 'Renovação e pausa', key: 'pausa_maxima_dias', label: 'Pausa máxima por ano (dias)', tipo: 'number', min: '0', default: '60' },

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

      ${['Cronograma', 'Revisões e materiais', 'Domínio, hospedagem e suporte', 'Renovação e pausa', 'Foro e assinatura'].map(grupo => `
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

      ${editing && editing._modelo !== MODELO_CONTRATO_ATUAL ? `<label class="ciclo-opcao"><input type="checkbox" id="ctModeloNovo"><span>Usar o texto novo, com renovação anual, pausa e cancelamento. Se este contrato já foi assinado, deixe desmarcado: o texto só muda com aditivo assinado pelas duas partes.</span></label>` : ''}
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
    if (!nome) { avisar('Digite o nome do contratante.'); return; }
    const tipo = qs('#ctTipo').value;
    const documento = onlyDigits(qs('#ctDoc').value);
    if (!documentoValido(documento, tipo)) {
      avisar(tipo === 'pj' ? 'Informe um CNPJ válido.' : 'Informe um CPF válido.');
      return;
    }
    const telefone = onlyDigits(qs('#ctTelefone').value);
    if (telefone.length !== 10 && telefone.length !== 11) {
      avisar('Informe um telefone válido com DDD (ex.: (45) 99999-8888).');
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

    const manterAntigo = editing && editing._modelo !== MODELO_CONTRATO_ATUAL && !qs('#ctModeloNovo').checked;
    const dados = {
      _modelo: manterAntigo ? (editing._modelo || 1) : MODELO_CONTRATO_ATUAL,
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
  if (!(await completarCampos(registro, 'Word'))) return;
  avisarContratadoIncompleto(registro);
  try {
    if (typeof PizZip === 'undefined') throw new Error('A biblioteca PizZip não carregou. Confira sua internet ou se algum bloqueador de anúncios/rastreadores está travando o unpkg.com.');
    if (typeof window.docxtemplater === 'undefined') throw new Error('A biblioteca docxtemplater não carregou. Confira sua internet ou se algum bloqueador de anúncios/rastreadores está travando o unpkg.com.');
    const resp = await fetch(arquivoDoModelo(registro, 'docx'));
    if (!resp.ok) throw new Error(`Não achei o arquivo ${arquivoDoModelo(registro, 'docx')} (status ${resp.status}). Confira se ele está na pasta certa.`);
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
    const ass = ler('minhaAssinatura');
    if (ass) {
      const img = new Image(); img.src = ass; await img.decode();
      const cx = 1463040, cy = Math.min(548640, Math.round(cx * img.height / img.width));
      const par = paragrafoLogo.replace(/rId8/g, 'rIdAss').replace('w:val="right"', 'w:val="left"')
        .split(`cx="${largura}" cy="${altura}"`).join(`cx="${Math.round(cy * img.width / img.height)}" cy="${cy}"`)
        .replace(/(<wp:docPr[^>]*?\bid=")\d+/, '$1900');
      let contratado = false;
      const xml = pacote.file('word/document.xml').asText().replace(/<w:p[ >].*?<\/w:p>/gs, p => {
        const texto = p.replace(/<[^>]+>/g, '').trim();
        if (contratado && texto.startsWith('___')) { contratado = false; return par + p; }
        if (texto) contratado = texto === 'CONTRATADO';
        return p;
      });
      pacote.file('word/document.xml', xml);
      pacote.file('word/media/assinatura.png', ass.split(',')[1], { base64: true });
      pacote.file('word/_rels/document.xml.rels', pacote.file('word/_rels/document.xml.rels').asText().replace('</Relationships>', '<Relationship Id="rIdAss" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/assinatura.png"/></Relationships>'));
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
    avisar('Não consegui gerar o Word agora.\n\nErro técnico (me manda essa mensagem): ' + (err && err.message ? err.message : err));
  }
}

async function gerarContratoPDF(registro) {
  if (!registro) return;
  if (!(await completarCampos(registro, 'PDF'))) return;
  avisarContratadoIncompleto(registro);
  try {
    if (typeof html2pdf === 'undefined') throw new Error('A biblioteca html2pdf.js não carregou. Confira sua internet ou se algum bloqueador de anúncios/rastreadores está travando o cdnjs.cloudflare.com.');
    const resp = await fetch(arquivoDoModelo(registro, 'html'));
    if (!resp.ok) throw new Error(`Não achei o arquivo ${arquivoDoModelo(registro, 'html')} (status ${resp.status}). Confira se ele está na pasta certa.`);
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
    const ass = ler('minhaAssinatura');
    if (ass) container.querySelectorAll('p').forEach(p => {
      const linha = p.nextElementSibling;
      if (p.textContent.trim() !== 'CONTRATADO' || !linha || !linha.textContent.startsWith('___')) return;
      const img = document.createElement('img'); img.src = ass; img.alt = 'Assinatura'; img.style.cssText = 'display:block;max-height:60px;max-width:220px';
      p.after(img);
    });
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
    avisar('Não consegui gerar o PDF agora.\n\nErro técnico (me manda essa mensagem): ' + (err && err.message ? err.message : err));
  }
}
