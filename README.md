# Mercado em Família — PWA v1

Lista de compras da família com histórico e comparativo de preços. Mobile-first,
português, visual verde/limão, funciona offline depois da primeira abertura.
Dados em `localStorage` (neste aparelho), sem dados de exemplo.

## O que tem na v1
- **Lista**: adicionar item (nome, quantidade, observação), marcar comprado
  (risca), remover, limpar comprados. Compartilhar por link (`?lista=` base64url;
  quem abre escolhe juntar ou substituir) e copiar como texto pra WhatsApp.
- Ao marcar comprado, oferece registrar o preço (opcional, produto pré-preenchido).
- **Compras**: registrar produto, marca, quantidade, unidade (un/kg/g/L/ml/pacote),
  preço por unidade, mercado e data. Botão de foto abre câmera/galeria e mostra
  prévia (aviso discreto: em breve preenche sozinho). Histórico agrupado por mês
  com total gasto; tocar num registro edita/exclui.
- **Comparativo**: por produto+marca+unidade, preço atual vs anterior, variação %
  com seta ↑↓ e cor, ordenado por maior alta; tocar mostra histórico mês → preço.
- **Configurações**: nome da pessoa (subtítulo "lista de <nome>") e tema escuro/claro.
- Instalável (manifest + ícones), service worker com cache
  `mercado-em-familia-v1-2026-12-25`, assets `?v=1`, atualização automática
  via `controllerchange` (mesmo padrão do Meu Repertório).

## Como testar
```bash
cd ~/workspace/lista-compras-pwa
python3 -m http.server 8000
# abrir http://localhost:8000 no celular (mesma rede) ou no navegador
```
Publicação (GitHub Pages, como o repertório) ainda não feita — precisa da
aprovação do Thiago. Ao publicar/atualizar: subir o cache no `sw.js` e o `?v=`
em `index.html`/`sw.js` juntos.

## O que falta (próximas versões)
1. **Sincronização em tempo real com a família** (Firebase): precisa o Thiago
   criar o projeto no Firebase; aí a lista vira compartilhada de verdade
   (hoje o compartilhamento é por link/cópia).
2. **Leitura da foto por IA**: fotografar etiqueta/produto e preencher produto,
   marca, quantidade e preço automaticamente. Até lá, o Thiago pode mandar a
   foto no chat e o Ultron registra; no app, a foto só mostra prévia.
3. Ideias futuras: alerta de preço ("subiu X% desde o mês passado"), lista
   recorrente do mês, total estimado da lista pelos últimos preços.
