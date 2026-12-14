/* Point da Carne · Gestão — núcleo: banco de dados, usuários, permissões, utilidades */
'use strict';

/* ---------- Utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v, d = 3) => (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: d });
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const r3 = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
/* aceita "12,50", "1.234,56", "12.5" */
function parseNum(s) {
  if (typeof s === 'number') return s;
  s = String(s ?? '').trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}
/* datas sempre no horário local da loja (não em UTC) */
const diaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => diaLocal(new Date());
const agora = () => new Date().toISOString();
const dataBR = (iso) => iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR') : '';
const horaBR = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const diaDe = (iso) => !iso ? '' : iso.length === 10 ? iso : diaLocal(new Date(iso));
function diasAte(iso) { if (!iso) return null; const a = new Date(hoje() + 'T12:00:00'), b = new Date(diaDe(iso) + 'T12:00:00'); return Math.round((b - a) / 86400000); }
function addDias(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return diaLocal(d); }
function inicioMes() { return hoje().slice(0, 8) + '01'; }

/* ---------- Banco de dados (IndexedDB, neste computador) ---------- */
const IDB_NAME = 'point-da-carne-gestao';
let idb = null;
function abrirIDB() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('arquivos')) d.createObjectStore('arquivos');
    };
    r.onsuccess = () => { idb = r.result; ok(idb); };
    r.onerror = () => erro(r.error);
  });
}
function idbGet(store, key) {
  return new Promise((ok, erro) => { const t = idb.transaction(store).objectStore(store).get(key); t.onsuccess = () => ok(t.result); t.onerror = () => erro(t.error); });
}
function idbPut(store, key, val) {
  return new Promise((ok, erro) => { const tx = idb.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = () => ok(); tx.onerror = () => erro(tx.error); });
}
function idbDel(store, key) {
  return new Promise((ok, erro) => { const tx = idb.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.oncomplete = () => ok(); tx.onerror = () => erro(tx.error); });
}
function idbAll(store) {
  return new Promise((ok, erro) => {
    const out = {}; const req = idb.transaction(store).objectStore(store).openCursor();
    req.onsuccess = () => { const c = req.result; if (c) { out[c.key] = c.value; c.continue(); } else ok(out); };
    req.onerror = () => erro(req.error);
  });
}

/* Permissões do sistema */
const PERMISSOES = [
  ['pdv.vender', 'Vender no caixa (PDV)'],
  ['pdv.desconto', 'Dar desconto'],
  ['pdv.cancelarItem', 'Tirar item da venda em andamento'],
  ['vendas.cancelar', 'Cancelar venda já feita'],
  ['caixa.operar', 'Abrir, sangria, suprimento e fechar caixa'],
  ['caixa.verTodos', 'Ver caixas de outros operadores'],
  ['produtos.ver', 'Ver produtos e estoque'],
  ['produtos.editar', 'Cadastrar e mudar produtos e preços'],
  ['estoque.entrada', 'Lançar entrada de mercadoria'],
  ['estoque.ajuste', 'Lançar perda, quebra e ajuste de estoque'],
  ['estoque.desossa', 'Lançar desossa (rendimento)'],
  ['clientes.editar', 'Cadastrar clientes e fornecedores'],
  ['fiado.vender', 'Vender fiado'],
  ['fiado.receber', 'Receber pagamento de fiado'],
  ['financeiro.ver', 'Ver financeiro (contas e fluxo)'],
  ['financeiro.editar', 'Lançar e pagar contas'],
  ['relatorios.ver', 'Ver relatórios'],
  ['documentos.ver', 'Ver documentos'],
  ['documentos.editar', 'Guardar documentos'],
  ['usuarios.gerenciar', 'Gerenciar usuários e permissões'],
  ['config.editar', 'Mudar configurações e fazer backup'],
  ['log.ver', 'Ver histórico de ações (auditoria)'],
];
const TODAS = PERMISSOES.map(p => p[0]);
const PAPEIS_PADRAO = {
  gestor: { nome: 'Gestor', perms: [...TODAS] },
  gerente: { nome: 'Gerente', perms: TODAS.filter(p => !['usuarios.gerenciar', 'config.editar'].includes(p)) },
  caixa: { nome: 'Caixa', perms: ['pdv.vender', 'caixa.operar', 'produtos.ver', 'clientes.editar', 'fiado.vender', 'fiado.receber'] },
  repositor: { nome: 'Repositor', perms: ['produtos.ver', 'estoque.entrada', 'estoque.ajuste'] },
  acougueiro: { nome: 'Açougueiro', perms: ['produtos.ver', 'estoque.entrada', 'estoque.ajuste', 'estoque.desossa'] },
};
const FORMAS = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Cartão de débito', credito: 'Cartão de crédito', vale: 'Vale-alimentação', fiado: 'Fiado' };
const CATEG_FIN = {
  entrada: ['Venda avulsa', 'Contrato (restaurante)', 'Recebimento de fiado', 'Aporte do dono', 'Outras entradas'],
  saida: ['Compra de carne', 'Compra de outros produtos', 'Aluguel', 'Energia', 'Água', 'Internet e telefone', 'Salários', 'Encargos e impostos', 'Embalagens', 'Manutenção', 'Entrega e combustível', 'Taxas de cartão', 'Retirada do dono', 'Outras despesas'],
};
const MOTIVOS_PERDA = ['Vencido', 'Estragado', 'Quebra de peso / desidratação', 'Aparas e descarte', 'Consumo interno', 'Doação', 'Erro de contagem', 'Outro'];

