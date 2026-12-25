'use strict';
const $ = (s) => document.querySelector(s);
const ler = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };
const salvar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));

let itensAntigos = ler('compras:lista', []);
let listas = ler('compras:listas', null);
let itens = []; // itens da lista aberta (referência pro array dentro de listas)
let listaAbertaId = null;
let listaEditandoId = null;
let compras = ler('compras:historico', []);
let nome = ler('compras:nome', '');
/* Mercados que a família usa (lista inicial do Thiago, 25/12/2026).
   Ele pode adicionar/editar/remover na tela de mercados; a lista fica salva
   neste aparelho. O último mercado usado fica pré-selecionado no próximo registro. */
const MERCADOS_PADRAO = ['Barbosa', 'Flamengo', 'Vencidinho', 'Carrefour', 'Assaí', 'Atacadão', 'Pão de Açúcar', 'Dia', 'Extra'];
let mercados = ler('compras:mercados', null);
if (!Array.isArray(mercados) || !mercados.length) mercados = [...MERCADOS_PADRAO];
mercados = [...new Set(mercados.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim()))];
let ultimoMercado = ler('compras:ultimo-mercado', '');
if (!mercados.includes(ultimoMercado)) {
  const ultimoRegistro = [...compras].reverse().find((c) => mercados.includes(c.mercado));
  ultimoMercado = ultimoRegistro ? ultimoRegistro.mercado : '';
}
let tema = ler('compras:tema', 'feira');
let visao = 'lista';
let compraEditandoId = null;
let vinculoItem = null; // { listaId, itemId } quando o preço vem de um item da lista
let comparativoAberto = null;

const dinheiro = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const normalizar = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const formatarData = (iso) => { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; };
const nomeMes = (chave) => {
  const [a, m] = chave.split('-');
  return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};
const formatarNumero = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
/* Quantidade comprada é uma coisa; tamanho de cada embalagem é outra.
   Ex.: 2 sacos de arroz de 5 kg -> qtd 2, tamanho 5 kg.
   Registros antigos (qtd + unidade) são convertidos na leitura:
   unidade kg/g/L/ml vira o tamanho de 1 embalagem; un/pacote vira a quantidade. */
function dadosCompra(c) {
  if (c.tamanho !== undefined) {
    return { qtd: Number(c.qtd) || 1, tamanho: c.tamanho ? Number(c.tamanho) : null, tamanhoUnidade: c.tamanhoUnidade || 'kg' };
  }
  if (['kg', 'g', 'L', 'ml'].includes(c.unidade)) {
    return { qtd: 1, tamanho: Number(c.qtd) || null, tamanhoUnidade: c.unidade };
  }
  return { qtd: Number(c.qtd) || 1, tamanho: null, tamanhoUnidade: 'kg' };
}
const rotuloTamanho = (d) => (d.tamanho ? `${formatarNumero(d.tamanho)} ${d.tamanhoUnidade}` : '');
function precoNormalizado(preco, d) {
  if (!d.tamanho) return '';
  const fatores = { kg: [1, 'kg'], g: [0.001, 'kg'], L: [1, 'L'], ml: [0.001, 'L'] };
  const f = fatores[d.tamanhoUnidade];
  if (!f) return '';
  return `${dinheiro(preco / (d.tamanho * f[0]))}/${f[1]}`;
}

/* Listas separadas por mês (pedido do Thiago, 25/12/2026): a tela inicial
   mostra as listas (Dezembro 2026, Janeiro 2027...), tocar abre uma.
   A lista única antiga migra pra lista do mês atual, sem perder nada. */
function nomeMesAno(data) {
  const texto = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return texto.charAt(0).toUpperCase() + texto.slice(1).replace(' de ', ' ');
}
function listaAtual() { return listas.find((l) => l.id === listaAbertaId) || null; }
if (!Array.isArray(listas)) {
  listas = [{
    id: `lista-${Date.now()}`, nome: nomeMesAno(new Date()), criadaEm: Date.now(),
    itens: Array.isArray(itensAntigos) ? itensAntigos : [],
  }];
}
listas = listas.filter((l) => l && typeof l.nome === 'string')
  .map((l) => ({ id: l.id || `lista-${Math.random().toString(36).slice(2, 9)}`, nome: l.nome, criadaEm: l.criadaEm || 0, itens: Array.isArray(l.itens) ? l.itens : [] }));
function sugestaoNomeLista() {
  const data = new Date();
  for (let i = 0; i < 24; i += 1) {
    const nome = nomeMesAno(data);
    if (!listas.some((l) => normalizar(l.nome) === normalizar(nome))) return nome;
    data.setMonth(data.getMonth() + 1);
  }
  return nomeMesAno(new Date());
}

