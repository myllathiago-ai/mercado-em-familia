'use strict';
const $ = (s) => document.querySelector(s);
const ler = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };
const salvar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));

let itens = ler('compras:lista', []);
let compras = ler('compras:historico', []);
let nome = ler('compras:nome', '');
let tema = ler('compras:tema', 'escuro');
let visao = 'lista';
let compraEditandoId = null;
let comparativoAberto = null;

const dinheiro = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const normalizar = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const formatarData = (iso) => { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; };
const nomeMes = (chave) => {
  const [a, m] = chave.split('-');
  return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};

function persistir() {
  salvar('compras:lista', itens);
  salvar('compras:historico', compras);
  salvar('compras:nome', nome);
  salvar('compras:tema', tema);
}

/* ---------- modal genérico ---------- */
function mostrarModal(titulo, texto, botoes) {
  $('#modal-titulo').textContent = titulo;
  $('#modal-texto').textContent = texto;
  const caixa = $('#modal-acoes');
  caixa.innerHTML = '';
  botoes.forEach(({ rotulo, classe, acao }) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `btn ${classe || ''}`; b.textContent = rotulo;
    b.addEventListener('click', () => { $('#modal').classList.add('oculto'); if (acao) acao(); });
    caixa.append(b);
  });
  $('#modal').classList.remove('oculto');
}
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') e.target.classList.add('oculto'); });