function estadoVazio() {
  return {
    versao: 1,
    config: {
      loja: 'Point da Carne Tropical', documento: '', endereco: '', telefone: '',
      rodapeCupom: 'Obrigado pela preferência!',
      balanca: { prefixo: '2', digitosCodigo: 4, tipoValor: 'preco' },
      alertaValidadeDias: 2, proximoCodigoInterno: 1, proximaVenda: 1, proximoCaixa: 1,
      categorias: ['Bovino', 'Suíno', 'Frango', 'Linguiças', 'Cordeiro', 'Peixe', 'Temperos', 'Carvão', 'Bebidas', 'Outros'],
    },
    papeis: JSON.parse(JSON.stringify(PAPEIS_PADRAO)),
    usuarios: [], produtos: [], lotes: [], movEstoque: [], vendas: [], caixas: [],
    clientes: [], fiado: [], fornecedores: [], financeiro: [], desossas: [], documentos: [], log: [],
  };
}

const DB = {
  s: null,
  async carregar() {
    await abrirIDB();
    this.s = (await idbGet('kv', 'estado')) || estadoVazio();
    const base = estadoVazio();
    for (const k of Object.keys(base)) if (this.s[k] === undefined) this.s[k] = base[k];
    for (const k of Object.keys(base.config)) if (this.s.config[k] === undefined) this.s.config[k] = base.config[k];
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  },
  _t: null,
  salvar() {
    clearTimeout(this._t);
    this._t = setTimeout(() => idbPut('kv', 'estado', this.s).catch(e => toast('Erro ao salvar: ' + e, true)), 150);
    if (typeof Nuvem !== 'undefined') Nuvem.agendar();
  },
  async salvarJa() { clearTimeout(this._t); await idbPut('kv', 'estado', this.s); },
  produto(id) { return this.s.produtos.find(p => p.id === id); },
  cliente(id) { return this.s.clientes.find(c => c.id === id); },
  fornecedor(id) { return this.s.fornecedores.find(f => f.id === id); },
  usuario(id) { return this.s.usuarios.find(u => u.id === id); },
};

