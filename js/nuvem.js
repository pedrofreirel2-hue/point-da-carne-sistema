/* Envio para a nuvem (Supabase): resumos do dia e situação de agora, para o painel online.
   A loja continua funcionando sem internet; quando a internet volta, o envio acontece sozinho.
   Os dados da loja continuam sendo os deste computador: a nuvem recebe uma cópia dos números. */
'use strict';

/* ---------- O que vai para a nuvem ---------- */
function indexarPorDia() {
  const ix = { vendas: {}, caixasAb: {}, caixasFe: {}, perdas: {}, fiado: {}, fin: {} };
  const por = (obj, dia, item) => { (obj[dia] = obj[dia] || []).push(item); };
  DB.s.vendas.forEach(v => por(ix.vendas, diaDe(v.data), v));
  DB.s.caixas.forEach(c => { por(ix.caixasAb, diaDe(c.abertura), c); if (c.fechamento) por(ix.caixasFe, diaDe(c.fechamento), c); });
  DB.s.movEstoque.forEach(m => { if (m.tipo === 'perda') por(ix.perdas, diaDe(m.data), m); });
  DB.s.fiado.forEach(f => por(ix.fiado, diaDe(f.data), f));
  DB.s.financeiro.forEach(f => { if (f.pago && f.dataPagamento) por(ix.fin, f.dataPagamento, f); });
  return ix;
}
function resumoDia(dia, ix) {
  const todas = ix.vendas[dia] || [];
  const vs = todas.filter(v => v.status !== 'cancelada'), canc = todas.filter(v => v.status === 'cancelada');
  const total = r2(vs.reduce((s, v) => s + v.total, 0));
  const custo = r2(vs.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.qtd * (i.custo || 0), 0), 0));
  const descontos = r2(vs.reduce((s, v) => s + (v.desconto || 0) + v.itens.reduce((a, i) => a + (i.desconto || 0), 0), 0));
  const porForma = {}, porHora = {}, prods = {}, ops = {};
  vs.forEach(v => {
    v.pagamentos.forEach(p => porForma[p.forma] = r2((porForma[p.forma] || 0) + p.valor));
    const h = new Date(v.data).getHours(); porHora[h] = r2((porHora[h] || 0) + v.total);
    v.itens.forEach(i => { const x = prods[i.produtoId] = prods[i.produtoId] || { nome: i.nome, un: i.unidade, qtd: 0, total: 0, lucro: 0 }; x.qtd = r3(x.qtd + i.qtd); x.total = r2(x.total + i.total); x.lucro = r2(x.lucro + i.total - i.qtd * (i.custo || 0)); });
    const o = ops[v.usuarioId] = ops[v.usuarioId] || { nome: nomeUsuario(v.usuarioId), vendas: 0, total: 0 }; o.vendas++; o.total = r2(o.total + v.total);
  });
  const caixas = [...new Set([...(ix.caixasAb[dia] || []), ...(ix.caixasFe[dia] || [])])].map(c => {
    const r = resumoCaixa(c);
    return { numero: c.numero, operador: nomeUsuario(c.usuarioId), abertura: c.abertura, fechamento: c.fechamento, status: c.status, fundo: c.fundo, vendido: r.totalVendas, vendas: r.qtdVendas, sangrias: r.sang, suprimentos: r.supr, esperado: c.esperado || r.esperado, contado: c.contado || null, diferenca: c.status === 'fechado' ? c.diferencaTotal : null };
  });
  const perdas = r2((ix.perdas[dia] || []).reduce((s, m) => s + -m.qtd * (m.custo || 0), 0));
  const fiadoVendido = r2((ix.fiado[dia] || []).filter(f => f.tipo === 'debito').reduce((s, f) => s + f.valor, 0));
  const fiadoRecebido = r2((ix.fiado[dia] || []).filter(f => f.tipo === 'pagamento' && f.forma !== 'estorno').reduce((s, f) => s + f.valor, 0));
  const fin = ix.fin[dia] || [];
  return {
    dia, vendas: vs.length, total, custo, lucro: r2(total - custo), ticket: vs.length ? r2(total / vs.length) : 0, descontos,
    canceladas: { qtd: canc.length, total: r2(canc.reduce((s, v) => s + v.total, 0)) },
    porForma, porHora,
    produtos: Object.values(prods).sort((a, b) => b.total - a.total).slice(0, 40),
    operadores: Object.values(ops),
    caixas, perdas, fiadoVendido, fiadoRecebido,
    entradasPagas: r2(fin.filter(f => f.tipo === 'entrada').reduce((s, f) => s + f.valor, 0)),
    saidasPagas: r2(fin.filter(f => f.tipo === 'saida').reduce((s, f) => s + f.valor, 0)),
  };
}
function situacaoAgora() {
  const fiado = DB.s.clientes.map(c => ({ nome: c.nome, saldo: saldoFiado(c.id), limite: c.limite || 0 })).filter(c => c.saldo > 0.009).sort((a, b) => b.saldo - a.saldo);
  const contas = (tipo) => DB.s.financeiro.filter(f => f.tipo === tipo && !f.pago && diasAte(f.vencimento) <= 7).sort((a, b) => a.vencimento < b.vencimento ? -1 : 1).slice(0, 30)
    .map(f => ({ descricao: f.descricao, valor: f.valor, vencimento: f.vencimento, dias: diasAte(f.vencimento) }));
  return {
    loja: DB.s.config.loja,
    caixasAbertos: DB.s.caixas.filter(c => c.status === 'aberto').map(c => { const r = resumoCaixa(c); return { numero: c.numero, operador: nomeUsuario(c.usuarioId), abertura: c.abertura, vendido: r.totalVendas, vendas: r.qtdVendas, dinheiroGaveta: r.esperado.dinheiro }; }),
    validade: alertasValidade().slice(0, 40).map(a => ({ nome: a.produto.nome, qtd: a.qtd, un: a.produto.unidade, validade: a.validade, dias: a.dias })),
    estoqueBaixo: estoqueBaixo().slice(0, 40).map(p => ({ nome: p.nome, estoque: p.estoque, minimo: p.estoqueMin, un: p.unidade })),
    estoqueValor: r2(DB.s.produtos.reduce((s, p) => s + Math.max(0, p.estoque || 0) * (p.custo || 0), 0)),
    fiado: { total: r2(fiado.reduce((s, c) => s + c.saldo, 0)), clientes: fiado.slice(0, 20) },
    contasPagar: contas('saida'), contasReceber: contas('entrada'),
  };
}