/* ---------- navegação ---------- */
function mostrarVisao(nova) {
  visao = nova;
  document.querySelectorAll('[data-visao]').forEach((b) => b.classList.toggle('ativo', b.dataset.visao === nova));
  ['lista', 'compras', 'comparativo', 'config'].forEach((v) => {
    $(`#visao-${v}`).classList.toggle('oculto', v !== nova);
  });
  if (nova === 'lista') renderLista();
  if (nova === 'compras') renderCompras();
  if (nova === 'comparativo') renderComparativo();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll('[data-visao]').forEach((b) => b.addEventListener('click', () => mostrarVisao(b.dataset.visao)));
$('#btn-config').addEventListener('click', () => mostrarVisao('config'));

/* ---------- lista ---------- */
function renderLista() {
  const pendentes = itens.filter((i) => !i.comprado).length;
  $('#qtd-lista').textContent = pendentes ? `(${pendentes})` : '';
  $('#lista-status').textContent = itens.length
    ? `${pendentes} item(ns) pra comprar · ${itens.length - pendentes} já no carrinho`
    : '';
  $('#lista-vazia').classList.toggle('oculto', itens.length > 0);
  const ul = $('#lista-itens');
  ul.innerHTML = '';
  [...itens].sort((a, b) => Number(a.comprado) - Number(b.comprado)).forEach((item) => {
    const li = document.createElement('li');
    li.className = `item${item.comprado ? ' comprado' : ''}`;
    const check = document.createElement('button');
    check.type = 'button'; check.className = 'check'; check.textContent = item.comprado ? '✓' : '';
    check.setAttribute('aria-label', item.comprado ? 'Desmarcar' : 'Marcar como comprado');
    check.addEventListener('click', () => alternarComprado(item));
    const info = document.createElement('div');
    info.className = 'info';
    const nomeEl = document.createElement('strong');
    nomeEl.textContent = item.nome;
    info.append(nomeEl);
    const detalhe = [item.qtd, item.obs].filter(Boolean).join(' · ');
    if (detalhe) { const s = document.createElement('small'); s.textContent = detalhe; info.append(s); }
    const remover = document.createElement('button');
    remover.type = 'button'; remover.className = 'remover'; remover.textContent = '✕';
    remover.setAttribute('aria-label', `Remover ${item.nome}`);
    remover.addEventListener('click', () => { itens = itens.filter((i) => i.id !== item.id); persistir(); renderLista(); });
    li.append(check, info, remover);
    ul.append(li);
  });
}
function alternarComprado(item) {
  item.comprado = !item.comprado;
  persistir(); renderLista();
  if (item.comprado) {
    mostrarModal('Comprado! 🛒', `Quer registrar o preço de “${item.nome}” pro comparativo? Leva 10 segundos.`, [
      { rotulo: 'Agora não' },
      { rotulo: 'Registrar preço', classe: 'principal', acao: () => abrirFormCompra(null, item.nome) },
    ]);
  }
}
$('#form-item').addEventListener('submit', (e) => {
  e.preventDefault();
  const nomeItem = $('#item-nome').value.trim();
  if (!nomeItem) return;
  itens.push({ id: `item-${Date.now()}`, nome: nomeItem, qtd: $('#item-qtd').value.trim(), obs: $('#item-obs').value.trim(), comprado: false });
  e.target.reset();
  persistir(); renderLista();
  $('#item-nome').focus();
});
$('#btn-limpar').addEventListener('click', () => {
  if (!itens.some((i) => i.comprado)) return;
  mostrarModal('Limpar comprados?', 'Os itens marcados saem da lista. O histórico de preços continua guardado.', [
    { rotulo: 'Cancelar' },
    { rotulo: 'Limpar', classe: 'principal', acao: () => { itens = itens.filter((i) => !i.comprado); persistir(); renderLista(); } },
  ]);
});

/* compartilhar / copiar */
function codificarLista() {
  const dados = itens.filter((i) => !i.comprado).map((i) => ({ n: i.nome, q: i.qtd, o: i.obs }));
  const json = JSON.stringify(dados);
  return btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodificarLista(codigo) {
  const b64 = codigo.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
$('#btn-compartilhar').addEventListener('click', async () => {
  if (!itens.some((i) => !i.comprado)) { mostrarModal('Lista vazia', 'Adicione itens antes de compartilhar.', [{ rotulo: 'Entendi', classe: 'principal' }]); return; }
  const link = `${location.origin}${location.pathname}?lista=${codificarLista()}`;
  if (navigator.share) { try { await navigator.share({ title: 'Mercado em Família', url: link }); return; } catch { /* caiu pro copiar */ } }
  try { await navigator.clipboard.writeText(link); mostrarModal('Link copiado! 🔗', 'Manda pra família: quem abrir pode salvar os itens na lista dele.', [{ rotulo: 'Beleza', classe: 'principal' }]); }
  catch { mostrarModal('Copie o link', link, [{ rotulo: 'Fechar', classe: 'principal' }]); }
});
$('#btn-copiar').addEventListener('click', async () => {
  const pendentes = itens.filter((i) => !i.comprado);
  if (!pendentes.length) { mostrarModal('Lista vazia', 'Nada pendente pra copiar.', [{ rotulo: 'Entendi', classe: 'principal' }]); return; }
  const texto = `🛒 Lista de compras\n${pendentes.map((i) => `• ${i.nome}${i.qtd ? ` (${i.qtd})` : ''}${i.obs ? ` — ${i.obs}` : ''}`).join('\n')}`;
  try { await navigator.clipboard.writeText(texto); mostrarModal('Copiado! 📋', 'Cola no WhatsApp da família.', [{ rotulo: 'Beleza', classe: 'principal' }]); }
  catch { mostrarModal('Copie a lista', texto, [{ rotulo: 'Fechar', classe: 'principal' }]); }
});
function verificarListaRecebida() {
  const codigo = new URLSearchParams(location.search).get('lista');
  if (!codigo) return;
  history.replaceState(null, '', location.pathname);
  let recebidos;
  try { recebidos = decodificarLista(codigo); } catch { return; }
  if (!Array.isArray(recebidos) || !recebidos.length) return;
  const limpos = recebidos.slice(0, 200)
    .filter((i) => i && typeof i.n === 'string' && i.n.trim())
    .map((i) => ({ id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, nome: i.n.trim().slice(0, 60), qtd: String(i.q || '').slice(0, 20), obs: String(i.o || '').slice(0, 60), comprado: false }));
  if (!limpos.length) return;
  mostrarModal('🎁 Lista recebida', `${limpos.length} item(ns) chegaram pelo link. Quer juntar com a sua lista ou substituir?`, [
    { rotulo: 'Ignorar' },
    { rotulo: 'Substituir a minha', acao: () => { itens = limpos; persistir(); renderLista(); } },
    { rotulo: 'Juntar com a minha', classe: 'principal', acao: () => { itens = [...itens, ...limpos]; persistir(); renderLista(); } },
  ]);
}

/* ---------- compras / histórico ---------- */
function abrirFormCompra(compra = null, produtoPreenchido = '') {
  compraEditandoId = compra?.id || null;
  $('#mc-titulo').textContent = compra ? 'Editar compra' : 'Registrar compra';
  $('#mc-produto').value = compra?.produto || produtoPreenchido;
  $('#mc-marca').value = compra?.marca || '';
  $('#mc-qtd').value = compra?.qtd ?? 1;
  $('#mc-unidade').value = compra?.unidade || 'un';
  $('#mc-preco').value = compra?.preco ?? '';
  $('#mc-mercado').value = compra?.mercado || '';
  $('#mc-data').value = compra?.data || hojeISO();
  $('#mc-erro').textContent = '';
  $('#mc-excluir').classList.toggle('oculto', !compra);
  $('#mc-foto-previa').classList.add('oculto');
  $('#mc-foto').value = '';
  $('#modal-compra').classList.remove('oculto');
}
$('#btn-nova-compra').addEventListener('click', () => abrirFormCompra());
$('#mc-cancelar').addEventListener('click', () => $('#modal-compra').classList.add('oculto'));
$('#modal-compra').addEventListener('click', (e) => { if (e.target.id === 'modal-compra') e.target.classList.add('oculto'); });
$('#mc-foto-btn').addEventListener('click', () => $('#mc-foto').click());
$('#mc-foto').addEventListener('change', (e) => {
  const arquivo = e.target.files?.[0];
  if (!arquivo) return;
  const previa = $('#mc-foto-previa');
  previa.src = URL.createObjectURL(arquivo);
  previa.classList.remove('oculto');
});
$('#mc-salvar').addEventListener('click', () => {
  const produto = $('#mc-produto').value.trim();
  const preco = Number(String($('#mc-preco').value).replace(',', '.'));
  const qtd = Number(String($('#mc-qtd').value).replace(',', '.')) || 1;
  if (!produto || !(preco > 0)) { $('#mc-erro').textContent = 'Preencha o produto e um preço válido.'; return; }
  const dados = {
    produto, marca: $('#mc-marca').value.trim(), qtd, unidade: $('#mc-unidade').value,
    preco, mercado: $('#mc-mercado').value.trim(), data: $('#mc-data').value || hojeISO(),
  };
  if (compraEditandoId) Object.assign(compras.find((c) => c.id === compraEditandoId), dados);
  else compras.push({ id: `compra-${Date.now()}`, ...dados });
  $('#modal-compra').classList.add('oculto');
  persistir();
  mostrarVisao(visao === 'lista' ? 'compras' : visao);
});
$('#mc-excluir').addEventListener('click', () => {
  $('#modal-compra').classList.add('oculto');
  mostrarModal('Excluir registro?', 'Ele sai do histórico e do comparativo.', [
    { rotulo: 'Cancelar' },
    { rotulo: 'Excluir', classe: 'principal', acao: () => { compras = compras.filter((c) => c.id !== compraEditandoId); persistir(); renderCompras(); } },
  ]);
});
function renderCompras() {
  $('#compras-vazio').classList.toggle('oculto', compras.length > 0);
  const caixa = $('#historico');
  caixa.innerHTML = '';
  const porMes = new Map();
  [...compras].sort((a, b) => b.data.localeCompare(a.data)).forEach((c) => {
    const chave = c.data.slice(0, 7);
    if (!porMes.has(chave)) porMes.set(chave, []);
    porMes.get(chave).push(c);
  });
  porMes.forEach((listaMes, chave) => {
    const total = listaMes.reduce((soma, c) => soma + c.preco * c.qtd, 0);
    const cab = document.createElement('div');
    cab.className = 'mes-titulo';
    const h = document.createElement('h3'); h.textContent = nomeMes(chave);
    const t = document.createElement('span'); t.textContent = dinheiro(total);
    cab.append(h, t);
    const ul = document.createElement('ul');
    ul.className = 'lista';
    listaMes.forEach((c) => {
      const li = document.createElement('li');
      const botao = document.createElement('button');
      botao.type = 'button'; botao.className = 'item compra';
      const info = document.createElement('div'); info.className = 'info';
      const nomeEl = document.createElement('strong');
      nomeEl.textContent = c.marca ? `${c.produto} · ${c.marca}` : c.produto;
      const detalhe = document.createElement('small');
      detalhe.textContent = [`${c.qtd} ${c.unidade}`, formatarData(c.data), c.mercado].filter(Boolean).join(' · ');
      info.append(nomeEl, detalhe);
      const pilula = document.createElement('span');
      pilula.className = 'pilula'; pilula.textContent = dinheiro(c.preco);
      botao.append(info, pilula);
      botao.addEventListener('click', () => abrirFormCompra(c));
      li.append(botao);
      ul.append(li);
    });
    caixa.append(cab, ul);
  });
}

/* ---------- comparativo ---------- */
function agruparProdutos() {
  const grupos = new Map();
  compras.forEach((c) => {
    const chave = `${normalizar(c.produto)}|${normalizar(c.marca)}|${c.unidade}`;
    if (!grupos.has(chave)) grupos.set(chave, { chave, produto: c.produto, marca: c.marca, unidade: c.unidade, registros: [] });
    grupos.get(chave).registros.push(c);
  });
  grupos.forEach((g) => g.registros.sort((a, b) => a.data.localeCompare(b.data)));
  return [...grupos.values()];
}
function variacaoPercentual(atual, anterior) {
  if (!anterior) return null;
  return ((atual - anterior) / anterior) * 100;
}
function renderComparativo() {
  const grupos = agruparProdutos()
    .map((g) => {
      const atual = g.registros[g.registros.length - 1];
      const anterior = g.registros[g.registros.length - 2] || null;
      return { ...g, atual, anterior, variacao: anterior ? variacaoPercentual(atual.preco, anterior.preco) : null };
    })
    .sort((a, b) => (b.variacao ?? -Infinity) - (a.variacao ?? -Infinity));
  $('#comparativo-vazio').classList.toggle('oculto', grupos.some((g) => g.anterior));
  const ul = $('#lista-comparativo');
  ul.innerHTML = '';
  grupos.forEach((g) => {
    const li = document.createElement('li');
    li.className = 'item comp-item';
    const info = document.createElement('div'); info.className = 'info';
    const nomeEl = document.createElement('strong');
    nomeEl.textContent = g.marca ? `${g.produto} · ${g.marca}` : g.produto;
    const detalhe = document.createElement('small');
    detalhe.textContent = g.anterior
      ? `${dinheiro(g.anterior.preco)} → ${dinheiro(g.atual.preco)} por ${g.unidade} · ${formatarData(g.atual.data)}`
      : `${dinheiro(g.atual.preco)} por ${g.unidade} · primeiro registro`;
    info.append(nomeEl, detalhe);
    li.append(info);
    if (g.variacao !== null) {
      const varEl = document.createElement('span');
      const v = g.variacao;
      varEl.className = v > 0.05 ? 'var-alta' : v < -0.05 ? 'var-baixa' : 'var-igual';
      varEl.textContent = `${v > 0.05 ? '↑' : v < -0.05 ? '↓' : '='} ${Math.abs(v).toFixed(1).replace('.', ',')}%`;
      li.append(varEl);
    }
    li.addEventListener('click', () => {
      comparativoAberto = comparativoAberto === g.chave ? null : g.chave;
      renderComparativo();
    });
    if (comparativoAberto === g.chave) {
      const porMes = new Map();
      g.registros.forEach((r) => porMes.set(r.data.slice(0, 7), r.preco)); // último preço do mês
      const caixa = document.createElement('div');
      caixa.className = 'historico-meses';
      [...porMes.entries()].sort().forEach(([chave, preco]) => {
        const linha = document.createElement('div');
        const mes = document.createElement('span'); mes.textContent = nomeMes(chave);
        const valor = document.createElement('span'); valor.textContent = dinheiro(preco);
        linha.append(mes, valor);
        caixa.append(linha);
      });
      li.append(caixa);
    }
    ul.append(li);
  });
}

/* ---------- configurações ---------- */
function aplicarConfig() {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]').content = tema === 'claro' ? '#f4fbef' : '#0b1f14';
  $('#titulo').textContent = 'Mercado em Família';
  $('#subtitulo').textContent = nome ? `lista de ${nome} · preços sob controle` : 'mercado da família · preços sob controle';
  $('#cfg-nome').value = nome;
  $('#cfg-tema').value = tema;
}
$('#cfg-nome').addEventListener('input', (e) => { nome = e.target.value.trim(); persistir(); aplicarConfig(); });
$('#cfg-tema').addEventListener('change', (e) => { tema = e.target.value; persistir(); aplicarConfig(); });

/* ---------- início / atualização automática ---------- */
aplicarConfig();
renderLista();
verificarListaRecebida();
if ('serviceWorker' in navigator) {
  const tinhaControlador = !!navigator.serviceWorker.controller;
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaControlador || recarregando) return;
    recarregando = true;
    window.location.reload();
  });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));
}
