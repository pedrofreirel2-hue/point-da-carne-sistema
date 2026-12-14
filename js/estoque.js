/* Produtos, estoque, validade e desossa */
'use strict';

const FP = { busca: '', cat: '' };
function telaProdutos() {
  const q = FP.busca.toLowerCase();
  const lista = DB.s.produtos.filter(p => (!q || p.nome.toLowerCase().includes(q) || (p.codigo || '').includes(q) || String(p.plu || '') === q) && (!FP.cat || p.categoria === FP.cat))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const ed = pode('produtos.editar');
  return `<div class="top"><h1>Produtos</h1><div class="row" style="flex:0 0 auto">
    ${ed ? `<button class="btn p" id="np">+ Novo produto</button>` : ''}<button class="btn" id="etq">Imprimir etiquetas</button><button class="btn" id="exp-p">Exportar planilha</button></div></div>
  <div class="card"><div class="row"><div style="flex:3 1 260px"><label>Buscar (nome, código de barras ou código da balança)</label><input id="fp-b" value="${esc(FP.busca)}" placeholder="Pode passar o leitor aqui"></div>
    <div><label>Categoria</label><select id="fp-c">${opcoes(DB.s.config.categorias, FP.cat, 'Todas')}</select></div></div></div>
  <div class="card tbl"><table><thead><tr><th>Produto</th><th>Categoria</th><th>Código de barras</th><th>Balança</th><th class="n">Custo</th><th class="n">Preço</th><th class="n">Margem</th><th class="n">Estoque</th><th>Validade</th><th></th></tr></thead><tbody>
  ${lista.map(p => {
    const marg = p.preco > 0 ? (p.preco - (p.custo || 0)) / p.preco * 100 : 0;
    const baixo = p.estoqueMin > 0 && p.estoque <= p.estoqueMin;
    return `<tr${p.ativo === false ? ' class="muted"' : ''}><td><b>${esc(p.nome)}</b>${p.ativo === false ? ' <span class="tag">inativo</span>' : ''}</td><td>${esc(p.categoria)}</td><td class="small">${esc(p.codigo)}</td><td>${esc(p.plu || '')}</td>
      <td class="n">${brl(p.custo)}</td><td class="n">${brl(p.preco)}/${p.unidade}</td><td class="n"><span class="tag ${marg < 15 ? 'bad' : marg < 25 ? 'warn' : 'ok'}">${num(marg, 1)}%</span></td>
      <td class="n"><span class="${baixo ? 'tag bad' : ''}">${num(p.estoque)} ${p.unidade}</span></td>
      <td>${p.validade ? (() => { const d = diasAte(p.validade); return d <= DB.s.config.alertaValidadeDias ? dataBR(p.validade) + ' ' + tagValidade(d) : dataBR(p.validade); })() : '<span class="muted small">—</span>'}</td>
      <td class="right">${ed ? `<button class="btn sm" data-ed="${p.id}">Editar</button>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="10" class="muted">Nenhum produto. Clique em “+ Novo produto”.</td></tr>'}
  </tbody></table></div>`;
}
function ligarProdutos() {
  const b = $('#fp-b'); b.focus(); b.setSelectionRange(b.value.length, b.value.length);
  b.oninput = (e) => { FP.busca = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#fp-b'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#fp-c').onchange = (e) => { FP.cat = e.target.value; render(); };
  $('#np') && ($('#np').onclick = () => editarProduto());
  $('#etq').onclick = etiquetas;
  $('#exp-p').onclick = () => baixar('produtos.csv', csv([['Nome', 'Categoria', 'Código', 'Balança', 'Unidade', 'Custo', 'Preço', 'Estoque', 'Mínimo'],
    ...DB.s.produtos.map(p => [p.nome, p.categoria, p.codigo, p.plu, p.unidade, num(p.custo, 2), num(p.preco, 2), num(p.estoque), num(p.estoqueMin)])]), 'text/csv');
  $('#app').onclick = (e) => { const x = e.target.closest('[data-ed]'); if (x) editarProduto(DB.produto(x.dataset.ed)); };
}
function editarProduto(p) {
  const novo = !p;
  p = p || { unidade: 'kg', categoria: DB.s.config.categorias[0], ativo: true, controlaValidade: true, estoque: 0, estoqueMin: 0 };
  modal({ titulo: novo ? 'Novo produto' : 'Editar produto', wide: true,
    corpo: `<div class="row"><div style="flex:3 1 260px"><label>Nome</label><input name="nome" value="${esc(p.nome || '')}" placeholder="ex.: Picanha bovina"></div>
      <div><label>Categoria</label><select name="categoria">${opcoes(DB.s.config.categorias, p.categoria)}</select></div></div>
    <div class="row"><div style="flex:2 1 220px"><label>Código de barras (passe o leitor; vazio = o sistema cria)</label><input name="codigo" value="${esc(p.codigo || '')}" data-noenter></div>
      <div><label>Código na balança (PLU)</label><input name="plu" value="${esc(p.plu || '')}" placeholder="ex.: 0012"></div>
      <div><label>Vende por</label><select name="unidade">${opcoes([['kg', 'Quilo (kg)'], ['un', 'Unidade']], p.unidade)}</select></div></div>
    <div class="row"><div><label>Custo (R$ por kg/un)</label><input name="custo" inputmode="decimal" value="${p.custo != null ? num(p.custo, 2) : ''}"></div>
      <div><label>Preço de venda</label><input name="preco" inputmode="decimal" value="${p.preco != null ? num(p.preco, 2) : ''}"></div>
      <div><label>Estoque mínimo (alerta)</label><input name="estoqueMin" inputmode="decimal" value="${num(p.estoqueMin)}"></div>
      ${novo ? `<div><label>Estoque inicial</label><input name="estoque" inputmode="decimal" value="0"></div>` : ''}
      <div><label>Data de validade</label><input type="date" name="validade" value="${esc(p.validade || '')}"></div></div>
    <p class="small muted">A validade gera aviso ${DB.s.config.alertaValidadeDias} dia(s) antes (muda em Configurações) e aviso de vencido. Produto vencido fica travado no caixa: só vende com a senha de um gerente.</p>
    <div class="row"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="controlaValidade" style="width:auto" ${p.controlaValidade ? 'checked' : ''}> Controlar validade por lote</label>
      <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="ativo" style="width:auto" ${p.ativo !== false ? 'checked' : ''}> Ativo (aparece no caixa)</label></div>
    <p class="small muted" id="marg"></p>`,
    onOk: (el) => {
      const d = formDados(el);
      if (!d.nome.trim()) { toast('Dê um nome ao produto', true); return false; }
      d.codigo = d.codigo.trim();
      if (d.codigo && DB.s.produtos.some(x => x.codigo === d.codigo && x.id !== p.id)) { toast('Já existe produto com esse código de barras', true); return false; }
      if (d.plu && DB.s.produtos.some(x => x.plu && +x.plu === +d.plu && x.id !== p.id)) { toast('Já existe produto com esse código de balança', true); return false; }
      const antes = { preco: p.preco, custo: p.custo };
      Object.assign(p, { nome: d.nome.trim(), categoria: d.categoria, codigo: d.codigo || p.codigo || novoCodigoInterno(), plu: d.plu.trim(), unidade: d.unidade,
        custo: r2(parseNum(d.custo)), preco: r2(parseNum(d.preco)), validade: d.validade || '', estoqueMin: r3(parseNum(d.estoqueMin)), controlaValidade: d.controlaValidade, ativo: d.ativo });
      if (novo) {
        p.id = uid(); p.estoque = 0; p.criado = agora(); p.historicoPreco = []; DB.s.produtos.push(p);
        const ini = r3(parseNum(d.estoque)); if (ini) moverEstoque(p.id, ini, 'ajuste', { obs: 'Estoque inicial' });
        log('produto criado', p.nome);
      } else {
        if (antes.preco !== p.preco || antes.custo !== p.custo) { (p.historicoPreco = p.historicoPreco || []).push({ data: agora(), ...antes, usuarioId: USER.id }); }
        log('produto alterado', `${p.nome}${antes.preco !== p.preco ? ` · preço ${brl(antes.preco)} → ${brl(p.preco)}` : ''}`);
      }
      DB.salvar(); render();
    } });
}
function etiquetas() {
  const prods = DB.s.produtos.filter(p => p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
  modal({ titulo: 'Etiquetas de gôndola com código de barras', wide: true, ok: 'Imprimir',
    corpo: `<p class="muted small">Marque os produtos e quantas etiquetas de cada.</p><div class="tbl" style="max-height:50vh"><table>${prods.map(p => `<tr><td>${esc(p.nome)}</td><td>${brl(p.preco)}/${p.unidade}</td><td style="width:90px"><input name="q_${p.id}" inputmode="numeric" placeholder="0"></td></tr>`).join('')}</table></div>`,
    onOk: (el) => {
      let html = '<div style="display:flex;flex-wrap:wrap;gap:8px">';
      prods.forEach(p => { const q = parseInt($(`[name=q_${p.id}]`, el).value) || 0; for (let i = 0; i < q; i++) html += `<div style="border:1px dashed #999;padding:6px;width:62mm;text-align:center;font-family:Arial"><b>${esc(p.nome)}</b><br><span style="font-size:18px;font-weight:700">${brl(p.preco)}/${p.unidade}</span><br>${eanSVG(p.codigo, 1.6, 40)}</div>`; });
      imprimir(html + '</div>');
    } });
}

/* ---------- Estoque ---------- */
let ABA_EST = 'resumo';
function telaEstoque() {
  const abas = [['resumo', 'Resumo e alertas'], ['entrada', 'Entrada de mercadoria'], ['perda', 'Perdas e ajustes'], ['inventario', 'Inventário (contagem)'], ['desossa', 'Desossa e rendimento'], ['mov', 'Movimentos']];
  let corpo = '';
  if (ABA_EST === 'resumo') {
    const venc = alertasValidade(), baixo = estoqueBaixo();
    const valor = DB.s.produtos.reduce((s, p) => s + Math.max(0, p.estoque || 0) * (p.custo || 0), 0);
    corpo = `<div class="grid g3"><div class="card kpi"><div class="l">Valor do estoque (a custo)</div><div class="v">${brl(valor)}</div></div>
      <div class="card kpi"><div class="l">Produtos abaixo do mínimo</div><div class="v">${baixo.length}</div></div>
      <div class="card kpi"><div class="l">Vencidos / vencendo em até ${DB.s.config.alertaValidadeDias} dias</div><div class="v"><span style="color:var(--bad)">${venc.filter(l => l.dias < 0).length}</span> / <span style="color:var(--warn)">${venc.filter(l => l.dias >= 0).length}</span></div></div></div>
      <div class="grid g2"><div class="card tbl"><h2>Validade (primeiro que vence, primeiro que sai)</h2><table>${venc.map(l => `<tr><td>${esc(l.produto.nome)}</td><td class="n">${num(l.qtd)} ${l.produto.unidade}</td><td>${dataBR(l.validade)}</td><td>${tagValidade(l.dias)}</td>
        <td>${pode('estoque.ajuste') ? (l.origem === 'lote' ? `<button class="btn sm" data-baixalote="${l.id}">Dar baixa</button>` : `<button class="btn sm" data-baixaprod="${l.id}">Dar baixa</button>`) : ''}</td></tr>`).join('') || '<tr><td class="muted">Nada vencendo. 👍</td></tr>'}</table></div>
      <div class="card tbl"><h2>Repor (abaixo do mínimo)</h2><table>${baixo.map(p => `<tr><td>${esc(p.nome)}</td><td class="n">${num(p.estoque)} / mín. ${num(p.estoqueMin)} ${p.unidade}</td></tr>`).join('') || '<tr><td class="muted">Tudo acima do mínimo.</td></tr>'}</table></div></div>`;
  }
  if (ABA_EST === 'entrada') corpo = formEntrada();
  if (ABA_EST === 'perda') corpo = formPerda();
  if (ABA_EST === 'inventario') corpo = formInventario();
  if (ABA_EST === 'desossa') corpo = telaDesossa();
  if (ABA_EST === 'mov') {
    const mv = DB.s.movEstoque.slice().reverse().slice(0, 400);
    corpo = `<div class="card tbl"><table><thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th class="n">Qtd</th><th>Ref./Obs.</th><th>Quem</th></tr></thead><tbody>
      ${mv.map(m => { const p = DB.produto(m.produtoId) || { nome: '?' }; return `<tr><td>${horaBR(m.data)}</td><td>${esc(p.nome)}</td><td>${esc(m.tipo)}</td><td class="n" style="color:${m.qtd < 0 ? 'var(--bad)' : 'var(--ok)'}">${m.qtd > 0 ? '+' : ''}${num(m.qtd)}</td><td class="small">${esc(m.ref)} ${esc(m.obs)}</td><td class="small">${esc(nomeUsuario(m.usuarioId))}</td></tr>`; }).join('') || '<tr><td class="muted">Sem movimentos.</td></tr>'}</tbody></table></div>`;
  }
  return `<div class="top"><h1>Estoque</h1></div><div class="tabs">${abas.map(([k, n]) => `<button data-aba="${k}" class="${ABA_EST === k ? 'on' : ''}">${n}</button>`).join('')}</div>${corpo}`;
}
const prodOpts = (sel) => opcoes(DB.s.produtos.filter(p => p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome)).map(p => [p.id, `${p.nome} (${p.unidade})`]), sel, 'Escolha…');
function linhaEntrada() {
  return `<tr class="ln"><td style="min-width:220px"><select name="prod">${prodOpts()}</select></td><td><input name="qtd" inputmode="decimal" placeholder="Qtd"></td><td><input name="custo" inputmode="decimal" placeholder="Custo unit."></td><td><input name="val" type="date"></td><td><button class="btn sm bad" data-rmln>✕</button></td></tr>`;
}
function formEntrada() {
  if (!pode('estoque.entrada')) return '<div class="alert warn">Você não tem permissão para lançar entradas.</div>';
  return `<div class="card"><h2>Entrada de mercadoria (compra)</h2>
    <div class="row"><div><label>Fornecedor</label><select id="en-forn">${opcoes(DB.s.fornecedores.map(f => [f.id, f.nome]), '', '— sem fornecedor —')}</select></div>
      <div><label>Nº da nota</label><input id="en-nota"></div><div><label>Data</label><input type="date" id="en-data" value="${hoje()}"></div></div>
    <div class="row" style="margin-top:8px"><div style="flex:3 1 260px"><label>Passe o leitor para achar o produto</label><input id="en-scan" placeholder="Código de barras…" data-noenter></div></div>
    <div class="tbl" style="margin-top:8px"><table><thead><tr><th>Produto</th><th>Quantidade</th><th>Custo por kg/un</th><th>Validade</th><th></th></tr></thead><tbody id="en-l">${linhaEntrada()}</tbody></table></div>
    <button class="btn sm" id="en-add">+ Linha</button>
    <div class="row" style="margin-top:12px">
      <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="en-custo" style="width:auto" checked> Atualizar o custo do produto (custo médio)</label>
      ${pode('financeiro.editar') ? `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="en-fin" style="width:auto" checked> Criar conta a pagar</label><div><label>Vencimento</label><input type="date" id="en-venc" value="${addDias(hoje(), 7)}"></div>` : ''}
    </div>
    <div class="right" style="margin-top:10px"><b id="en-tot">Total: R$ 0,00</b> <button class="btn p" id="en-ok">Lançar entrada</button></div></div>`;
}
function formPerda() {
  if (!pode('estoque.ajuste')) return '<div class="alert warn">Você não tem permissão para lançar perdas.</div>';
  return `<div class="card"><h2>Perda, quebra ou ajuste</h2><p class="muted small">Tudo o que sai do estoque sem ser venda. Isso aparece no relatório de perdas.</p>
    <div class="row"><div style="flex:2 1 240px"><label>Produto</label><select id="pd-p">${prodOpts()}</select></div><div><label>Quantidade que saiu</label><input id="pd-q" inputmode="decimal"></div>
    <div><label>Motivo</label><select id="pd-m">${opcoes(MOTIVOS_PERDA)}</select></div></div>
    <label style="margin-top:8px">Observação</label><input id="pd-o"><div class="right" style="margin-top:10px"><button class="btn p" id="pd-ok">Lançar perda</button></div></div>`;
}
function formInventario() {
  if (!pode('estoque.ajuste')) return '<div class="alert warn">Você não tem permissão para fazer inventário.</div>';
  const prods = DB.s.produtos.filter(p => p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
  return `<div class="card"><h2>Inventário</h2><p class="muted small">Pese e conte o que tem. Deixe em branco o que não contou. O sistema ajusta a diferença.</p>
    <div class="tbl"><table><thead><tr><th>Produto</th><th class="n">No sistema</th><th>Contado</th></tr></thead><tbody>
    ${prods.map(p => `<tr><td>${esc(p.nome)}</td><td class="n">${num(p.estoque)} ${p.unidade}</td><td style="width:140px"><input data-inv="${p.id}" inputmode="decimal"></td></tr>`).join('')}</tbody></table></div>
    <div class="right" style="margin-top:10px"><button class="btn p" id="inv-ok">Ajustar estoque</button></div></div>`;
}
function ligarEstoque() {
  $('#app').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.aba) { ABA_EST = b.dataset.aba; render(); return; }
    if (b.dataset.rmln != null) { b.closest('tr').remove(); totEntrada(); }
    if (b.id === 'en-add') { $('#en-l').insertAdjacentHTML('beforeend', linhaEntrada()); }
    if (b.id === 'en-ok') lancarEntrada();
    if (b.id === 'pd-ok') {
      const p = DB.produto($('#pd-p').value), q = r3(parseNum($('#pd-q').value));
      if (!p || q <= 0) { toast('Escolha o produto e a quantidade', true); return; }
      moverEstoque(p.id, -q, 'perda', { obs: $('#pd-m').value + ($('#pd-o').value ? ' · ' + $('#pd-o').value : '') });
      log('perda', `${p.nome} ${num(q)} ${p.unidade} · ${$('#pd-m').value}`); DB.salvar(); toast('Perda lançada'); render();
    }
    if (b.id === 'inv-ok') {
      let n = 0;
      $$('[data-inv]').forEach(i => { if (i.value.trim() === '') return; const p = DB.produto(i.dataset.inv); const dif = r3(parseNum(i.value) - (p.estoque || 0)); if (dif) { moverEstoque(p.id, dif, 'inventário', { obs: `Contado ${num(parseNum(i.value))}` }); n++; } });
      log('inventário', `${n} produtos ajustados`); DB.salvar(); toast(`${n} produtos ajustados`); render();
    }
    if (b.dataset.baixalote) {
      const l = DB.s.lotes.find(x => x.id === b.dataset.baixalote), p = DB.produto(l.produtoId);
      if (!(await confirmar(`Dar baixa como perda (vencido) em ${num(l.qtd)} ${p.unidade} de ${esc(p.nome)}?`))) return;
      const q = l.qtd; p.estoque = r3(p.estoque - q); l.qtd = 0;
      DB.s.movEstoque.push({ id: uid(), data: agora(), produtoId: p.id, tipo: 'perda', qtd: -q, custo: p.custo, ref: '', obs: 'Vencido · lote ' + dataBR(l.validade), usuarioId: USER.id });
      log('perda', `${p.nome} ${num(q)} · vencido`); DB.salvar(); render();
    }
    if (b.dataset.baixaprod) {
      const p = DB.produto(b.dataset.baixaprod);
      if (!(await confirmar(`Dar baixa como perda (vencido) em todo o estoque de ${esc(p.nome)} (${num(p.estoque)} ${p.unidade})?`))) return;
      const q = p.estoque; moverEstoque(p.id, -q, 'perda', { obs: 'Vencido · validade ' + dataBR(p.validade) });
      p.validade = ''; log('perda', `${p.nome} ${num(q)} · vencido`); DB.salvar(); render();
    }
    if (b.dataset.desossa === 'nova') novaDesossa();
  };
  const scan = $('#en-scan');
  if (scan) {
    scan.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return; e.preventDefault();
      const c = scan.value.trim(); scan.value = '';
      const p = DB.s.produtos.find(x => x.codigo === c || (x.plu && +x.plu === +c));
      if (!p) { toast('Código não cadastrado', true); return; }
      let ln = $$('#en-l tr').find(tr => !$('[name=prod]', tr).value);
      if (!ln) { $('#en-l').insertAdjacentHTML('beforeend', linhaEntrada()); ln = $('#en-l tr:last-child'); }
      $('[name=prod]', ln).value = p.id; $('[name=custo]', ln).value = p.custo ? num(p.custo, 2) : ''; $('[name=qtd]', ln).focus();
    });
    $('#en-l').addEventListener('input', totEntrada);
  }
}
function totEntrada() {
  const t = $$('#en-l tr').reduce((s, tr) => s + parseNum($('[name=qtd]', tr).value) * parseNum($('[name=custo]', tr).value), 0);
  $('#en-tot') && ($('#en-tot').textContent = 'Total: ' + brl(t));
}
function lancarEntrada() {
  const linhas = $$('#en-l tr').map(tr => ({ p: DB.produto($('[name=prod]', tr).value), q: r3(parseNum($('[name=qtd]', tr).value)), c: r2(parseNum($('[name=custo]', tr).value)), v: $('[name=val]', tr).value })).filter(l => l.p && l.q > 0);
  if (!linhas.length) { toast('Preencha ao menos uma linha', true); return; }
  const forn = $('#en-forn').value, nota = $('#en-nota').value, ref = 'Nota ' + (nota || 's/n');
  const entradaId = uid(); let total = 0;
  linhas.forEach(l => {
    if ($('#en-custo').checked && l.c > 0) {
      const est = Math.max(0, l.p.estoque || 0);
      l.p.custo = r2(est + l.q > 0 ? (est * (l.p.custo || 0) + l.q * l.c) / (est + l.q) : l.c);
    }
    moverEstoque(l.p.id, l.q, 'entrada', { ref, custo: l.c, obs: forn ? (DB.fornecedor(forn) || {}).nome : '' });
    if (l.v || l.p.controlaValidade) DB.s.lotes.push({ id: uid(), produtoId: l.p.id, qtd: l.q, validade: l.v || '', entradaId, data: agora() });
    total += l.q * l.c;
  });
  total = r2(total);
  if ($('#en-fin') && $('#en-fin').checked && total > 0) {
    DB.s.financeiro.push({ id: uid(), tipo: 'saida', descricao: `Compra · ${ref}`, categoria: 'Compra de carne', valor: total, vencimento: $('#en-venc').value || hoje(), pago: false, fornecedorId: forn, origem: 'compra', criado: agora(), usuarioId: USER.id });
  }
  log('entrada de mercadoria', `${ref} · ${linhas.length} itens · ${brl(total)}`); DB.salvar(); toast('Entrada lançada'); ABA_EST = 'resumo'; render();
}