function persistir() {
  const atual = listaAtual();
  if (atual) atual.itens = itens;
  salvar('compras:listas', listas);
  salvar('compras:lista', atual ? itens : (listas[0]?.itens || []));
  salvar('compras:historico', compras);
  salvar('compras:nome', nome);
  salvar('compras:ultimo-mercado', ultimoMercado);
  salvar('compras:mercados', mercados);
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

/* ---------- listas por mês ---------- */
function abrirLista(id) {
  const lista = listas.find((l) => l.id === id);
  if (!lista) return;
  listaAbertaId = id;
  itens = lista.itens;
  renderLista();
  window.scrollTo({ top: 0 });
}
function fecharLista() {
  listaAbertaId = null;
  itens = [];
  renderLista();
  window.scrollTo({ top: 0 });
}
$('#btn-voltar-listas').addEventListener('click', fecharLista);
function renderIndiceListas() {
  const ordenadas = [...listas].sort((a, b) => b.criadaEm - a.criadaEm);
  const maisRecente = ordenadas[0];
  const pendentesRecente = maisRecente ? maisRecente.itens.filter((i) => !i.comprado).length : 0;
  $('#qtd-lista').textContent = pendentesRecente ? `(${pendentesRecente})` : '';
  $('#listas-vazio').classList.toggle('oculto', listas.length > 0);
  const ul = $('#lista-de-listas');
  ul.innerHTML = '';
  ordenadas.forEach((lista) => {
    const pendentes = lista.itens.filter((i) => !i.comprado).length;
    const comprados = lista.itens.length - pendentes;
    const li = document.createElement('li');
    li.className = 'item';
    const abrir = document.createElement('button');
    abrir.type = 'button'; abrir.className = 'lista-card';
    const nomeEl = document.createElement('strong'); nomeEl.textContent = lista.nome;
    const detalhe = document.createElement('small');
    detalhe.textContent = lista.itens.length
      ? `${pendentes} pra comprar · ${comprados} comprado(s)`
      : 'lista vazia';
    abrir.append(nomeEl, detalhe);
    abrir.addEventListener('click', () => abrirLista(lista.id));
    const editar = document.createElement('button');
    editar.type = 'button'; editar.className = 'remover'; editar.textContent = '✏️';
    editar.setAttribute('aria-label', `Renomear ${lista.nome}`);
    editar.addEventListener('click', () => abrirFormLista(lista));
    const excluir = document.createElement('button');
    excluir.type = 'button'; excluir.className = 'remover'; excluir.textContent = '🗑️';
    excluir.setAttribute('aria-label', `Excluir ${lista.nome}`);
    excluir.addEventListener('click', () => {
      mostrarModal(`Excluir “${lista.nome}”?`, 'A lista e os itens dela saem do aparelho. O histórico de preços do comparativo continua guardado.', [
        { rotulo: 'Cancelar' },
        { rotulo: 'Excluir', classe: 'principal', acao: () => {
          listas = listas.filter((l) => l.id !== lista.id);
          if (listaAbertaId === lista.id) { listaAbertaId = null; itens = []; }
          persistir(); renderLista();
        } },
      ]);
    });
    li.append(abrir, editar, excluir);
    ul.append(li);
  });
}
function abrirFormLista(lista = null) {
  listaEditandoId = lista?.id || null;
  $('#ml-titulo').textContent = lista ? 'Renomear lista' : 'Nova lista';
  $('#ml-nome').value = lista ? lista.nome : sugestaoNomeLista();
  $('#ml-erro').textContent = '';
  $('#modal-lista').classList.remove('oculto');
  $('#ml-nome').focus();
  $('#ml-nome').select?.();
}
$('#btn-nova-lista').addEventListener('click', () => abrirFormLista());
$('#ml-cancelar').addEventListener('click', () => $('#modal-lista').classList.add('oculto'));
$('#modal-lista').addEventListener('click', (e) => { if (e.target.id === 'modal-lista') e.target.classList.add('oculto'); });
$('#ml-nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#ml-salvar').click(); } });
$('#ml-salvar').addEventListener('click', () => {
  const nomeLista = $('#ml-nome').value.trim();
  if (!nomeLista) { $('#ml-erro').textContent = 'Escreva o nome da lista (ex.: Janeiro 2027).'; return; }
  if (listas.some((l) => l.id !== listaEditandoId && normalizar(l.nome) === normalizar(nomeLista))) {
    $('#ml-erro').textContent = 'Já existe uma lista com esse nome.'; return;
  }
  $('#modal-lista').classList.add('oculto');
  if (listaEditandoId) {
    const lista = listas.find((l) => l.id === listaEditandoId);
    if (lista) lista.nome = nomeLista;
    persistir(); renderLista();
  } else {
    const nova = { id: `lista-${Date.now()}`, nome: nomeLista, criadaEm: Date.now(), itens: [] };
    listas.push(nova);
    persistir();
    abrirLista(nova.id);
    $('#item-nome').focus();
  }
});
function renderLista() {
  const atual = listaAtual();
  $('#listas-indice').classList.toggle('oculto', !!atual);
  $('#lista-aberta').classList.toggle('oculto', !atual);
  if (!atual) { renderIndiceListas(); return; }
  $('#lista-aberta-nome').textContent = atual.nome;
  const pendentes = itens.filter((i) => !i.comprado).length;
  $('#qtd-lista').textContent = pendentes ? `(${pendentes})` : '';
  $('#lista-status').textContent = itens.length
    ? `${pendentes} item(ns) pra comprar · ${itens.length - pendentes} já no carrinho`
    : '';
  $('#lista-vazia').classList.toggle('oculto', itens.length > 0);
  const ul = $('#lista-itens');
  ul.innerHTML = '';
  [...itens].sort((a, b) => Number(a.comprado) - Number(b.comprado)
    || a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })).forEach((item) => {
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
    const detalhe = [item.qtd && `qtd ${item.qtd}`, item.tamanho, item.obs].filter(Boolean).join(' · ');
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
  if (item.comprado && !item.compraId) {
    mostrarModal('Comprado! 🛒', `Quer registrar o preço de “${item.nome}” pro comparativo? Se estiver com pressa, toca em “Agora não”: ele fica em laranja na aba Compras, esperando o preço da nota fiscal.`, [
      { rotulo: 'Agora não' },
      { rotulo: 'Registrar preço', classe: 'principal', acao: () => abrirFormCompra(null, item.nome, item, listaAtual()?.id) },
    ]);
  }
}
$('#form-item').addEventListener('submit', (e) => {
  e.preventDefault();
  const nomeItem = $('#item-nome').value.trim();
  if (!nomeItem || !listaAtual()) return;
  itens.push({ id: `item-${Date.now()}`, nome: nomeItem, qtd: $('#item-qtd').value.trim(), tamanho: $('#item-tamanho').value.trim(), obs: $('#item-obs').value.trim(), comprado: false });
  e.target.reset();
  persistir(); renderLista();
  $('#item-nome').focus();
});
$('#btn-limpar').addEventListener('click', () => {
  if (!itens.some((i) => i.comprado)) return;
  mostrarModal('Limpar comprados?', 'Os itens marcados saem da lista — inclusive os que estão sem preço, que aí não dá mais pra completar. O histórico de preços continua guardado.', [
    { rotulo: 'Cancelar' },
    { rotulo: 'Limpar', classe: 'principal', acao: () => { itens = itens.filter((i) => !i.comprado); persistir(); renderLista(); } },
  ]);
});

/* ---------- voz: adicionar ou ticar falando (Thiago, 25/12/2026) ----------
   "adiciona café" / "preciso de leite" -> entra na lista
   "comprei arroz" / "peguei café"     -> tica como comprado (fica laranja
   na aba Compras esperando o preço) ou entra já comprado se não estava.
   Vários de uma vez: "comprei arroz, café e feijão".
   Quantidade/tamanho: "comprei dois sacos de arroz de cinco quilos". */
const NUMEROS_VOZ = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
function numeroVoz(token) {
  if (!token) return null;
  const limpo = normalizar(token).replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(limpo)) return Number(limpo);
  return NUMEROS_VOZ[limpo] ?? null;
}
function interpretarTrechoVoz(trecho, acaoPadrao) {
  let texto = ` ${String(trecho).toLowerCase()} `;
  let acao = acaoPadrao;
  if (/\b(comprei|compramos|peguei|já comprei)\b/.test(texto)) acao = 'comprado';
  else if (/\b(adiciona|adicionar|coloca|colocar|põe|poe|preciso|precisa|falta|comprar)\b/.test(texto)) acao = 'adicionar';
  texto = texto.replace(/\b(comprei|compramos|peguei|já|adiciona|adicionar|coloca|colocar|põe|poe|preciso|precisa|falta|comprar|na lista|por favor)\b/g, ' ');
  // tamanho: "de cinco quilos", "500 gramas", "2 litros", "900 ml"
  let tamanho = '';
  const tam = texto.match(/\b(?:de\s+)?(\d+(?:[.,]\d+)?|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)\s*(kg|quilos?|g|gramas?|l|litros?|ml)\b/);
  if (tam) {
    const valor = numeroVoz(tam[1]);
    const unidade = { kg: 'kg', quilo: 'kg', quilos: 'kg', g: 'g', grama: 'g', gramas: 'g', l: 'L', litro: 'L', litros: 'L', ml: 'ml' }[tam[2]];
    if (valor) tamanho = `${formatarNumero(valor)} ${unidade}`;
    texto = texto.replace(tam[0], ' ');
  }
  // quantidade no começo: "dois sacos de arroz", "3 caixas de leite"
  let qtd = '';
  const q = texto.trim().match(/^(\d+(?:[.,]\d+)?|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+(sacos?|pacotes?|caixas?|garrafas?|latas?|unidades?|dúzias?|duzias?)?\s*(?:de\s+)?/);
  if (q && numeroVoz(q[1])) {
    qtd = String(numeroVoz(q[1]));
    texto = ` ${texto.trim().slice(q[0].length)} `;
  }
  const nome = texto.replace(/\s+/g, ' ').trim().replace(/^de\s+/, '');
  if (!nome) return null;
  return { acao, nome: nome.charAt(0).toUpperCase() + nome.slice(1), qtd, tamanho };
}
function interpretarComandoVoz(fala) {
  const trechos = String(fala || '').split(/[,;]|\s+e\s+/i).map((t) => t.trim()).filter(Boolean);
  const comandos = [];
  let acaoAtual = 'adicionar';
  trechos.forEach((trecho) => {
    const comando = interpretarTrechoVoz(trecho, acaoAtual);
    if (comando) { comandos.push(comando); acaoAtual = comando.acao; }
  });
  return comandos;
}
function executarComandosVoz(comandos) {
  const feitos = [];
  comandos.forEach((comando) => {
    const existente = itens.find((i) => normalizar(i.nome) === normalizar(comando.nome))
      || itens.find((i) => !i.comprado && (normalizar(i.nome).includes(normalizar(comando.nome)) || normalizar(comando.nome).includes(normalizar(i.nome))));
    if (comando.acao === 'comprado') {
      if (existente) {
        if (!existente.comprado) { existente.comprado = true; feitos.push(`✓ ${existente.nome} ticado como comprado`); }
        else feitos.push(`${existente.nome} já estava comprado`);
      } else {
        itens.push({ id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, nome: comando.nome, qtd: comando.qtd, tamanho: comando.tamanho, obs: '', comprado: true });
        feitos.push(`✓ ${comando.nome} entrou já comprado`);
      }
    } else if (existente && !existente.comprado) {
      feitos.push(`${existente.nome} já estava na lista`);
    } else {
      itens.push({ id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, nome: comando.nome, qtd: comando.qtd, tamanho: comando.tamanho, obs: '', comprado: false });
      feitos.push(`＋ ${comando.nome} na lista`);
    }
  });
  persistir(); renderLista();
  if (feitos.length) $('#lista-status').textContent = `🎤 ${feitos.join(' · ')}`;
  return feitos;
}
$('#btn-voz').addEventListener('click', () => {
  if (!listaAtual()) return;
  const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Reconhecimento) {
    mostrarModal('Voz não disponível aqui 🎤', 'Este navegador não reconhece voz. Abre o app no Chrome do celular, que lá funciona.', [{ rotulo: 'Entendi', classe: 'principal' }]);
    return;
  }
  const botao = $('#btn-voz');
  const reconhecimento = new Reconhecimento();
  reconhecimento.lang = 'pt-BR';
  reconhecimento.interimResults = false;
  reconhecimento.maxAlternatives = 1;
  botao.textContent = '🔴 Ouvindo…';
  botao.classList.add('ouvindo');
  botao.disabled = true;
  const encerrar = () => { botao.textContent = '🎤 Falar'; botao.classList.remove('ouvindo'); botao.disabled = false; };
  reconhecimento.onresult = (evento) => {
    const fala = evento.results[0][0].transcript;
    const comandos = interpretarComandoVoz(fala);
    if (!comandos.length) {
      mostrarModal('Não entendi 🎤', `Ouvi “${fala}”. Tenta falar assim: “adiciona café” ou “comprei arroz”.`, [{ rotulo: 'Beleza', classe: 'principal' }]);
      return;
    }
    executarComandosVoz(comandos);
  };
  reconhecimento.onerror = (evento) => {
    encerrar();
    if (evento.error === 'not-allowed' || evento.error === 'service-not-allowed') {
      mostrarModal('Microfone bloqueado 🎤', 'Permite o microfone pro site nas configurações do navegador e tenta de novo.', [{ rotulo: 'Entendi', classe: 'principal' }]);
    } else if (evento.error !== 'aborted') {
      mostrarModal('Não consegui ouvir 🎤', 'Tenta de novo, falando perto do celular: “comprei arroz”.', [{ rotulo: 'Beleza', classe: 'principal' }]);
    }
  };
  reconhecimento.onend = encerrar;
  try { reconhecimento.start(); } catch { encerrar(); }
});

