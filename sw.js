/* =======================================================
   SERVICE WORKER — Caixa Aberto
   Guarda os arquivos do app e as bibliotecas externas para abrir sem internet.
   Os DADOS não passam por aqui: vêm do Firestore, que tem o próprio cache
   (enablePersistence em js/firebase-config.js).

   Ao criar ou renomear um arquivo, atualize a lista ARQUIVOS e suba a versão.
   ======================================================= */

const CACHE = 'caixa-aberto-v48';

const ARQUIVOS = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/componentes.css',
  './css/telas.css',
  './css/layout.css',
  './css/orvyn.css',
  './js/qrcode.js',
  './js/firebase-config.js',
  './js/core/utilitarios.js',
  './js/telas/fichas.js',
  './js/telas/propostas.js',
  './js/telas/documentos.js',
  './js/core/catalogos.js',
  './js/core/dados.js',
  './js/core/autenticacao.js',
  './js/core/interface.js',
  './js/core/graficos.js',
  './js/core/backup.js',
  './js/core/busca.js',
  './js/servicos/pix-pdf.js',
  './js/servicos/mensalidades-automaticas.js',
  './js/servicos/whatsapp.js',
  './js/servicos/ciclo-cliente.js',
  './js/servicos/termos-pdf.js',
  './js/telas/calculadora.js',
  './js/telas/painel.js',
  './js/telas/clientes.js',
  './js/telas/clientes-evolucao.js',
  './js/telas/cobrancas.js',
  './js/telas/recorrencias.js',
  './js/telas/indicacoes.js',
  './js/telas/agenda.js',
  './js/telas/servicos.js',
  './js/telas/mensalidades.js',
  './js/telas/saidas.js',
  './js/telas/tickets.js',
  './js/telas/negociacoes.js',
  './js/telas/orvyn.js',
  './js/telas/repositorios.js',
  './js/telas/relatorios.js',
  './js/telas/contratos.js',
  './js/telas/reajustes.js',
  './js/telas/dominios.js',
  './js/telas/termos.js',
  './assets/contrato-template-v2.docx',
  './assets/contrato-template-v2.html',
  './js/telas/configuracoes.js',
  './js/app.js',
  './privacidade.html',
  './assets/termos-e-privacidade.pdf',
  './images/icon-192.png',
  './images/icon-512.png',
  './images/icon-512-maskable.png',
  './images/orvyn-logo.png',
  './images/orvyn-logo-contract.png',
  './images/orvyn-simbolo-escuro.png',
  './images/dalton-neres-colorida.png',
  './images/dalton-neres-branca.png',
  './assets/contrato-template.docx',
  './assets/contrato-template.html',
  './assets/contrato-template-v1.docx',
  './assets/contrato-template-v1.html'
];
const BIBLIOTECAS = [
  'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  'https://unpkg.com/pizzip@3.1.6/dist/pizzip.min.js',
  'https://unpkg.com/docxtemplater@3.44.0/build/docxtemplater.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
  'https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js'
];
const HOSTS_EXTERNOS = ['unpkg.com', 'cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(async cache => {
    await cache.addAll(ARQUIVOS);
    // uma biblioteca fora do ar não pode impedir a instalação do app
    await Promise.allSettled(BIBLIOTECAS.map(u => cache.add(u)));
    await self.skipWaiting();
  }));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n.startsWith('caixa-aberto-') && n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Rede primeiro (sempre a versão mais nova) e cache quando estiver sem internet.
// Login e Firestore ficam de fora: vão direto para a rede.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin && !HOSTS_EXTERNOS.includes(url.hostname)) return;

  event.respondWith((async () => {
    try {
      const resposta = await fetch(request);
      if (resposta.ok) {
        const copia = resposta.clone();
        event.waitUntil(caches.open(CACHE).then(c => c.put(request, copia)).catch(() => {}));
      }
      return resposta;
    } catch (err) {
      const guardada = await caches.match(request);
      if (guardada) return guardada;
      if (request.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});