/* ---------- Desossa: peça inteira vira cortes ---------- */
function telaDesossa() {
  const l = DB.s.desossas.slice().reverse();
  return `<div class="card"><div class="top"><div><h2>Desossa e rendimento</h2><p class="muted small" style="margin:0">Lance a peça que entrou (ex.: traseiro, 80 kg) e quanto saiu de cada corte. O sistema calcula o rendimento, a perda e o custo real de cada corte.</p></div>
    ${pode('estoque.desossa') ? `<button class="btn p" data-desossa="nova">+ Nova desossa</button>` : ''}</div>
    <div class="tbl"><table><thead><tr><th>Data</th><th>Peça</th><th class="n">Peso</th><th class="n">Custo</th><th class="n">Rendimento</th><th class="n">Perda (osso/sebo)</th><th>Cortes</th></tr></thead><tbody>
    ${l.map(d => `<tr><td>${dataBR(d.data)}</td><td>${esc(d.descricao)}</td><td class="n">${num(d.peso)} kg</td><td class="n">${brl(d.custoTotal)}</td><td class="n"><b>${num(d.rendimento, 1)}%</b></td><td class="n">${num(d.peso - d.pesoCortes)} kg</td>
      <td class="small">${d.cortes.map(c => `${esc((DB.produto(c.produtoId) || {}).nome)} ${num(c.qtd)}kg (${brl(c.custoKg)}/kg)`).join('<br>')}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhuma desossa lançada.</td></tr>'}</tbody></table></div></div>`;
}
function novaDesossa() {
  const linha = () => `<tr><td><select name="cp">${prodOpts()}</select></td><td><input name="cq" inputmode="decimal" placeholder="kg"></td></tr>`;
  const m = modal({ titulo: 'Nova desossa', wide: true, ok: 'Lançar desossa',
    corpo: `<div class="row"><div style="flex:2 1 220px"><label>Peça (descrição)</label><input name="desc" placeholder="ex.: Traseiro boi · Frigorífico X"></div>
      <div><label>Peso da peça (kg)</label><input name="peso" inputmode="decimal"></div><div><label>Custo total da peça (R$)</label><input name="custo" inputmode="decimal"></div></div>
      <div class="row"><div><label>A peça já está no estoque como produto? (opcional: dá baixa)</label><select name="orig">${prodOpts()}</select></div></div>
      <h3 style="margin-top:10px">Cortes que saíram</h3><table><thead><tr><th>Corte (produto)</th><th>Peso (kg)</th></tr></thead><tbody id="ds-l">${linha()}${linha()}${linha()}</tbody></table>
      <button class="btn sm" id="ds-add" type="button">+ Corte</button>
      <p class="small muted">Lance <b>todos</b> os cortes que saíram da peça: o custo total é dividido entre eles pelo valor de venda de cada um (corte nobre carrega mais custo). Osso e sebo entram como perda.</p>`,
    onOk: (el) => {
      const peso = r3(parseNum($('[name=peso]', el).value)), custo = r2(parseNum($('[name=custo]', el).value));
      const cortes = $$('#ds-l tr', el).map(tr => ({ p: DB.produto($('[name=cp]', tr).value), q: r3(parseNum($('[name=cq]', tr).value)) })).filter(c => c.p && c.q > 0);
      if (peso <= 0 || !cortes.length) { toast('Informe o peso da peça e ao menos um corte', true); return false; }
      const pesoCortes = r3(cortes.reduce((s, c) => s + c.q, 0));
      if (pesoCortes > peso) { toast('Os cortes pesam mais que a peça. Confira.', true); return false; }
      const valorVenda = cortes.reduce((s, c) => s + c.q * (c.p.preco || 1), 0);
      const reg = { id: uid(), data: agora(), descricao: $('[name=desc]', el).value || 'Peça', peso, custoTotal: custo, pesoCortes, rendimento: r2(pesoCortes / peso * 100), cortes: [], usuarioId: USER.id };
      const orig = $('[name=orig]', el).value;
      if (orig) moverEstoque(orig, -peso, 'desossa (saída)', { ref: reg.descricao });
      cortes.forEach(c => {
        const parte = custo * (c.q * (c.p.preco || 1)) / valorVenda;
        const custoKg = r2(parte / c.q);
        const est = Math.max(0, c.p.estoque || 0);
        if (custo > 0) c.p.custo = r2(est + c.q > 0 ? (est * (c.p.custo || 0) + c.q * custoKg) / (est + c.q) : custoKg);
        moverEstoque(c.p.id, c.q, 'desossa (entrada)', { ref: reg.descricao, custo: custoKg });
        if (c.p.controlaValidade) DB.s.lotes.push({ id: uid(), produtoId: c.p.id, qtd: c.q, validade: '', entradaId: reg.id, data: agora() });
        reg.cortes.push({ produtoId: c.p.id, qtd: c.q, custoKg });
      });
      DB.s.desossas.push(reg); log('desossa', `${reg.descricao} · rendimento ${num(reg.rendimento, 1)}%`); DB.salvar(); render();
    } });
  $('#ds-add', m).onclick = () => $('#ds-l', m).insertAdjacentHTML('beforeend', linha());
}