/* compartilhar / copiar */
function codificarLista() {
  const dados = {
    nome: listaAtual()?.nome || '',
    itens: itens.filter((i) => !i.comprado).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })).map((i) => ({ n: i.nome, q: i.qtd, t: i.tamanho || '', o: i.obs })),
  };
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
  if (navigator.share) { try { await navigator.share({ title: `Mercado em Família — ${listaAtual()?.nome || 'lista'}`, url: link }); return; } catch { /* caiu pro copiar */ } }
  try { await navigator.clipboard.writeText(link); mostrarModal('Link copiado! 🔗', 'Manda pra família: quem abrir pode salvar os itens na lista dele.', [{ rotulo: 'Beleza', classe: 'principal' }]); }
  catch { mostrarModal('Copie o link', link, [{ rotulo: 'Fechar', classe: 'principal' }]); }
});
$('#btn-copiar').addEventListener('click', async () => {
  const pendentes = itens.filter((i) => !i.comprado).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
  if (!pendentes.length) { mostrarModal('Lista vazia', 'Nada pendente pra copiar.', [{ rotulo: 'Entendi', classe: 'principal' }]); return; }
  const texto = `🛒 ${listaAtual()?.nome || 'Lista de compras'}\n${pendentes.map((i) => `• ${i.nome}${[i.qtd && `qtd ${i.qtd}`, i.tamanho].filter(Boolean).length ? ` (${[i.qtd && `qtd ${i.qtd}`, i.tamanho].filter(Boolean).join(' · ')})` : ''}${i.obs ? ` — ${i.obs}` : ''}`).join('\n')}`;
  try { await navigator.clipboard.writeText(texto); mostrarModal('Copiado! 📋', 'Cola no WhatsApp da família.', [{ rotulo: 'Beleza', classe: 'principal' }]); }
  catch { mostrarModal('Copie a lista', texto, [{ rotulo: 'Fechar', classe: 'principal' }]); }
});
function verificarListaRecebida() {
  const codigo = new URLSearchParams(location.search).get('lista');
  if (!codigo) return;
  history.replaceState(null, '', location.pathname);
  let recebido;
  try { recebido = decodificarLista(codigo); } catch { return; }
  const recebidos = Array.isArray(recebido) ? recebido : recebido?.itens;
  if (!Array.isArray(recebidos) || !recebidos.length) return;
  const nomeRecebido = (!Array.isArray(recebido) && typeof recebido.nome === 'string' && recebido.nome.trim())
    ? recebido.nome.trim().slice(0, 40) : nomeMesAno(new Date());
  const limpos = recebidos.slice(0, 200)
    .filter((i) => i && typeof i.n === 'string' && i.n.trim())
    .map((i) => ({ id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, nome: i.n.trim().slice(0, 60), qtd: String(i.q || '').slice(0, 20), tamanho: String(i.t || '').slice(0, 20), obs: String(i.o || '').slice(0, 60), comprado: false }));
  if (!limpos.length) return;
  const existente = listas.find((l) => normalizar(l.nome) === normalizar(nomeRecebido));
  const criarNova = (nome) => {
    const nova = { id: `lista-${Date.now()}`, nome, criadaEm: Date.now(), itens: limpos };
    listas.push(nova); persistir(); abrirLista(nova.id);
  };
  if (existente) {
    let nomeCopia = `${nomeRecebido} (2)`;
    let n = 3;
    while (listas.some((l) => normalizar(l.nome) === normalizar(nomeCopia))) { nomeCopia = `${nomeRecebido} (${n})`; n += 1; }
    mostrarModal('🎁 Lista recebida', `${limpos.length} item(ns) da lista “${nomeRecebido}” chegaram pelo link. Você já tem uma lista com esse nome.`, [
      { rotulo: 'Ignorar' },
      { rotulo: `Criar “${nomeCopia}”`, acao: () => criarNova(nomeCopia) },
      { rotulo: `Juntar em “${existente.nome}”`, classe: 'principal', acao: () => {
        existente.itens = [...existente.itens, ...limpos];
        persistir(); abrirLista(existente.id);
      } },
    ]);
  } else {
    mostrarModal('🎁 Lista recebida', `${limpos.length} item(ns) da lista “${nomeRecebido}” chegaram pelo link. Quer salvar como uma lista nova?`, [
      { rotulo: 'Ignorar' },
      { rotulo: `Criar “${nomeRecebido}”`, classe: 'principal', acao: () => criarNova(nomeRecebido) },
    ]);
  }
}