/* ---------- Conexão ---------- */
const Nuvem = {
  estado: { enviando: false, ultimoEnvio: localStorage.getItem('nuvem-ultimo') || '', erro: '' },
  cfg() { const c = DB.s.config; c.nuvem = Object.assign({ url: '', chave: '', email: '', ativo: false }, c.nuvem || {}); return c.nuvem; },
  sessao() { try { return JSON.parse(localStorage.getItem('nuvem-sessao') || 'null'); } catch (e) { return null; } },
  guardarSessao(s) { if (s) localStorage.setItem('nuvem-sessao', JSON.stringify(s)); else localStorage.removeItem('nuvem-sessao'); },
  base() { return this.cfg().url.trim().replace(/\/+$/, ''); },
  async auth(corpo, tipo) {
    const r = await fetch(`${this.base()}/auth/v1/token?grant_type=${tipo}`, { method: 'POST', headers: { apikey: this.cfg().chave, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description === 'Invalid login credentials' ? 'e-mail ou senha errados' : (j.error_description || j.msg || j.message || ('erro ' + r.status)));
    return { access: j.access_token, refresh: j.refresh_token, expira: Date.now() + (j.expires_in || 3600) * 1000 - 60000, userId: j.user && j.user.id };
  },
  async entrar(email, senha) {
    const s = await this.auth({ email, password: senha }, 'password');
    const eu = await this.api(`/rest/v1/membros?select=loja_id,papel,nome&user_id=eq.${s.userId}`, {}, s.access);
    if (!eu.length) throw new Error('esse usuário não tem acesso à loja (rode dar_acesso no Supabase)');
    if (eu[0].papel !== 'loja') throw new Error(`esse usuário é "${eu[0].papel}". O computador da loja precisa de um usuário com papel "loja"`);
    s.lojaId = eu[0].loja_id; this.guardarSessao(s);
    const c = this.cfg(); c.email = email; c.ativo = true; DB.salvar();
    this.guardarHashes({});
    return s;
  },
  async token() {
    let s = this.sessao(); if (!s) throw new Error('conecte a conta da loja em Configurações');
    if (Date.now() > s.expira) {
      const n = await this.auth({ refresh_token: s.refresh }, 'refresh_token');
      s = { ...s, access: n.access, refresh: n.refresh, expira: n.expira }; this.guardarSessao(s);
    }
    return s;
  },
  async api(caminho, opcoes = {}, access) {
    const r = await fetch(this.base() + caminho, { ...opcoes, headers: { apikey: this.cfg().chave, Authorization: 'Bearer ' + access, 'Content-Type': 'application/json', ...(opcoes.headers || {}) } });
    if (r.status === 401) { const e = new Error('sessão expirada'); e.status = 401; throw e; }
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || ('erro ' + r.status)); }
    return r.status === 204 || r.headers.get('content-length') === '0' ? null : r.json().catch(() => null);
  },
  hashes() { try { return JSON.parse(localStorage.getItem('nuvem-hash') || '{}'); } catch (e) { return {}; } },
  guardarHashes(h) { localStorage.setItem('nuvem-hash', JSON.stringify(h)); },
  hash(o) { const s = JSON.stringify(o); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h); },
  _t: null,
  agendar(ms = 4000) { if (!this.cfg().ativo) return; clearTimeout(this._t); this._t = setTimeout(() => this.sincronizar(), ms); },
  async sincronizar(forcar = false) {
    const c = this.cfg(); if (!c.ativo || !c.url || !c.chave || this.estado.enviando) return;
    if (!navigator.onLine) { this.estado.erro = 'sem internet: envia quando voltar'; this.mostrar(); return; }
    this.estado.enviando = true; this.mostrar();
    try {
      let s = await this.token();
      const ix = indexarPorDia(), hs = forcar ? {} : this.hashes();
      const dias = []; for (let i = 0; i < 40; i++) dias.push(addDias(hoje(), -i));
      const linhas = [];
      dias.forEach(d => {
        const r = resumoDia(d, ix), h = this.hash(r);
        const vazio = !r.vendas && !r.canceladas.qtd && !r.caixas.length && !r.perdas && !r.fiadoRecebido && !r.entradasPagas && !r.saidasPagas;
        if (vazio && !hs[d] && d !== hoje()) return;
        if (hs[d] !== h) linhas.push({ d, h, row: { loja_id: s.lojaId, dia: d, dados: r, atualizado: agora() } });
      });
      const sit = situacaoAgora(), hsit = this.hash(sit);
      const tentar = async (fn) => { try { return await fn(s.access); } catch (e) { if (e.status !== 401) throw e; s.expira = 0; this.guardarSessao(s); s = await this.token(); return fn(s.access); } };
      if (linhas.length) await tentar(a => this.api('/rest/v1/resumos?on_conflict=loja_id,dia', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(linhas.map(l => l.row)) }, a));
      if (hs._sit !== hsit || linhas.length) await tentar(a => this.api('/rest/v1/situacao?on_conflict=loja_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ loja_id: s.lojaId, dados: sit, atualizado: agora() }]) }, a));
      const novo = this.hashes(); linhas.forEach(l => novo[l.d] = l.h); novo._sit = hsit; this.guardarHashes(novo);
      this.estado.ultimoEnvio = agora(); this.estado.erro = ''; localStorage.setItem('nuvem-ultimo', this.estado.ultimoEnvio);
    } catch (e) {
      this.estado.erro = /Failed to fetch|NetworkError/i.test(e.message) ? 'sem internet: envia quando voltar' : e.message;
    } finally { this.estado.enviando = false; this.mostrar(); }
  },
  async desligar() { const c = this.cfg(); c.ativo = false; this.guardarSessao(null); DB.salvar(); this.estado.erro = ''; this.mostrar(); },
  texto() {
    const c = this.cfg(); if (!c.ativo) return '';
    if (this.estado.enviando) return '☁️ enviando…';
    if (this.estado.erro) return '☁️ ' + this.estado.erro;
    return this.estado.ultimoEnvio ? '☁️ painel em dia · ' + new Date(this.estado.ultimoEnvio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '☁️ aguardando o 1º envio';
  },
  mostrar() { const el = document.getElementById('nuvem-status'); if (el) el.textContent = this.texto(); const el2 = document.getElementById('nv-status'); if (el2) el2.textContent = this.texto() || 'Desligado'; },
};
window.addEventListener('online', () => Nuvem.agendar(1000));
setInterval(() => Nuvem.sincronizar(), 120000); /* a cada 2 minutos, mesmo sem mexer (atualiza a validade e as contas) */

/* ---------- Tela de configuração (cartão dentro de Configurações) ---------- */
function cartaoNuvem() {
  const c = Nuvem.cfg();
  return `<div class="card"><h2>☁️ Painel online (relatórios no celular)</h2>
    <p class="small muted">Este computador manda uma cópia dos números para a nuvem (Supabase). Você vê o relatório do dia no celular, pelo painel online. A loja continua funcionando sem internet.</p>
    <div class="row"><div style="flex:2 1 260px"><label>Endereço do projeto (Project URL)</label><input id="nv-url" value="${esc(c.url)}" placeholder="https://xxxx.supabase.co" ${c.ativo ? 'disabled' : ''}></div>
      <div style="flex:2 1 260px"><label>Chave pública (anon ou publishable)</label><input id="nv-chave" value="${esc(c.chave)}" ${c.ativo ? 'disabled' : ''}></div></div>
    ${c.ativo ? `<p>Conectado como <b>${esc(c.email)}</b> · <span id="nv-status">${esc(Nuvem.texto())}</span></p>
      <div class="row" style="justify-content:flex-start"><button class="btn p" id="nv-agora" style="flex:0 0 auto">Enviar agora</button><button class="btn" id="nv-tudo" style="flex:0 0 auto">Reenviar os últimos 40 dias</button><button class="btn bad" id="nv-off" style="flex:0 0 auto">Desligar</button></div>`
    : `<div class="row"><div><label>E-mail da conta da loja</label><input id="nv-email" value="${esc(c.email)}" autocomplete="off"></div><div><label>Senha da conta da loja</label><input id="nv-senha" type="password" autocomplete="new-password"></div>
      <div style="flex:0 0 auto"><button class="btn p" id="nv-on">Conectar</button></div></div>
      <p class="small muted">A senha não fica guardada: o sistema guarda só a sessão. Use a conta com papel “loja” (não a sua de gestor).</p>`}</div>`;
}
function ligarCartaoNuvem() {
  const on = $('#nv-on');
  if (on) on.onclick = async () => {
    const c = Nuvem.cfg(); c.url = $('#nv-url').value.trim(); c.chave = $('#nv-chave').value.trim();
    if (!/^(https:\/\/.+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)/.test(c.url) || !c.chave) { toast('Preencha o endereço (https://…) e a chave pública', true); return; }
    on.disabled = true;
    try { await Nuvem.entrar($('#nv-email').value.trim(), $('#nv-senha').value); log('nuvem conectada', Nuvem.cfg().email); toast('Conectado. Enviando os números…'); render(); await Nuvem.sincronizar(true); }
    catch (e) { toast('Não conectou: ' + e.message, true); on.disabled = false; }
  };
  $('#nv-agora') && ($('#nv-agora').onclick = () => Nuvem.sincronizar());
  $('#nv-tudo') && ($('#nv-tudo').onclick = () => Nuvem.sincronizar(true));
  $('#nv-off') && ($('#nv-off').onclick = async () => { if (await confirmar('Parar de enviar para o painel online? O que já foi enviado continua lá.')) { await Nuvem.desligar(); log('nuvem desligada'); render(); } });
}