/* ---------- Senhas e sessão ---------- */
async function hashSenha(senha, salt) {
  const dados = new TextEncoder().encode(salt + '::' + senha);
  const h = await crypto.subtle.digest('SHA-256', dados);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function conferirSenha(login, senha) {
  const u = DB.s.usuarios.find(x => x.login.toLowerCase() === String(login).trim().toLowerCase() && x.ativo !== false);
  if (!u) return null;
  return (await hashSenha(senha, u.salt)) === u.hash ? u : null;
}
let USER = null;
function pode(perm, u = USER) {
  if (!u) return false;
  const papel = DB.s.papeis[u.papel];
  return !!papel && papel.perms.includes(perm);
}
function log(acao, detalhe = '') {
  DB.s.log.push({ id: uid(), data: agora(), usuarioId: USER ? USER.id : null, acao, detalhe });
  if (DB.s.log.length > 20000) DB.s.log.splice(0, DB.s.log.length - 20000);
}
function nomeUsuario(id) { const u = DB.usuario(id); return u ? u.nome : '—'; }

/* ---------- Interface: aviso, janela, confirmação ---------- */
function toast(msg, ruim = false) {
  const t = document.createElement('div'); t.className = 'toast' + (ruim ? ' bad' : ''); t.textContent = msg;
  $('#toast-root').appendChild(t); setTimeout(() => t.remove(), ruim ? 5000 : 2800);
}
/* abre uma janela; retorna o elemento. onOk(el) retorna false para manter aberta */
function modal({ titulo, corpo, ok = 'Salvar', cancelar = 'Cancelar', onOk, wide = false, semAcoes = false }) {
  const back = document.createElement('div'); back.className = 'mback';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><h2>${esc(titulo)}</h2><div class="mcorpo">${corpo}</div>
    ${semAcoes ? '' : `<div class="acts"><button class="btn" data-x>${esc(cancelar)}</button>${ok ? `<button class="btn p" data-ok>${esc(ok)}</button>` : ''}</div>`}</div>`;
  $('#modal-root').appendChild(back);
  const fechar = () => back.remove();
  back.fechar = fechar;
  back.addEventListener('click', async (e) => {
    if (e.target === back || e.target.closest('[data-x]')) fechar();
    if (e.target.closest('[data-ok]')) {
      const btn = e.target.closest('[data-ok]'); btn.disabled = true;
      try { const r = onOk ? await onOk(back) : true; if (r !== false) fechar(); } finally { btn.disabled = false; }
    }
  });
  back.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fechar();
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.target.hasAttribute('data-noenter')) { const b = $('[data-ok]', back); if (b) { e.preventDefault(); b.click(); } }
  });
  setTimeout(() => { const f = $('input,select,textarea', back); if (f) f.focus(); }, 30);
  return back;
}
function confirmar(texto, titulo = 'Confirmar') {
  return new Promise(ok => {
    let resp = false;
    const m = modal({ titulo, corpo: `<p>${texto}</p>`, ok: 'Confirmar', onOk: () => { resp = true; } });
    const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); ok(resp); } });
    obs.observe($('#modal-root'), { childList: true });
  });
}
/* Pede a senha de quem tem a permissão (ex.: gerente libera desconto) */
function autorizar(perm, motivo) {
  if (pode(perm)) return Promise.resolve(USER);
  return new Promise(ok => {
    let quem = null;
    const m = modal({
      titulo: 'Liberação necessária', ok: 'Liberar',
      corpo: `<p class="muted">${esc(motivo)} precisa da senha de quem tem a permissão “${esc((PERMISSOES.find(p => p[0] === perm) || [])[1] || perm)}”.</p>
        <div class="row"><div><label>Usuário</label><input name="l" autocomplete="off"></div><div><label>Senha</label><input name="s" type="password"></div></div>`,
      onOk: async (el) => {
        const u = await conferirSenha($('[name=l]', el).value, $('[name=s]', el).value);
        if (!u || !pode(perm, u)) { toast('Usuário sem permissão ou senha errada', true); return false; }
        quem = u; log('liberação', `${u.nome} liberou: ${motivo}`);
      },
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); ok(quem); } });
    obs.observe($('#modal-root'), { childList: true });
  });
}
function formDados(el) {
  const o = {};
  $$('[name]', el).forEach(i => { o[i.name] = i.type === 'checkbox' ? i.checked : i.value; });
  return o;
}
function opcoes(lista, sel, vazio) {
  return (vazio !== undefined ? `<option value="">${esc(vazio)}</option>` : '') +
    lista.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
}
function baixar(nome, conteudo, tipo = 'text/plain') {
  const b = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function csv(linhas) {
  return '﻿' + linhas.map(l => l.map(c => { const s = String(c ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n');
}
function imprimir(html) {
  let a = $('#print-area'); if (!a) { a = document.createElement('div'); a.id = 'print-area'; document.body.appendChild(a); }
  a.innerHTML = html; setTimeout(() => window.print(), 50);
}

/* ---------- Código de barras ---------- */
function digitoEAN13(d12) {
  let s = 0; for (let i = 0; i < 12; i++) s += (+d12[i]) * (i % 2 ? 3 : 1);
  return (10 - (s % 10)) % 10;
}
function eanValido(c) { return /^\d{13}$/.test(c) && digitoEAN13(c.slice(0, 12)) === +c[12]; }
/* gera um código interno (começa com 789? não: usa 20000 para não colidir com balança/indústria) */
function novoCodigoInterno() {
  const n = DB.s.config.proximoCodigoInterno++;
  const base = ('29' + String(n).padStart(10, '0')).slice(0, 12);
  return base + digitoEAN13(base);
}
/* Lê etiqueta da balança: 2 + código + ... + valor(5) + dígito */
function lerEtiquetaBalanca(c) {
  const b = DB.s.config.balanca;
  if (!/^\d{13}$/.test(c) || !c.startsWith(b.prefixo)) return null;
  const n = +b.digitosCodigo || 4;
  const cod = c.slice(b.prefixo.length, b.prefixo.length + n);
  const valor = +c.slice(7, 12);
  const prod = DB.s.produtos.find(p => p.ativo !== false && p.plu && +p.plu === +cod);
  if (!prod) return { naoAchou: cod };
  if (b.tipoValor === 'peso') return { produto: prod, qtd: r3(valor / 1000) };
  const total = valor / 100;
  return { produto: prod, total, qtd: prod.preco ? r3(total / prod.preco) : 1 };
}
/* Desenho do EAN-13 em SVG (para etiquetas) */
function eanSVG(code, larg = 2, alt = 60) {
  if (!eanValido(code)) return `<span class="small muted">${esc(code)}</span>`;
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = L.map(p => p.split('').reverse().map(b => b === '0' ? '1' : '0').join(''));
  const R = L.map(p => p.split('').map(b => b === '0' ? '1' : '0').join(''));
  const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const par = PAR[+code[0]];
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (par[i - 1] === 'L' ? L : G)[+code[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[+code[i]];
  bits += '101';
  let rects = '';
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') rects += `<rect x="${(i + 9) * larg}" y="0" width="${larg}" height="${alt}"/>`;
  const W = (bits.length + 18) * larg;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${alt + 16}" viewBox="0 0 ${W} ${alt + 16}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}</g><text x="${W / 2}" y="${alt + 13}" font-family="monospace" font-size="12" text-anchor="middle">${code}</text></svg>`;
}
/* Leitura pela câmera (quando o navegador permite) */
async function lerPelaCamera(onCodigo) {
  if (!('BarcodeDetector' in window)) { toast('Este navegador não lê código pela câmera. Use o leitor USB ou digite o código.', true); return; }
  const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'upc_a'] });
  const m = modal({ titulo: 'Aponte a câmera para o código', corpo: '<video autoplay playsinline style="width:100%;border-radius:8px;background:#000"></video>', ok: null, cancelar: 'Fechar' });
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch (e) { toast('Sem acesso à câmera', true); m.fechar(); return; }
  const v = $('video', m); v.srcObject = stream;
  let ativo = true;
  const parar = () => { ativo = false; stream.getTracks().forEach(t => t.stop()); };
  const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); parar(); } });
  obs.observe($('#modal-root'), { childList: true });
  const loop = async () => {
    if (!ativo) return;
    try { const r = await det.detect(v); if (r.length) { m.fechar(); onCodigo(r[0].rawValue); return; } } catch (e) { }
    setTimeout(loop, 250);
  };
  v.onloadeddata = loop;
}