/* ---------- compras / histórico ---------- */
function popularMercados(selecionado = '') {
  const select = $('#mc-mercado');
  const atual = selecionado || select.value;
  select.innerHTML = '';
  const vazio = document.createElement('option');
  vazio.value = ''; vazio.textContent = 'Selecionar mercado';
  select.append(vazio);
  mercados.forEach((m) => {
    const opcao = document.createElement('option');
    opcao.value = m; opcao.textContent = m;
    select.append(opcao);
  });
  if (atual && !mercados.includes(atual)) {
    const opcao = document.createElement('option');
    opcao.value = atual; opcao.textContent = atual; opcao.dataset.temporaria = '1';
    select.append(opcao);
  }
  select.value = atual || '';
}
function renderListaMercados() {
  const caixa = $('#lista-mercados');
  caixa.innerHTML = '';
  mercados.forEach((mercado) => {
    const linha = document.createElement('div');
    linha.className = 'mercado-linha';
    const campo = document.createElement('input');
    campo.type = 'text'; campo.maxLength = 40; campo.value = mercado;
    campo.setAttribute('aria-label', `Nome do mercado ${mercado}`);
    const salvarBtn = document.createElement('button');
    salvarBtn.type = 'button'; salvarBtn.className = 'btn'; salvarBtn.textContent = 'Salvar';
    salvarBtn.addEventListener('click', () => renomearMercado(mercado, campo.value.trim()));
    const removerBtn = document.createElement('button');
    removerBtn.type = 'button'; removerBtn.className = 'btn perigo'; removerBtn.textContent = '✕';
    removerBtn.setAttribute('aria-label', `Remover ${mercado} da lista`);
    removerBtn.addEventListener('click', () => removerMercado(mercado));
    linha.append(campo, salvarBtn, removerBtn);
    caixa.append(linha);
  });
}
function abrirEditarMercados() {
  $('#mercados-erro').textContent = '';
  $('#novo-mercado').value = '';
  renderListaMercados();
  $('#modal-mercados').classList.remove('oculto');
}
function adicionarMercado() {
  const nomeNovo = $('#novo-mercado').value.trim();
  if (!nomeNovo) { $('#mercados-erro').textContent = 'Escreva o nome do mercado.'; return; }
  const existente = mercados.find((m) => normalizar(m) === normalizar(nomeNovo));
  const mercado = existente || nomeNovo;
  if (!existente) mercados.push(nomeNovo);
  ultimoMercado = mercado;
  persistir(); popularMercados(mercado); renderListaMercados();
  $('#novo-mercado').value = '';
  $('#mercados-erro').textContent = existente ? 'Esse mercado já estava na lista — deixei ele selecionado.' : '';
}
function renomearMercado(antigo, novo) {
  if (!novo || novo === antigo) { renderListaMercados(); return; }
  if (mercados.some((m) => m !== antigo && normalizar(m) === normalizar(novo))) {
    $('#mercados-erro').textContent = 'Já existe um mercado com esse nome na lista.'; return;
  }
  mercados = mercados.map((m) => (m === antigo ? novo : m));
  compras.forEach((c) => { if (c.mercado === antigo) c.mercado = novo; });
  if (ultimoMercado === antigo) ultimoMercado = novo;
  persistir(); popularMercados($('#mc-mercado').value === antigo ? novo : $('#mc-mercado').value);
  renderListaMercados(); renderCompras();
}
function removerMercado(mercado) {
  mercados = mercados.filter((m) => m !== mercado);
  if (ultimoMercado === mercado) ultimoMercado = '';
  persistir();
  popularMercados($('#mc-mercado').value === mercado ? '' : $('#mc-mercado').value);
  renderListaMercados();
}
$('#mc-editar-mercados').addEventListener('click', abrirEditarMercados);
$('#btn-mercados-config').addEventListener('click', abrirEditarMercados);
$('#btn-add-mercado').addEventListener('click', adicionarMercado);
$('#novo-mercado').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionarMercado(); } });
$('#mercados-fechar').addEventListener('click', () => $('#modal-mercados').classList.add('oculto'));
$('#modal-mercados').addEventListener('click', (e) => { if (e.target.id === 'modal-mercados') e.target.classList.add('oculto'); });
function definirMercadoForm(valor) {
  // registro antigo com mercado fora da lista: popularMercados mantém o valor
  // como opção temporária, pra não apagar na edição
  popularMercados(valor || '');
}
$('#mc-mercado').addEventListener('change', (e) => {
  if (mercados.includes(e.target.value)) { ultimoMercado = e.target.value; persistir(); }
});
function abrirFormCompra(compra = null, produtoPreenchido = '', itemLista = null, listaId = null) {
  compraEditandoId = compra?.id || null;
  vinculoItem = (!compra && itemLista) ? { listaId: listaId || listaAtual()?.id, itemId: itemLista.id } : null;
  const d = compra ? dadosCompra(compra) : null;
  $('#mc-titulo').textContent = compra ? 'Editar compra' : 'Registrar compra';
  $('#mc-produto').value = compra?.produto || produtoPreenchido;
  $('#mc-marca').value = compra?.marca || '';
  // vindo da lista: aproveita quantidade e tamanho escritos lá (ex.: "2" e "5 kg")
  const qtdLista = itemLista ? Number(String(itemLista.qtd || '').replace(',', '.').match(/[\d.]+/)?.[0]) : NaN;
  const tamLista = itemLista ? String(itemLista.tamanho || '').match(/([\d.,]+)\s*(kg|g|L|ml|un)?/i) : null;
  $('#mc-qtd').value = d ? d.qtd : (qtdLista > 0 ? qtdLista : 1);
  $('#mc-tamanho').value = d ? (d.tamanho ?? '') : (tamLista ? tamLista[1].replace(',', '.') : '');
  const unidadeLista = tamLista?.[2] ? (tamLista[2].toLowerCase() === 'l' ? 'L' : tamLista[2].toLowerCase()) : 'kg';
  $('#mc-tamanho-unidade').value = d ? d.tamanhoUnidade : unidadeLista;
  $('#mc-preco').value = compra?.preco ?? '';
  definirMercadoForm(compra ? (compra.mercado || '') : ultimoMercado);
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
  const tamanhoBruto = $('#mc-tamanho').value.trim();
  const tamanho = tamanhoBruto ? Number(tamanhoBruto.replace(',', '.')) : null;
  if (!produto || !(preco > 0)) { $('#mc-erro').textContent = 'Preencha o produto e um preço válido.'; return; }
  if (tamanhoBruto && !(tamanho > 0)) { $('#mc-erro').textContent = 'O tamanho precisa ser um número maior que zero (ex.: 5 para 5 kg), ou deixe em branco.'; return; }
  const dados = {
    produto, marca: $('#mc-marca').value.trim(), qtd,
    tamanho, tamanhoUnidade: $('#mc-tamanho-unidade').value,
    preco, mercado: $('#mc-mercado').value, data: $('#mc-data').value || hojeISO(),
  };
  if (mercados.includes(dados.mercado)) ultimoMercado = dados.mercado;
  if (compraEditandoId) Object.assign(compras.find((c) => c.id === compraEditandoId), dados);
  else {
    const novaCompra = { id: `compra-${Date.now()}`, ...dados };
    compras.push(novaCompra);
    if (vinculoItem) {
      const lista = listas.find((l) => l.id === vinculoItem.listaId);
      const item = lista?.itens.find((i) => i.id === vinculoItem.itemId);
      if (item) { item.comprado = true; item.compraId = novaCompra.id; }
      vinculoItem = null;
    }
  }
  $('#modal-compra').classList.add('oculto');
  persistir();
  mostrarVisao(visao === 'lista' ? 'compras' : visao);
});
$('#mc-excluir').addEventListener('click', () => {
  $('#modal-compra').classList.add('oculto');
  mostrarModal('Excluir registro?', 'Ele sai do histórico e do comparativo.', [
    { rotulo: 'Cancelar' },
    { rotulo: 'Excluir', classe: 'principal', acao: () => {
      compras = compras.filter((c) => c.id !== compraEditandoId);
      listas.forEach((l) => l.itens.forEach((i) => { if (i.compraId === compraEditandoId) delete i.compraId; }));
      persistir(); renderCompras();
    } },
  ]);
});
/* Itens ticados como comprados mas ainda sem preço: ficam em laranja na aba
   Compras pra completar depois, com a nota fiscal na mão (Thiago, 25/12/2026). */
