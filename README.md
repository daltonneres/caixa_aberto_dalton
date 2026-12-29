# Caixa Aberto

Controle financeiro de clientes: cobranças, mensalidades automáticas, tickets, agenda, contratos,
saídas e relatórios. Tem uma área separada para a agência ORVYN Studio.

É um site estático, em HTML, CSS e JavaScript puros, sem etapa de build. Login e dados ficam no
Firebase (Authentication e Firestore), então a mesma conta funciona em qualquer aparelho.

## Rodar no computador

O login não funciona abrindo o `index.html` com duplo clique. Sirva a pasta por um endereço local:

```
npx serve .
```

ou use a extensão **Live Server** do VS Code. Atenção: localmente o app usa o **mesmo Firebase** da
versão publicada, ou seja, os dados reais.

## Publicar no GitHub Pages

1. Envie **todo o conteúdo da pasta** para o repositório, mantendo as subpastas.
2. Em **Settings > Pages**, escolha a branch `main` e a pasta `/ (root)`.
3. No Firebase, em **Authentication > Settings > Authorized domains**, inclua `seu-usuario.github.io`.

Se estiver atualizando da versão antiga, apague do repositório os arquivos `app.js` e `style.css` da
raiz: o conteúdo deles agora está nas pastas `js/` e `css/`.

## Configurar o Firebase

1. No [console do Firebase](https://console.firebase.google.com), crie um projeto e um app Web.
2. Copie as chaves para `js/firebase-config.js`. Elas não são secretas: quem protege os dados são as regras.
3. Ative **Authentication > E-mail/senha** e crie o **Firestore Database**.
4. Em **Firestore > Regras**, use `firestore.rules` como base e publique.

## Organização

| Caminho | O que tem |
|---|---|
| `index.html` | Estrutura da página, menu, ícones e ordem dos scripts |
| `css/` | `base` (cores, botões, campos), `componentes`, `telas`, `layout` (menu) e `orvyn` |
| `js/core/` | Dados e sincronização, login, janelas e avisos, busca, gráficos e backup |
| `js/servicos/` | Pix e PDFs, mensalidades automáticas, mensagens do WhatsApp, ciclo do cliente e termos |
| `js/telas/` | Um arquivo por tela |
| `js/app.js` | Inicialização |
| `assets/` | Modelos de contrato: o atual e o `-v1`, usado pelos contratos gerados antes da mudança |
| `sw.js`, `manifest.json` | Abertura sem internet e instalação como aplicativo |

Para criar uma tela: adicione o arquivo em `js/telas/`, inclua o `<script>` e o botão do menu no
`index.html`, registre a função em `navigate()` (`js/core/interface.js`) e acrescente o arquivo na lista do
`sw.js`, subindo o número da versão.

## Como os dados funcionam

- Tudo fica em um documento: `users/{uid}/app/data`. O Firestore limita cada documento a **1 MB**;
  o uso aparece em **Configurações > Backup e dados**.
- As alterações são gravadas cerca de 0,3 s depois. O rodapé do menu mostra se já foram salvas.
- Se duas pessoas editarem ao mesmo tempo, vale a última gravação.
- O app só grava depois de receber os dados da nuvem, para nunca trocar dados reais por listas vazias.
- O backup (`.json`) traz todos os dados, menos a lista de colaboradores. Backups antigos continuam
  aceitos: o que não estiver no arquivo permanece como está.

## Pausa, cancelamento e renovação

- Ficam no cadastro do cliente, em **Situação do contrato**, e alimentam **Clientes > Evolução**.
- Os registros vão para `client.historico`; a situação é sempre calculada a partir deles
  (`js/servicos/ciclo-cliente.js`).
- Cliente pausado não gera mensalidade. Em aviso prévio, só gera as que vencem até o último dia.
- O reajuste vale para vencimentos a partir da data escolhida; cobranças já lançadas não mudam.
- Os prazos (30 dias de aviso prévio, 30 para avisar reajuste, 15 para entregar arquivos) estão no topo
  desse arquivo e no texto do contrato. Ao mudar um, mude o outro, no `.docx` e no `.html`.

## Dados pessoais

CPF, endereço e contato de quem assina ficam em **Configurações > Contratos**, nunca no código: tudo que
está nesta pasta fica visível para qualquer pessoa quando o site é publicado.

## Atalhos

`Ctrl+K` abre a busca de clientes, cobranças, tickets, contratos e telas. `Esc` fecha a janela aberta.
