/* Tela: Configurações */

// ---------- CONFIGURAÇÕES ----------
let _configAba = 'conta';
const CONFIG_ABAS = [['conta', 'Conta e acesso'], ['cobranca', 'Cobrança e Pix'], ['mensagens', 'Mensagens'], ['contratos', 'Contratos'], ['dados', 'Backup e dados']];

function renderConfig() {
  const s = getSettings();
  const uso = usoDaNuvem();

  qs('#main').innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-title">Configurações</div>
        <div class="view-desc">Conta, cobrança, mensagens, contratos e backup</div>
      </div>
    </div>

    <div class="tabs" role="group" aria-label="Seções das configurações">
      ${CONFIG_ABAS.map(([id, nome]) => `<button type="button" class="tab-btn" data-config-tab="${id}">${nome}</button>`).join('')}
    </div>

    <section data-config-aba="conta">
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
    <button class="btn btn-ghost btn-sm" id="btnReconectar" style="margin-bottom:32px;">Tentar reconectar</button>

    </section>
    <section data-config-aba="cobranca">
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

    </section>
    <section data-config-aba="mensagens">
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

    </section>
    <section data-config-aba="contratos">
    <div class="section-title">Seus dados no contrato</div>
    <p class="view-desc" style="margin-bottom:14px;">Usados como CONTRATADO nos contratos e termos. Ficam salvos só na sua conta; o que estiver vazio sai como "A PREENCHER" no contrato.</p>
    <form id="contratadoForm" style="max-width:420px; margin-bottom:32px;">
      <div class="field-row">
        <div class="field">
          <label class="field-label">Nome</label>
          <input class="input" id="cdNome" value="${escapeHtml((s.contratado && s.contratado.contratado_nome) || CONTRATADO_PADRAO.contratado_nome)}">
        </div>
        <div class="field">
          <label class="field-label">CPF</label>
          <input class="input" id="cdCpf" value="${escapeHtml((s.contratado && s.contratado.contratado_cpf) || '')}">
        </div>
      </div>
      <div class="field">
        <label class="field-label">Profissão</label>
        <input class="input" id="cdProfissao" value="${escapeHtml((s.contratado && s.contratado.contratado_profissao) || CONTRATADO_PADRAO.contratado_profissao)}">
      </div>
      <div class="field">
        <label class="field-label">Endereço</label>
        <input class="input" id="cdEndereco" value="${escapeHtml((s.contratado && s.contratado.contratado_endereco) || '')}">
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">Cidade/UF</label>
          <input class="input" id="cdCidadeUf" value="${escapeHtml((s.contratado && s.contratado.contratado_cidade_uf) || '')}">
        </div>
        <div class="field">
          <label class="field-label">CEP</label>
          <input class="input" id="cdCep" value="${escapeHtml((s.contratado && s.contratado.contratado_cep) || '')}">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field-label">E-mail</label>
          <input class="input" id="cdEmail" value="${escapeHtml((s.contratado && s.contratado.contratado_email) || '')}">
        </div>
        <div class="field">
          <label class="field-label">Telefone/WhatsApp</label>
          <input class="input" id="cdTelefone" value="${escapeHtml((s.contratado && s.contratado.contratado_telefone) || '')}">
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

    </section>
    <section data-config-aba="dados">
    <div class="section-title">Backup dos dados</div>
    <p class="view-desc" style="margin-bottom:14px; max-width:620px;">
      Seus dados já ficam na nuvem. O backup é uma cópia extra e traz tudo: clientes, cobranças, tickets,
      contratos, orçamentos, saídas, negociações, ORVYN e configurações.
      ${diasDesdeBackup() == null ? 'Nenhum backup feito neste aparelho.' : 'Último neste aparelho: ' + formatDateBR(localStorage.getItem('ca_ultimo_backup')) + '.'}
    </p>
    <div class="tab-actions" style="margin-bottom:32px;">
      <button class="btn btn-primary" id="btnExport">Exportar backup</button>
      <label class="btn btn-ghost btn-arquivo">
        Importar backup
        <input type="file" id="importFile" accept="application/json,.json">
      </label>
    </div>

    <div class="section-title">Espaço na nuvem</div>
    <p class="view-desc">${(uso.bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} KB de 1.024 KB usados (${uso.pct}%).
      ${uso.pct >= 80 ? 'Está perto do limite do Firestore: ao passar dele, o aplicativo para de salvar. Baixe um backup e exclua registros antigos.' : 'O Firestore para de salvar se passar do limite.'}</p>
    <div class="gasto-bar" style="max-width:420px; margin-bottom:32px;"><div class="gasto-bar-fill ${uso.pct >= 80 ? 'perigo' : uso.pct >= 60 ? 'alerta' : 'ok'}" style="width:${Math.min(uso.pct, 100)}%;"></div></div>

    <div class="section-title">Zona de risco</div>
    <p class="view-desc" style="margin-bottom:14px; max-width:620px;">Apaga permanentemente ${resumoContagem(dadosParaNuvem())}, os lançamentos da ORVYN e as configurações. Um backup é baixado antes.</p>
    <button class="btn btn-danger" id="btnWipe">Apagar todos os dados</button>
    </section>
  `;

  const btnCopiarUid = qs('#btnCopiarUid');
  if (btnCopiarUid) btnCopiarUid.onclick = () => {
    qs('#meuUidCampo').select();
    navigator.clipboard.writeText(_meuUid || '').then(() => {
      btnCopiarUid.textContent = 'Copiado!';
      setTimeout(() => { btnCopiarUid.textContent = 'Copiar'; }, 1500);
    }).catch(() => avisar('Não consegui copiar sozinho — seleciona o texto e copia manualmente (Ctrl+C).'));
  };

  const btnSalvarMeuNome = qs('#btnSalvarMeuNome');
  if (btnSalvarMeuNome) btnSalvarMeuNome.onclick = async () => {
    const novoNome = qs('#meuNomeExibicao').value.trim();
    try {
      await auth.currentUser.updateProfile({ displayName: novoNome });
      btnSalvarMeuNome.textContent = 'Salvo!';
      setTimeout(() => { btnSalvarMeuNome.textContent = 'Salvar'; }, 1500);
    } catch (err) {
      avisar('Não consegui salvar seu nome agora. Confira sua internet e tente de novo.');
    }
  };

  const btnAddColaborador = qs('#btnAddColaborador');
  if (btnAddColaborador) btnAddColaborador.onclick = () => {
    const uid = qs('#colabUidNovo').value.trim();
    if (!uid) { avisar('Cole o UID da pessoa.'); return; }
    if (uid === _meuUid) { avisar('Esse é o seu próprio UID.'); return; }
    if (getColaboradores().some(c => c.uid === uid)) { avisar('Esse UID já está na lista.'); return; }
    const apelido = qs('#colabApelidoNovo').value.trim();
    saveColaboradores([...getColaboradores(), { uid, apelido }]);
    renderConfig();
  };
  qsa('[data-del-colaborador]').forEach(b => b.onclick = async () => {
    if (await confirmar('Remover o acesso dessa pessoa aos seus dados?')) {
      saveColaboradores(getColaboradores().filter(c => c.uid !== b.dataset.delColaborador));
      renderConfig();
    }
  });

  const btnVincular = qs('#btnVincular');
  if (btnVincular) btnVincular.onclick = () => vincularConta(qs('#donoUidCampo').value);
  const btnReconectar = qs('#btnReconectar');
  if (btnReconectar) btnReconectar.onclick = async () => {
    await persistirAgora();
    const donoUid = await resolveSyncTarget(_meuUid);
    stopFirestoreSync();
    startFirestoreSync(donoUid);
    avisar(donoUid === _meuUid ? 'Você não está vinculado(a) a nenhuma conta no momento.' : 'Tentando de novo...');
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
    avisar('Salvo.');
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
    avisar('Modelo salvo.');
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
    avisar('Modelo de mensalidade salvo.');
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
    avisar('Salvo.');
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
    avisar('Dados da ORVYN salvos.');
  };

  qs('#btnExport').onclick = () => { exportarBackup(); avisar('Backup baixado.', { tipo: 'ok' }); };
  qs('#importFile').onchange = async (e) => {
    const arquivo = e.target.files[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (arquivo) await importarBackup(arquivo);
  };
  qs('#btnWipe').onclick = apagarTudo;

  function mostrarAba() {
    qsa('[data-config-aba]').forEach(s => s.classList.toggle('hidden', s.dataset.configAba !== _configAba));
    qsa('[data-config-tab]').forEach(b => { const ativa = b.dataset.configTab === _configAba; b.classList.toggle('active', ativa); b.setAttribute('aria-pressed', String(ativa)); });
  }
  qsa('[data-config-tab]').forEach(b => b.onclick = () => { _configAba = b.dataset.configTab; mostrarAba(); });
  mostrarAba();
  // com algo digitado e não salvo, a sincronização não redesenha a tela
  qsa('#main form').forEach(f => f.addEventListener('input', () => { _formularioAlterado = true; }));
}