function itensPendentesPreco() {
  const pendentes = [];
  listas.forEach((lista) => lista.itens.forEach((item) => {
    if (item.comprado && !item.compraId) pendentes.push({ lista, item });
  }));
  return pendentes.sort((a, b) => a.item.nome.localeCompare(b.item.nome, 'pt-BR', { sensitivity: 'base' }));
}
function renderPendentesPreco() {
  const pendentes = itensPendentesPreco();
  const caixa = $('#pendentes-preco');
  caixa.innerHTML = '';
  if (!pendentes.length) return;
  const cab = document.createElement('div');
  cab.className = 'mes-titulo';
  const h = document.createElement('h3');
  h.className = 'pendentes-titulo';
  h.textContent = `⏳ Falta o preço (${pendentes.length})`;
  cab.append(h);
  const ul = document.createElement('ul');
  ul.className = 'lista';
  pendentes.forEach(({ lista, item }) => {
    const li = document.createElement('li');
    const botao = document.createElement('button');
    botao.type = 'button'; botao.className = 'item compra pendente-preco';
    const info = document.createElement('div'); info.className = 'info';
    const nomeEl = document.createElement('strong'); nomeEl.textContent = item.nome;
    const detalhe = document.createElement('small');
    detalhe.textContent = [lista.nome, item.qtd && `qtd ${item.qtd}`, item.tamanho, item.obs].filter(Boolean).join(' · ');
    info.append(nomeEl, detalhe);
    const pilula = document.createElement('span');
    pilula.className = 'pilula pilula-sem-preco'; pilula.textContent = 'sem preço';
    botao.append(info, pilula);
    botao.addEventListener('click', () => abrirFormCompra(null, item.nome, item, lista.id));
    li.append(botao);
    ul.append(li);
  });
  caixa.append(cab, ul);
}
function renderCompras() {
  renderPendentesPreco();
  $('#compras-vazio').classList.toggle('oculto', compras.length > 0 || itensPendentesPreco().length > 0);
  const caixa = $('#historico');
  caixa.innerHTML = '';
  const porMes = new Map();
  [...compras].sort((a, b) => b.data.localeCompare(a.data)).forEach((c) => {
    const chave = c.data.slice(0, 7);
    if (!porMes.has(chave)) porMes.set(chave, []);
    porMes.get(chave).push(c);
  });
  porMes.forEach((listaMes, chave) => {
    const total = listaMes.reduce((soma, c) => soma + c.preco * dadosCompra(c).qtd, 0);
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
      const d = dadosCompra(c);
      const rotuloQtd = d.tamanho ? `${formatarNumero(d.qtd)} × ${rotuloTamanho(d)}` : `${formatarNumero(d.qtd)} un`;
      detalhe.textContent = [rotuloQtd, d.qtd > 1 ? `total ${dinheiro(c.preco * d.qtd)}` : '', precoNormalizado(c.preco, d), formatarData(c.data), c.mercado].filter(Boolean).join(' · ');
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
    const d = dadosCompra(c);
    // tamanho entra na chave: arroz de 1 kg não se compara com saco de 5 kg
    const chave = `${normalizar(c.produto)}|${normalizar(c.marca)}|${d.tamanho || ''}|${d.tamanho ? d.tamanhoUnidade : ''}`;
    if (!grupos.has(chave)) grupos.set(chave, { chave, produto: c.produto, marca: c.marca, tamanho: d.tamanho, tamanhoUnidade: d.tamanhoUnidade, registros: [] });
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
    const tam = rotuloTamanho(g);
    nomeEl.textContent = [g.produto, g.marca, tam].filter(Boolean).join(' · ');
    const detalhe = document.createElement('small');
    const porEmbalagem = tam ? `por embalagem de ${tam}` : 'por unidade';
    const normalizado = precoNormalizado(g.atual.preco, g);
    detalhe.textContent = g.anterior
      ? `${dinheiro(g.anterior.preco)} → ${dinheiro(g.atual.preco)} ${porEmbalagem}${normalizado ? ` (${normalizado})` : ''} · ${formatarData(g.atual.data)}`
      : `${dinheiro(g.atual.preco)} ${porEmbalagem}${normalizado ? ` (${normalizado})` : ''} · primeiro registro`;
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

/* Importar preços por link (?compras=...): o Thiago manda a foto da nota
   fiscal no chat, o Ultron lê e devolve um link com os preços preenchidos;
   abrir o link importa pro histórico e baixa os pendentes de mesmo nome. */
function verificarComprasRecebidas() {
  const codigo = new URLSearchParams(location.search).get('compras');
  if (!codigo) return;
  history.replaceState(null, '', location.pathname);
  let recebido;
  try { recebido = decodificarLista(codigo); } catch { return; }
  const listaRecebida = Array.isArray(recebido) ? recebido : recebido?.compras;
  if (!Array.isArray(listaRecebida) || !listaRecebida.length) return;
  const limpas = listaRecebida.slice(0, 300)
    .filter((c) => c && typeof c.produto === 'string' && c.produto.trim() && Number(c.preco) > 0)
    .map((c, idx) => ({
      id: `compra-${Date.now()}-${idx}`,
      produto: c.produto.trim().slice(0, 60),
      marca: String(c.marca || '').trim().slice(0, 40),
      qtd: Number(c.qtd) > 0 ? Number(c.qtd) : 1,
      tamanho: Number(c.tamanho) > 0 ? Number(c.tamanho) : null,
      tamanhoUnidade: ['kg', 'g', 'L', 'ml', 'un'].includes(c.tamanhoUnidade) ? c.tamanhoUnidade : 'kg',
      preco: Number(c.preco),
      mercado: String(c.mercado || '').trim().slice(0, 40),
      data: /^\d{4}-\d{2}-\d{2}$/.test(c.data || '') ? c.data : hojeISO(),
    }));
  if (!limpas.length) return;
  const total = limpas.reduce((soma, c) => soma + c.preco * c.qtd, 0);
  mostrarModal('🧾 Preços da nota fiscal', `${limpas.length} preço(s) chegaram pelo link, total ${dinheiro(total)}. Importar pro histórico e pro comparativo?`, [
    { rotulo: 'Ignorar' },
    { rotulo: 'Importar preços', classe: 'principal', acao: () => {
      let importados = 0;
      limpas.forEach((nova) => {
        const duplicada = compras.some((c) => normalizar(c.produto) === normalizar(nova.produto)
          && normalizar(c.marca) === normalizar(nova.marca) && c.preco === nova.preco
          && c.data === nova.data && normalizar(c.mercado) === normalizar(nova.mercado));
        if (duplicada) return;
        compras.push(nova);
        importados += 1;
        if (nova.mercado && mercados.includes(nova.mercado)) ultimoMercado = nova.mercado;
        const pendente = itensPendentesPreco().find(({ item }) => normalizar(item.nome) === normalizar(nova.produto));
        if (pendente) pendente.item.compraId = nova.id;
      });
      persistir();
      mostrarVisao('compras');
      mostrarModal('Pronto! 🧾', importados
        ? `${importados} preço(s) importados. Os itens que estavam em laranja com o mesmo nome já saíram dos pendentes.`
        : 'Esses preços já estavam no histórico, nada foi duplicado.', [{ rotulo: 'Beleza', classe: 'principal' }]);
    } },
  ]);
}

/* ---------- nota fiscal: foto -> preenchimento automático ----------
   OCR no próprio aparelho (Tesseract.js, português, baixado na primeira
   leitura — precisa de internet nessa hora). Lê nome, marca, quantidade,
   tamanho/unidade e preço de cada linha da nota; o Thiago confere numa
   tela de revisão editável antes de importar. Se a leitura falhar, o
   caminho continua sendo mandar a foto no chat pro Ultron ler. */
const MARCAS_CONHECIDAS = ['Camil', 'Tio João', 'Prato Fino', 'Kicaldo', 'Yoki', 'Nestlé', 'Nescau', 'Sadia', 'Perdigão', 'Seara', 'Aurora', 'Friboi', 'Swift', 'Itambé', 'Piracanjuba', 'Italac', 'Qualitá', 'Taeq', 'Carrefour', 'Assaí', 'Ypê', 'Omo', 'Ariel', 'Brilhante', 'Veja', 'Bombril', 'Pinho Sol', 'Coca-Cola', 'Pepsi', 'Guaraná Antarctica', 'Skol', 'Brahma', 'Heineken', 'Bauducco', 'Panco', 'Pullman', 'Wickbold', 'Dona Benta', 'Sol', 'Renata', 'Adria', 'Barilla', 'Heinz', 'Hellmanns', 'Arisco', 'Kitano', 'Mãe Terra', 'Jasmine', 'Vigor', 'Danone', 'Batavo', 'Elegê', 'Parmalat', 'Tirol', 'Frimesa', 'Coamo', 'Liza', 'Soya', 'Bunge', 'Qualy', 'Delícia', 'Doriana', 'Becel', 'Natura', 'Dove', 'Nivea', 'Colgate', 'Oral-B', 'Gillette', 'Pampers', 'Huggies', 'Johnson', 'Monange', 'Seda', 'Pantene', 'Clear', 'Rexona', 'Axe', 'Old Spice', 'Comfort', 'Downy', 'Vanish', 'Sanol', 'Facilita', 'Qboa', 'Candura', 'Marilan', 'Mabel', 'Richester', 'Visconti', 'Garoto', 'Lacta', 'Nestle', 'Arcor', 'Fini', 'Trident', 'Halls', 'Melitta', 'Pilão', '3 Corações', 'Café Brasileiro', 'União', 'Da Barra', 'Guarani', 'Native', 'Cisne', 'Lebre', 'Ajinomoto', 'Sazón', 'Maggi', 'Knorr', 'Tempero', 'Fugini', 'Predilecta', 'Quero', 'Elefante', 'Bonduelle', 'Hemmer', 'Castelo', 'Gallo', 'Andorinha', 'Carbonell', 'Borges', 'La Violetera', 'Ducoco', 'Sococo', 'Menina', 'Sinhá', 'Zaeli', 'Pinduca', 'Yoki', 'Hikari', 'Urbano', 'Namorado', 'Cristal', 'Tio Jorge', 'Broto Legal', 'Saboroso', 'Fantástico', 'Pilecco', 'Moinho', 'Dona Maria', 'Vilma', 'Amafil', 'Caldo Bom', 'Vale do Sol'];
function tituloProduto(texto) {
  return texto.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}
function limparNomeNota(bruto) {
  let nome = ` ${bruto} `;
  nome = nome.replace(/\b\d{8,14}\b/g, ' '); // código de barras
  nome = nome.replace(/^\s*\d{1,3}\s+/, ' '); // número do item
  let tamanho = null; let tamanhoUnidade = 'kg';
  const tam = nome.match(/(\d+(?:[.,]\d+)?)\s*(KG|G|ML|L)\b/i);
  if (tam) {
    tamanho = Number(tam[1].replace(',', '.'));
    tamanhoUnidade = tam[2].toUpperCase() === 'L' ? 'L' : tam[2].toLowerCase();
    nome = nome.replace(tam[0], ' ');
  }
  nome = nome.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  let marca = '';
  const marcaAchada = MARCAS_CONHECIDAS.find((m) => normalizar(nome).includes(normalizar(m)));
  if (marcaAchada) {
    marca = marcaAchada;
    const palavrasMarca = normalizar(marcaAchada).split(' ');
    nome = nome.split(' ').filter((palavra) => !palavrasMarca.includes(normalizar(palavra))).join(' ').trim();
  }
  return { produto: tituloProduto(nome), marca, tamanho, tamanhoUnidade };
}
function analisarTextoNota(texto) {
  const linhas = String(texto || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const itensNota = [];
  const ignorar = /(total|subtotal|troco|cartao|cartão|credito|crédito|debito|débito|pix|dinheiro|tributos|valor pago|forma de pagamento|desconto|acrescimo|acréscimo|cnpj|cpf|consumidor|documento|chave de acesso|protocolo|autorizacao|autorização|serie|série|emissao|emissão|consulta|qr code|tributos totais|\blei\b|obrigado|volte sempre)/i;
  let anterior = '';
  linhas.forEach((linha) => {
    const padrao = linha.match(/(\d+(?:[.,]\d+)?)\s*(UN|KG|G|L|ML|PC|PCT|CX|FD)?\s*[xX]\s*(?:R\$\s*)?(\d+[.,]\d{2})/);
    if (padrao && !ignorar.test(linha)) {
      const qtdBruta = Number(padrao[1].replace(',', '.'));
      const unidadeVenda = (padrao[2] || 'UN').toUpperCase();
      const precoUnitario = Number(padrao[3].replace(',', '.'));
      let bruto = linha.slice(0, padrao.index).trim();
      if (bruto.replace(/[^A-Za-zÀ-ÿ]/g, '').length < 3) bruto = anterior;
      const { produto, marca, tamanho, tamanhoUnidade } = limparNomeNota(bruto);
      if (produto.length >= 3 && precoUnitario > 0) {
        if (unidadeVenda === 'KG' || unidadeVenda === 'G') {
          // vendido por peso: quantidade vira o tamanho, preço é o total pago
          const pesoKg = unidadeVenda === 'KG' ? qtdBruta : qtdBruta / 1000;
          itensNota.push({
            produto, marca, qtd: 1,
            tamanho: pesoKg >= 1 ? Math.round(pesoKg * 1000) / 1000 : Math.round(pesoKg * 1000),
            tamanhoUnidade: pesoKg >= 1 ? 'kg' : 'g',
            preco: Math.round(qtdBruta * precoUnitario * 100) / 100,
          });
        } else {
          itensNota.push({ produto, marca, qtd: qtdBruta || 1, tamanho, tamanhoUnidade, preco: precoUnitario });
        }
      }
    }
    if (!padrao && !ignorar.test(linha) && linha.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 3) anterior = linha;
  });
  // mercado e data, se der pra ler
  const textoNorm = normalizar(texto);
  const mercado = mercados.find((m) => textoNorm.includes(normalizar(m))) || ultimoMercado || '';
  const dataAchada = String(texto || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  const data = dataAchada ? `${dataAchada[3]}-${dataAchada[2]}-${dataAchada[1]}` : hojeISO();
  return { itens: itensNota, mercado, data };
}
let notaItensLidos = [];
function carregarOCR() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}
function renderRevisaoNota() {
  const caixa = $('#nota-itens');
  caixa.innerHTML = '';
  notaItensLidos.forEach((item, idx) => {
    const bloco = document.createElement('div');
    bloco.className = 'nota-item';
    const topo = document.createElement('div');
    topo.className = 'nota-topo';
    const incluir = document.createElement('input');
    incluir.type = 'checkbox'; incluir.checked = true; incluir.dataset.campo = 'incluir';
    incluir.setAttribute('aria-label', `Importar ${item.produto}`);
    const nome = document.createElement('input');
    nome.type = 'text'; nome.value = item.produto; nome.dataset.campo = 'produto'; nome.maxLength = 60;
    nome.setAttribute('aria-label', 'Nome do produto');
    topo.append(incluir, nome);
    const linha1 = document.createElement('div');
    linha1.className = 'linha';
    const marca = document.createElement('input');
    marca.type = 'text'; marca.value = item.marca; marca.placeholder = 'Marca'; marca.dataset.campo = 'marca'; marca.maxLength = 40;
    const preco = document.createElement('input');
    preco.type = 'number'; preco.step = 'any'; preco.min = '0'; preco.inputMode = 'decimal';
    preco.value = item.preco; preco.dataset.campo = 'preco'; preco.setAttribute('aria-label', 'Preço de cada um');
    linha1.append(marca, preco);
    const linha2 = document.createElement('div');
    linha2.className = 'linha3';
    const qtd = document.createElement('input');
    qtd.type = 'number'; qtd.step = 'any'; qtd.min = '0'; qtd.inputMode = 'decimal';
    qtd.value = item.qtd; qtd.dataset.campo = 'qtd'; qtd.setAttribute('aria-label', 'Quantidade comprada');
    const tamanho = document.createElement('input');
    tamanho.type = 'number'; tamanho.step = 'any'; tamanho.min = '0'; tamanho.inputMode = 'decimal';
    tamanho.value = item.tamanho ?? ''; tamanho.placeholder = 'Tamanho'; tamanho.dataset.campo = 'tamanho';
    tamanho.setAttribute('aria-label', 'Tamanho de cada um');
    const unidade = document.createElement('select');
    unidade.dataset.campo = 'tamanhoUnidade';
    ['kg', 'g', 'L', 'ml', 'un'].forEach((u) => {
      const opcao = document.createElement('option');
      opcao.value = u; opcao.textContent = u;
      unidade.append(opcao);
    });
    unidade.value = item.tamanhoUnidade || 'kg';
    linha2.append(qtd, tamanho, unidade);
    bloco.append(topo, linha1, linha2);
    bloco.dataset.idx = String(idx);
    caixa.append(bloco);
  });
}
$('#btn-nota-fiscal').addEventListener('click', () => $('#nota-foto').click());
$('#nota-cancelar').addEventListener('click', () => $('#modal-nota').classList.add('oculto'));
$('#modal-nota').addEventListener('click', (e) => { if (e.target.id === 'modal-nota') e.target.classList.add('oculto'); });
$('#nota-foto').addEventListener('change', async (e) => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (!arquivo) return;
  $('#modal-nota').classList.remove('oculto');
  $('#nota-campos').classList.add('oculto');
  $('#nota-importar').classList.add('oculto');
  $('#nota-erro').textContent = '';
  const previa = $('#nota-previa');
  previa.src = URL.createObjectURL(arquivo);
  previa.classList.remove('oculto');
  const status = $('#nota-status');
  status.textContent = '📷 Lendo a nota fiscal… na primeira vez demora um pouco (baixa o leitor).';
  try {
    await carregarOCR();
    const resultado = await window.Tesseract.recognize(arquivo, 'por', {
      logger: (m) => {
        if (m.status === 'recognizing text') status.textContent = `📷 Lendo a nota fiscal… ${Math.round(m.progress * 100)}%`;
      },
    });
    const leitura = analisarTextoNota(resultado.data.text);
    notaItensLidos = leitura.itens;
    if (!notaItensLidos.length) {
      status.textContent = '';
      $('#nota-erro').textContent = 'Não consegui identificar os itens nessa foto. Tenta uma foto mais perto, reta e com boa luz — ou manda a foto no chat que o Ultron lê e te devolve o link preenchido.';
      return;
    }
    status.textContent = `✅ Li ${notaItensLidos.length} item(ns) da nota. Confira antes de importar:`;
    const selectMercado = $('#nota-mercado');
    selectMercado.innerHTML = '';
    const vazio = document.createElement('option');
    vazio.value = ''; vazio.textContent = 'Selecionar mercado';
    selectMercado.append(vazio);
    mercados.forEach((m) => {
      const opcao = document.createElement('option');
      opcao.value = m; opcao.textContent = m;
      selectMercado.append(opcao);
    });
    selectMercado.value = leitura.mercado;
    $('#nota-data').value = leitura.data;
    renderRevisaoNota();
    $('#nota-campos').classList.remove('oculto');
    $('#nota-importar').classList.remove('oculto');
  } catch {
    status.textContent = '';
    $('#nota-erro').textContent = 'A leitura falhou (precisa de internet na primeira vez). Tenta de novo com internet — ou manda a foto no chat que o Ultron lê pra você.';
  }
});
$('#nota-importar').addEventListener('click', () => {
  const mercado = $('#nota-mercado').value;
  const data = $('#nota-data').value || hojeISO();
  let importados = 0; let duplicados = 0;
  document.querySelectorAll('#nota-itens .nota-item').forEach((bloco) => {
    const campo = (nome) => bloco.querySelector(`[data-campo="${nome}"]`);
    if (!campo('incluir').checked) return;
    const produto = campo('produto').value.trim();
    const preco = Number(String(campo('preco').value).replace(',', '.'));
    if (!produto || !(preco > 0)) return;
    const nova = {
      id: `compra-${Date.now()}-${importados}-${Math.random().toString(36).slice(2, 6)}`,
      produto,
      marca: campo('marca').value.trim(),
      qtd: Number(String(campo('qtd').value).replace(',', '.')) || 1,
      tamanho: Number(String(campo('tamanho').value).replace(',', '.')) || null,
      tamanhoUnidade: campo('tamanhoUnidade').value,
      preco, mercado, data,
    };
    const duplicada = compras.some((c) => normalizar(c.produto) === normalizar(nova.produto)
      && normalizar(c.marca) === normalizar(nova.marca) && c.preco === nova.preco
      && c.data === nova.data && normalizar(c.mercado) === normalizar(nova.mercado));
    if (duplicada) { duplicados += 1; return; }
    compras.push(nova);
    importados += 1;
    const pendente = itensPendentesPreco().find(({ item }) => normalizar(item.nome) === normalizar(nova.produto));
    if (pendente) pendente.item.compraId = nova.id;
  });
  if (mercado && mercados.includes(mercado)) ultimoMercado = mercado;
  persistir();
  $('#modal-nota').classList.add('oculto');
  mostrarVisao('compras');
  mostrarModal('Nota importada! 🧾', importados
    ? `${importados} item(ns) entraram no histórico e no comparativo${duplicados ? ` (${duplicados} já estavam lá, não dupliquei)` : ''}. Os pendentes laranja de mesmo nome já baixaram.`
    : 'Nenhum item novo importado — ou já estavam no histórico, ou faltou nome/preço na revisão.', [{ rotulo: 'Beleza', classe: 'principal' }]);
});

/* ---------- configurações ---------- */
function aplicarConfig() {
  if (!['feira', 'fresco', 'noite', 'clean'].includes(tema)) tema = 'feira';
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]').content = { feira: '#e8432d', fresco: '#2e7d32', noite: '#101014', clean: '#0b6bcb' }[tema];
  $('#titulo').textContent = 'Mercado em Família';
  $('#subtitulo').textContent = nome ? `lista de ${nome} · preços sob controle` : 'mercado da família · preços sob controle';
  $('#cfg-nome').value = nome;
  $('#cfg-tema').value = tema;
}
$('#cfg-nome').addEventListener('input', (e) => { nome = e.target.value.trim(); persistir(); aplicarConfig(); });
$('#cfg-tema').addEventListener('change', (e) => { tema = e.target.value; persistir(); aplicarConfig(); });

/* ---------- backup: exportar / importar tudo ---------- */
function montarBackup() {
  const atual = listaAtual();
  if (atual) atual.itens = itens;
  return {
    app: 'mercado-em-familia', versao: 1, exportadoEm: new Date().toISOString(),
    dados: { listas, compras, mercados, ultimoMercado, nome, tema },
  };
}
function aplicarBackup(backup) {
  const dados = backup?.dados || backup;
  if (!dados || !Array.isArray(dados.listas) || !Array.isArray(dados.compras)) return null;
  listas = dados.listas.filter((l) => l && typeof l.nome === 'string')
    .map((l) => ({ id: l.id || `lista-${Math.random().toString(36).slice(2, 9)}`, nome: l.nome, criadaEm: l.criadaEm || 0, itens: Array.isArray(l.itens) ? l.itens : [] }));
  compras = dados.compras.filter((c) => c && typeof c.produto === 'string' && Number(c.preco) > 0);
  if (Array.isArray(dados.mercados) && dados.mercados.length) {
    mercados = [...new Set(dados.mercados.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim()))];
  }
  ultimoMercado = mercados.includes(dados.ultimoMercado) ? dados.ultimoMercado : '';
  nome = typeof dados.nome === 'string' ? dados.nome : nome;
  tema = ['feira', 'fresco', 'noite', 'clean'].includes(dados.tema) ? dados.tema : 'feira';
  listaAbertaId = null;
  itens = [];
  persistir(); aplicarConfig(); popularMercados(ultimoMercado); renderLista();
  return { listas: listas.length, compras: compras.length };
}
$('#btn-exportar-backup').addEventListener('click', () => {
  const conteudo = JSON.stringify(montarBackup(), null, 2);
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `mercado-em-familia-backup-${hojeISO()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  mostrarModal('Backup exportado 💾', 'Guarda esse arquivo num lugar seguro — Google Drive, ou manda pra você mesmo no WhatsApp. É ele que traz tudo de volta se trocar de aparelho.', [{ rotulo: 'Beleza', classe: 'principal' }]);
});
$('#btn-importar-backup').addEventListener('click', () => $('#backup-arquivo').click());
$('#backup-arquivo').addEventListener('change', async (e) => {
  const arquivo = e.target.files?.[0];
  e.target.value = '';
  if (!arquivo) return;
  let backup;
  try { backup = JSON.parse(await arquivo.text()); } catch { backup = null; }
  const dados = backup?.dados || backup;
  if (!dados || !Array.isArray(dados.listas) || !Array.isArray(dados.compras)) {
    mostrarModal('Arquivo não reconhecido 💾', 'Esse arquivo não parece um backup do Mercado em Família. Escolhe o arquivo que você exportou aqui nas Configurações.', [{ rotulo: 'Entendi', classe: 'principal' }]);
    return;
  }
  const quando = backup.exportadoEm ? ` de ${formatarData(String(backup.exportadoEm).slice(0, 10))}` : '';
  mostrarModal('Importar backup?', `O backup${quando} tem ${dados.listas.length} lista(s) e ${dados.compras.length} compra(s) registrada(s). Importar substitui os dados atuais deste aparelho.`, [
    { rotulo: 'Cancelar' },
    { rotulo: 'Importar e substituir', classe: 'principal', acao: () => {
      const resultado = aplicarBackup(backup);
      mostrarModal('Backup importado 💾', resultado
        ? `Pronto: ${resultado.listas} lista(s) e ${resultado.compras} compra(s) restauradas, com mercados e configurações.`
        : 'Não consegui importar esse backup.', [{ rotulo: 'Beleza', classe: 'principal' }]);
    } },
  ]);
});

/* ---------- início / atualização automática ---------- */
aplicarConfig();
popularMercados(ultimoMercado);
renderLista();
verificarListaRecebida();
verificarComprasRecebidas();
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
