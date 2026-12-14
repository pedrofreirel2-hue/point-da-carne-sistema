/* Entrada, menu e navegação */
'use strict';

const TELAS = {
  painel: { nome: 'Painel', ic: '🏠', tela: telaPainel, perm: null, grupo: 'Dia a dia' },
  pdv: { nome: 'Vender', ic: '🛒', tela: telaPDV, ligar: ligarPDV, perm: 'pdv.vender', grupo: 'Dia a dia' },
  caixa: { nome: 'Caixa', ic: '💰', tela: telaCaixa, ligar: ligarCaixa, perm: 'caixa.operar', grupo: 'Dia a dia' },
  vendas: { nome: 'Vendas feitas', ic: '🧾', tela: telaVendas, ligar: ligarVendas, perm: 'pdv.vender', grupo: 'Dia a dia' },
  clientes: { nome: 'Clientes e fiado', ic: '👥', tela: telaClientes, ligar: ligarClientes, perm: 'clientes.editar', alt: 'fiado.receber', grupo: 'Dia a dia' },
  produtos: { nome: 'Produtos', ic: '🥩', tela: telaProdutos, ligar: ligarProdutos, perm: 'produtos.ver', grupo: 'Mercadoria' },
  estoque: { nome: 'Estoque', ic: '📦', tela: telaEstoque, ligar: ligarEstoque, perm: 'produtos.ver', grupo: 'Mercadoria' },
  fornecedores: { nome: 'Fornecedores', ic: '🚚', tela: telaFornecedores, ligar: ligarFornecedores, perm: 'clientes.editar', alt: 'estoque.entrada', grupo: 'Mercadoria' },
  financeiro: { nome: 'Financeiro', ic: '📊', tela: telaFinanceiro, ligar: ligarFinanceiro, perm: 'financeiro.ver', grupo: 'Gestão' },
  relatorios: { nome: 'Relatórios', ic: '📈', tela: telaRelatorios, ligar: ligarRelatorios, perm: 'relatorios.ver', grupo: 'Gestão' },
  documentos: { nome: 'Documentos', ic: '📁', tela: telaDocumentos, ligar: ligarDocumentos, perm: 'documentos.ver', grupo: 'Gestão' },
  usuarios: { nome: 'Usuários', ic: '🔑', tela: telaUsuarios, ligar: ligarUsuarios, perm: 'usuarios.gerenciar', grupo: 'Sistema' },
  config: { nome: 'Configurações e backup', ic: '⚙️', tela: telaConfig, ligar: ligarConfig, perm: 'config.editar', grupo: 'Sistema' },
  log: { nome: 'Histórico de ações', ic: '🕑', tela: telaLog, perm: 'log.ver', grupo: 'Sistema' },
};
const podeTela = (t) => !t.perm || pode(t.perm) || (t.alt && pode(t.alt));

