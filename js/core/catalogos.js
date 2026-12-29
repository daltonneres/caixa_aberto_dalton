/* Listas fixas: planos sugeridos, status de orçamento, descontos e serviços */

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
