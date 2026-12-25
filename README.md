# Mercado em Família — PWA v1

Lista de compras da família com histórico e comparativo de preços. Mobile-first,
português, visual verde/limão, funciona offline depois da primeira abertura.
Dados em `localStorage` (neste aparelho), sem dados de exemplo.

## O que tem na v1
- **Listas**: listas separadas por mês (Dezembro 2026, Janeiro 2027...); a tela
  inicial mostra as listas com contagem, tocar abre uma (← volta), ＋ Nova lista
  sugere o próximo mês, ✏️ renomeia, 🗑️ exclui. A lista única antiga migra pra
  lista do mês atual. Dentro da lista: adicionar item (nome, quantidade,
  tamanho ex. 5 kg, observação), marcar comprado (risca), remover, limpar
  comprados. Botão 🎤 Falar (Web Speech API pt-BR, Chrome Android):
  "adiciona café"/"preciso de leite" adiciona, "comprei arroz" tica como
  comprado (ou entra já comprado), vários de uma vez separados por vírgula/"e",
  quantidade e tamanho falados ("dois sacos de arroz de cinco quilos").
  Compartilhar por link (`?lista=` base64url com nome+itens; quem
  abre cria a lista ou junta numa existente de mesmo nome) e copiar como texto
  pra WhatsApp com o nome da lista.
- Ao marcar comprado, oferece registrar o preço (opcional, produto pré-preenchido).
- **Compras**: registrar produto, marca, quantidade comprada, tamanho de cada
  embalagem (valor + kg/g/L/ml/un; ex.: 2 sacos de arroz de 5 kg = quantidade 2,
  tamanho 5 kg), preço de cada um, mercado (lista suspensa: Barbosa, Flamengo, Vencidinho,
  Carrefour, Assaí, Atacadão, Pão de Açúcar, Dia, Extra — último usado fica
  pré-selecionado no próximo registro; botão "Adicionar / editar mercados"
  salva mercado novo, renomeia — atualizando o histórico — e remove da lista)
  e data. Itens ticados como comprados sem preço aparecem no topo da aba
  Compras em laranja ("⏳ Falta o preço"), tocar abre o registro já preenchido;
  ao salvar, o item sai dos pendentes. Importação de preços por link
  (`?compras=` base64url com {compras:[...]}): fluxo da nota fiscal — Thiago
  manda a foto no chat, Ultron lê e devolve o link, abrir importa pro
  histórico (sem duplicar) e baixa pendentes de mesmo nome. Botão "📷
  Preencher pela nota fiscal" na aba Compras: foto da nota -> OCR no aparelho
  (Tesseract.js pt, CDN, internet na primeira leitura) -> tela de revisão
  editável com nome/marca/quantidade/tamanho-unidade/preço de cada item +
  mercado e data lidos da nota -> importar (sem duplicar, baixa pendentes).
  Mostra também o preço
  normalizado (R$/kg ou R$/L). Registros antigos (qtd+unidade) são convertidos
  na leitura. Botão de foto abre câmera/galeria e mostra
  prévia (aviso discreto: em breve preenche sozinho). Histórico agrupado por mês
  com total gasto; tocar num registro edita/exclui.
- **Comparativo**: por produto+marca+tamanho da embalagem (1 kg não se compara com 5 kg), preço atual vs anterior, variação %
  com seta ↑↓ e cor, ordenado por maior alta; tocar mostra histórico mês → preço.
- **Configurações**: nome da pessoa (subtítulo "lista de <nome>"), layout Feira Viva (padrão, escolha do Thiago) / Mercado Fresco /
  Noite Premium / Clean Azul
  e **Backup**: exportar/importar arquivo JSON com listas, histórico, mercados
  e configurações (importar mostra contagem e substitui após confirmação).
- Instalável (manifest + ícones), service worker com cache
  `mercado-em-familia-v11-2026-12-25`, assets `?v=11`, atualização automática
  via `controllerchange` (mesmo padrão do Meu Repertório).

## Como testar
```bash
cd ~/workspace/lista-compras-pwa
python3 -m http.server 8000
# abrir http://localhost:8000 no celular (mesma rede) ou no navegador
```
Publicado no GitHub Pages (repo público `myllathiago-ai/mercado-em-familia`):
https://myllathiago-ai.github.io/mercado-em-familia/ — ao atualizar, subir o
cache no `sw.js` e o `?v=` em `index.html`/`sw.js` juntos e republicar os
arquivos alterados.

## O que falta (próximas versões)
1. **Sincronização em tempo real com a família** (Firebase): precisa o Thiago
   criar o projeto no Firebase; aí a lista vira compartilhada de verdade
   (hoje o compartilhamento é por link/cópia).
2. **Leitura da foto por IA**: fotografar etiqueta/produto e preencher produto,
   marca, quantidade e preço automaticamente. Até lá, o Thiago pode mandar a
   foto no chat e o Ultron registra; no app, a foto só mostra prévia.
3. Ideias futuras: alerta de preço ("subiu X% desde o mês passado"), lista
   recorrente do mês, total estimado da lista pelos últimos preços.