function render() {
  const app = $('#app');
  app.onclick = null; app.onchange = null;
  if (!DB.s.usuarios.length) return telaPrimeiroAcesso();
  if (!USER) return telaLogin();
  let rota = (location.hash || '#painel').slice(1);
  if (!TELAS[rota] || !podeTela(TELAS[rota])) rota = 'painel';
  const t = TELAS[rota];
  let menu = '', grupo = '';
  for (const [k, x] of Object.entries(TELAS)) {
    if (!podeTela(x)) continue;
    if (x.grupo !== grupo) { grupo = x.grupo; menu += `<div class="sep">${grupo}</div>`; }
    menu += `<a href="#${k}" class="${k === rota ? 'on' : ''}">${x.ic} ${x.nome}</a>`;
  }
  app.innerHTML = `<div class="layout"><nav class="side"><div class="logo">${esc(DB.s.config.loja)}<small>Gestão do açougue</small></div>${menu}
    <div class="who">${esc(USER.nome)}<br><span class="small">${esc((DB.s.papeis[USER.papel] || {}).nome || '')}</span><br><a href="#" id="sair" style="padding:6px 0">Sair</a><div id="nuvem-status" class="small" style="margin-top:6px">${esc(Nuvem.texto())}</div></div></nav>
    <main class="main">${faixaValidade()}${t.tela()}</main></div>`;
  $('#sair').onclick = (e) => { e.preventDefault(); sair(); };
  if (t.ligar) t.ligar();
}
/* faixa de aviso no topo de todas as telas */
function faixaValidade() {
  const a = alertasValidade(); if (!a.length) return '';
  const venc = a.filter(x => x.dias < 0).length, prox = a.length - venc;
  return `<div class="alert ${venc ? 'bad' : 'warn'}">⚠️ ${venc ? `<b>${venc} produto(s) vencido(s)</b>` : ''}${venc && prox ? ' e ' : ''}${prox ? `${prox} vencendo em até ${DB.s.config.alertaValidadeDias} dia(s)` : ''}. <a href="#estoque">Ver no estoque →</a></div>`;
}
function avisoValidadeAoEntrar() {
  const a = alertasValidade(); if (!a.length) return;
  modal({ titulo: '⚠️ Validade dos produtos', ok: 'Ver no estoque', cancelar: 'Depois', wide: true,
    corpo: `<table>${a.map(x => `<tr><td>${esc(x.produto.nome)}</td><td class="n">${num(x.qtd)} ${x.produto.unidade}</td><td>${dataBR(x.validade)}</td><td>${tagValidade(x.dias)}</td></tr>`).join('')}</table>`,
    onOk: () => { location.hash = '#estoque'; } });
}
function sair() {
  if (PDV.itens.length && !confirm('Há uma venda em andamento. Sair mesmo assim?')) return;
  log('saiu'); DB.salvar(); USER = null; sessionStorage.removeItem('uid'); location.hash = ''; render();
}
function telaPrimeiroAcesso() {
  $('#app').innerHTML = `<div class="login card"><h1>Bem-vindo ao sistema do açougue</h1><p class="muted">Primeiro acesso: crie o usuário do <b>Gestor</b> (você). Ele pode tudo e cadastra os outros.</p>
    <label>Seu nome</label><input id="pa-n"><label>Usuário para entrar</label><input id="pa-l" autocomplete="off"><label>Senha (mínimo 4)</label><input id="pa-s" type="password">
    <label>Repita a senha</label><input id="pa-s2" type="password"><button class="btn p big" id="pa-ok" style="width:100%;margin-top:14px">Criar e entrar</button></div>`;
  $('#pa-ok').onclick = async () => {
    const n = $('#pa-n').value.trim(), l = $('#pa-l').value.trim(), s = $('#pa-s').value;
    if (!n || !l || s.length < 4) { toast('Preencha tudo (senha com 4 ou mais)', true); return; }
    if (s !== $('#pa-s2').value) { toast('As senhas não batem', true); return; }
    const u = { id: uid(), nome: n, login: l, papel: 'gestor', ativo: true, salt: uid(), criado: agora() };
    u.hash = await hashSenha(s, u.salt); DB.s.usuarios.push(u); USER = u; sessionStorage.setItem('uid', u.id);
    log('primeiro acesso', 'Gestor criado'); await DB.salvarJa(); location.hash = '#produtos'; render();
  };
}
function telaLogin() {
  $('#app').innerHTML = `<div class="login card"><h1>${esc(DB.s.config.loja)}</h1><p class="muted">Entre com seu usuário.</p>
    <label>Usuário</label><input id="lg-l" autocomplete="username"><label>Senha</label><input id="lg-s" type="password" autocomplete="current-password">
    <button class="btn p big" id="lg-ok" style="width:100%;margin-top:14px">Entrar</button></div>`;
  const entrar = async () => {
    const u = await conferirSenha($('#lg-l').value, $('#lg-s').value);
    if (!u) { toast('Usuário ou senha errados', true); return; }
    USER = u; sessionStorage.setItem('uid', u.id); log('entrou'); DB.salvar(); render(); avisoValidadeAoEntrar();
  };
  $('#lg-ok').onclick = entrar;
  $('#lg-s').onkeydown = (e) => { if (e.key === 'Enter') entrar(); };
  $('#lg-l').focus();
}

window.addEventListener('hashchange', render);
document.addEventListener('keydown', (e) => {
  if (e.key === 'F2' && USER && (location.hash === '#pdv')) { e.preventDefault(); if (!$('.mback')) finalizarVenda(); }
});
/* O leitor de código "digita" muito rápido: se ninguém está num campo, manda o código para o caixa */
(function capturaLeitor() {
  let buf = '', ult = 0;
  document.addEventListener('keydown', (e) => {
    const alvo = e.target.tagName;
    if (alvo === 'INPUT' || alvo === 'TEXTAREA' || alvo === 'SELECT' || $('.mback')) return;
    const t = Date.now(); if (t - ult > 60) buf = ''; ult = t;
    if (e.key === 'Enter' && buf.length >= 6) {
      if (location.hash === '#pdv') processarCodigo(buf);
      buf = ''; return;
    }
    if (/^\d$/.test(e.key)) buf += e.key;
  });
})();
window.addEventListener('beforeunload', () => { DB.salvarJa(); });

(async function iniciar() {
  try { await DB.carregar(); }
  catch (e) { $('#app').innerHTML = `<div class="login card"><h1>Não consegui abrir os dados</h1><p>${esc(e)}</p><p>Use o Chrome ou o Edge atualizados, fora da janela anônima.</p></div>`; return; }
  const id = sessionStorage.getItem('uid'); if (id) USER = DB.usuario(id) || null;
  if (USER && USER.ativo === false) USER = null;
  render();
  if (USER) avisoValidadeAoEntrar();
  /* o leitor serial manda o código para o caixa, ou para o campo onde o cursor está */
  aoLerCodigoSerial = (cod) => {
    if ($('.mback')) { const i = document.activeElement; if (i && i.tagName === 'INPUT') { i.value = cod; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } return; }
    if (location.hash === '#pdv') return processarCodigo(cod);
    const i = document.activeElement;
    if (i && i.tagName === 'INPUT') { i.value = cod; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
    else { location.hash = '#pdv'; setTimeout(() => processarCodigo(cod), 100); }
  };
  if (localStorage.getItem('leitor-serial') === '1') conectarLeitorSerial(false);
  reconectarBalanca();
  Nuvem.agendar(3000);
  /* confere a validade a cada hora, para quem deixa o sistema aberto o dia todo */
  setInterval(() => { if (USER && !$('.mback') && location.hash !== '#pdv') render(); }, 3600000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