/* Leitor serial (RS-232 ou USB que aparece como porta COM), pelo Web Serial do Chrome/Edge.
   O leitor USB comum (modo teclado) não precisa disto: ele "digita" o código e aperta Enter. */
const LEITOR = { porta: null, ativo: false };
let aoLerCodigoSerial = null; /* definido em main.js */
async function conectarLeitorSerial(pedir = true) {
  if (!('serial' in navigator)) { if (pedir) toast('Este navegador não fala com porta serial. Use o Chrome ou o Edge.', true); return false; }
  try {
    let porta;
    if (pedir) porta = await navigator.serial.requestPort();
    else { const ps = await navigator.serial.getPorts(); porta = ps[0]; if (!porta) return false; }
    const baud = +(DB.s.config.leitorBaud || 9600);
    await porta.open({ baudRate: baud });
    LEITOR.porta = porta; LEITOR.ativo = true; localStorage.setItem('leitor-serial', '1');
    toast('Leitor serial conectado'); lerSerial(porta); return true;
  } catch (e) { if (pedir) toast('Não conectou o leitor: ' + e.message, true); return false; }
}
async function lerSerial(porta) {
  const dec = new TextDecoder(); let buf = '';
  while (porta.readable && LEITOR.ativo) {
    const reader = porta.readable.getReader(); LEITOR.reader = reader;
    try {
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.search(/[\r\n]/)) >= 0) { const cod = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (cod && aoLerCodigoSerial) aoLerCodigoSerial(cod); }
      }
    } catch (e) { toast('Leitor serial desconectado', true); break; } finally { reader.releaseLock(); }
  }
  LEITOR.ativo = false;
}
async function desconectarLeitorSerial() {
  LEITOR.ativo = false; localStorage.removeItem('leitor-serial');
  try { if (LEITOR.reader) await LEITOR.reader.cancel(); if (LEITOR.porta) await LEITOR.porta.close(); } catch (e) { }
  LEITOR.porta = null; toast('Leitor serial desligado');
}

/* ---------- Estoque: núcleo ---------- */
/* mexe no estoque e registra o movimento. qtd positiva entra, negativa sai */
function moverEstoque(produtoId, qtd, tipo, extra = {}) {
  const p = DB.produto(produtoId); if (!p) return;
  p.estoque = r3((p.estoque || 0) + qtd);
  DB.s.movEstoque.push({ id: uid(), data: agora(), produtoId, tipo, qtd: r3(qtd), custo: extra.custo ?? p.custo ?? 0, ref: extra.ref || '', obs: extra.obs || '', usuarioId: USER ? USER.id : null });
  if (qtd < 0) consumirLotes(produtoId, -qtd);
}
/* primeiro que vence, primeiro que sai */
function consumirLotes(produtoId, qtd) {
  const lotes = DB.s.lotes.filter(l => l.produtoId === produtoId && l.qtd > 0).sort((a, b) => (a.validade || '9999') < (b.validade || '9999') ? -1 : 1);
  for (const l of lotes) { if (qtd <= 0) break; const t = Math.min(l.qtd, qtd); l.qtd = r3(l.qtd - t); qtd = r3(qtd - t); }
}
function lotesAVencer(dias = DB.s.config.alertaValidadeDias) {
  return DB.s.lotes.filter(l => l.qtd > 0 && l.validade && diasAte(l.validade) <= dias)
    .map(l => ({ ...l, produto: DB.produto(l.produtoId), dias: diasAte(l.validade) })).filter(l => l.produto)
    .sort((a, b) => a.dias - b.dias);
}
/* Todos os alertas de validade: data do cadastro do produto + lotes das entradas */
function alertasValidade() {
  const dias = DB.s.config.alertaValidadeDias;
  const out = [];
  DB.s.produtos.filter(p => p.ativo !== false && p.validade && (p.estoque || 0) > 0).forEach(p => {
    const d = diasAte(p.validade); if (d <= dias) out.push({ produto: p, validade: p.validade, dias: d, qtd: p.estoque, origem: 'produto', id: p.id });
  });
  lotesAVencer(dias).forEach(l => out.push({ produto: l.produto, validade: l.validade, dias: l.dias, qtd: l.qtd, origem: 'lote', id: l.id }));
  return out.sort((a, b) => a.dias - b.dias);
}
const vencido = (p) => p && p.validade && diasAte(p.validade) < 0;
function tagValidade(dias) {
  return `<span class="tag ${dias < 0 ? 'bad' : 'warn'}">${dias < 0 ? 'VENCIDO há ' + (-dias) + 'd' : dias === 0 ? 'vence hoje' : 'vence em ' + dias + 'd'}</span>`;
}
function estoqueBaixo() { return DB.s.produtos.filter(p => p.ativo !== false && p.estoqueMin > 0 && (p.estoque || 0) <= p.estoqueMin); }

/* ---------- Caixa: núcleo ---------- */
function caixaAberto(usuarioId = USER && USER.id) { return DB.s.caixas.find(c => c.status === 'aberto' && c.usuarioId === usuarioId); }
function resumoCaixa(cx) {
  const vendas = DB.s.vendas.filter(v => v.caixaId === cx.id && v.status !== 'cancelada');
  const porForma = {}; Object.keys(FORMAS).forEach(f => porForma[f] = 0);
  let troco = 0;
  vendas.forEach(v => { v.pagamentos.forEach(p => porForma[p.forma] = r2((porForma[p.forma] || 0) + p.valor)); troco = r2(troco + (v.troco || 0)); });
  const recFiado = {}; Object.keys(FORMAS).forEach(f => recFiado[f] = 0);
  DB.s.fiado.filter(f => f.caixaId === cx.id && f.tipo === 'pagamento').forEach(f => recFiado[f.forma] = r2((recFiado[f.forma] || 0) + f.valor));
  const sang = r2(cx.movs.filter(m => m.tipo === 'sangria').reduce((s, m) => s + m.valor, 0));
  const supr = r2(cx.movs.filter(m => m.tipo === 'suprimento').reduce((s, m) => s + m.valor, 0));
  const esperado = {};
  Object.keys(FORMAS).filter(f => f !== 'fiado').forEach(f => esperado[f] = r2((porForma[f] || 0) + (recFiado[f] || 0)));
  /* o dinheiro da venda já é gravado sem o troco: não descontar de novo */
  esperado.dinheiro = r2(cx.fundo + esperado.dinheiro + supr - sang);
  const totalVendas = r2(vendas.reduce((s, v) => s + v.total, 0));
  return { vendas, qtdVendas: vendas.length, porForma, recFiado, troco, sang, supr, esperado, totalVendas };
}

/* ---------- Fiado: saldo ---------- */
function saldoFiado(clienteId) {
  return r2(DB.s.fiado.filter(f => f.clienteId === clienteId).reduce((s, f) => s + (f.tipo === 'debito' ? f.valor : -f.valor), 0));
}
