/* PDV (frente de caixa), caixa e vendas */
'use strict';

const PDV = { itens: [], clienteId: '', descontoGeral: 0 };

function telaPDV() {
  const cx = caixaAberto();
  const total = totalPDV();
  return `
  <div class="top"><h1>Vender</h1>
    <div class="row" style="flex:0 0 auto">
      <span class="small">⚖️ ${BAL.conectada ? '<span id="pdv-peso">' + textoPeso() + '</span>' : '<a href="#config">conectar balança</a>'}</span>
      ${cx ? `<span class="tag ok">Caixa nº ${cx.numero} aberto</span>` : `<span class="tag bad">Caixa fechado</span> <a class="btn sm" href="#caixa">Abrir caixa</a>`}
    </div></div>
  ${!cx ? `<div class="alert warn">Abra o caixa antes de vender (menu Caixa). Você pode montar a venda, mas só finaliza com o caixa aberto.</div>` : ''}
  <div class="pdv">
    <div>
      <div class="card">
        <div class="row">
          <div style="flex:4 1 300px"><label>Passe o leitor, digite o código ou o nome do produto (use 3*código para quantidade)</label>
            <input id="scan" class="scan" autocomplete="off" placeholder="Código de barras ou nome…"></div>
          ${'BarcodeDetector' in window ? `<div style="flex:0 0 auto"><button class="btn" id="btn-cam">📷 Câmera</button></div>` : ''}
        </div>
        <div id="busca-res"></div>
      </div>
      <div class="card tbl">
        <table><thead><tr><th>#</th><th>Produto</th><th class="n">Qtd</th><th class="n">Preço</th><th class="n">Desc.</th><th class="n">Total</th><th></th></tr></thead>
        <tbody>${PDV.itens.length ? PDV.itens.map((it, i) => `<tr>
          <td>${i + 1}</td><td>${esc(it.nome)}</td>
          <td class="n">${num(it.qtd)} ${it.unidade}</td><td class="n">${brl(it.preco)}</td>
          <td class="n">${it.desconto ? brl(it.desconto) : ''}</td><td class="n"><b>${brl(it.total)}</b></td>
          <td class="right"><button class="btn sm" data-qtd="${i}">Qtd</button> <button class="btn sm" data-desc="${i}">Desc.</button> <button class="btn sm bad" data-rm="${i}">✕</button></td></tr>`).join('')
          : `<tr><td colspan="7" class="muted">Nenhum item ainda. Passe o primeiro produto.</td></tr>`}</tbody></table>
      </div>
    </div>
    <div>
      <div class="total-box"><div class="small">TOTAL</div><div class="v">${brl(total)}</div>
        <div class="small">${PDV.itens.length} itens${PDV.descontoGeral ? ` · desconto ${brl(PDV.descontoGeral)}` : ''}</div></div>
      <div class="card" style="margin-top:14px">
        <label>Cliente (opcional; obrigatório para fiado)</label>
        <select id="pdv-cli">${opcoes(DB.s.clientes.map(c => [c.id, c.nome]), PDV.clienteId, '— sem cliente —')}</select>
        <div class="row" style="margin-top:10px">
          <button class="btn" id="pdv-desc">Desconto na venda</button>
          <button class="btn bad" id="pdv-limpar">Limpar</button>
        </div>
        <button class="btn ok big" id="pdv-fin" style="width:100%;margin-top:12px" ${PDV.itens.length ? '' : 'disabled'}>Finalizar (F2)</button>
        <p class="small muted">Atalhos: F2 finaliza · Esc limpa a busca · Enter com o campo vazio finaliza.</p>
      </div>
    </div>
  </div>`;
}
function totalPDV() { return r2(Math.max(0, PDV.itens.reduce((s, i) => s + i.total, 0) - PDV.descontoGeral)); }
function recalcItem(it) { it.total = r2(Math.max(0, (it.totalFixo != null ? it.totalFixo : it.qtd * it.preco) - (it.desconto || 0))); }

function ligarPDV() {
  const scan = $('#scan'); scan.focus();
  scan.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); processarCodigo(scan.value.trim()); }
    if (e.key === 'Escape') { scan.value = ''; $('#busca-res').innerHTML = ''; }
  });
  scan.addEventListener('input', () => {
    const t = scan.value.trim();
    if (t.length >= 2 && !/^\d+$/.test(t.replace('*', ''))) mostrarBusca(t); else $('#busca-res').innerHTML = '';
  });
  $('#btn-cam') && ($('#btn-cam').onclick = () => lerPelaCamera(c => processarCodigo(c)));
  $('#pdv-cli').onchange = (e) => { PDV.clienteId = e.target.value; };
  $('#pdv-limpar').onclick = async () => { if (PDV.itens.length && !(await confirmar('Limpar a venda em andamento?'))) return; PDV.itens = []; PDV.descontoGeral = 0; PDV.clienteId = ''; render(); };
  $('#pdv-desc').onclick = descontoGeral;
  $('#pdv-fin').onclick = finalizarVenda;
  $('#app').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rm != null) {
      const ok = await autorizar('pdv.cancelarItem', 'Tirar item da venda'); if (!ok) return;
      const it = PDV.itens.splice(+b.dataset.rm, 1)[0]; log('item removido', `${it.nome} ${num(it.qtd)} ${it.unidade}`); render();
    }
    if (b.dataset.qtd != null) mudarQtd(+b.dataset.qtd);
    if (b.dataset.desc != null) descontoItem(+b.dataset.desc);
    if (b.dataset.pick != null) { $('#busca-res').innerHTML = ''; $('#scan').value = ''; adicionarProduto(DB.produto(b.dataset.pick)); }
  };
}
function mostrarBusca(t) {
  const q = t.toLowerCase();
  const r = DB.s.produtos.filter(p => p.ativo !== false && (p.nome.toLowerCase().includes(q) || (p.categoria || '').toLowerCase().includes(q))).slice(0, 8);
  $('#busca-res').innerHTML = r.length ? `<div style="margin-top:8px">${r.map(p => `<button class="btn sm" data-pick="${p.id}" style="margin:3px">${esc(p.nome)} · ${brl(p.preco)}/${p.unidade}</button>`).join('')}</div>` : '<p class="small muted">Nada encontrado.</p>';
}
function processarCodigo(t) {
  const scan = $('#scan'); if (scan) scan.value = '';
  $('#busca-res') && ($('#busca-res').innerHTML = '');
  if (!t) { if (PDV.itens.length) finalizarVenda(); return; }
  let mult = null;
  const m = t.match(/^(\d+(?:[.,]\d+)?)\*(.+)$/); if (m) { mult = parseNum(m[1]); t = m[2].trim(); }
  let p = DB.s.produtos.find(x => x.ativo !== false && x.codigo === t);
  if (!p && /^\d{1,6}$/.test(t)) p = DB.s.produtos.find(x => x.ativo !== false && x.plu && +x.plu === +t);
  if (p) return adicionarProduto(p, mult);
  const et = lerEtiquetaBalanca(t);
  if (et && et.produto) {
    liberarValidade(et.produto).then(ok => { if (ok) addEtiqueta(et); });
    return;
  }
  if (et && et.naoAchou) { toast(`Etiqueta da balança com código ${et.naoAchou}: nenhum produto tem esse código de balança (PLU).`, true); return; }
  const porNome = DB.s.produtos.filter(x => x.ativo !== false && x.nome.toLowerCase().includes(t.toLowerCase()));
  if (porNome.length === 1) return adicionarProduto(porNome[0], mult);
  toast(`Código “${t}” não encontrado. Cadastre em Produtos.`, true);
  beep();
}
function addEtiqueta(et) {
  {
    const it = { key: uid(), produtoId: et.produto.id, nome: et.produto.nome, unidade: et.produto.unidade, qtd: et.qtd, preco: et.produto.preco, custo: et.produto.custo || 0, desconto: 0 };
    if (et.total != null) it.totalFixo = et.total;
    recalcItem(it); PDV.itens.push(it); render();
  }
}
function beep() { try { const a = new AudioContext(), o = a.createOscillator(); o.frequency.value = 300; o.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close(); }, 180); } catch (e) { } }
/* trava produto vencido no caixa; avisa o que vence logo */
async function liberarValidade(p) {
  if (!p || !p.validade) return true;
  const d = diasAte(p.validade);
  if (d < 0) {
    beep();
    const txt = `${p.nome} está VENCIDO desde ${dataBR(p.validade)}`;
    if (pode('vendas.cancelar')) { const ok = await confirmar(`<b>${esc(txt)}.</b> Vender mesmo assim?`, '⚠️ Produto vencido'); if (ok) log('vendeu vencido', p.nome); return ok; }
    return !!(await autorizar('vendas.cancelar', txt + '. Vender mesmo assim'));
  }
  if (d <= DB.s.config.alertaValidadeDias) toast(`Atenção: ${p.nome} ${d === 0 ? 'vence hoje' : 'vence em ' + d + ' dia(s)'}.`);
  return true;
}
async function adicionarProduto(p, mult) {
  if (!p) return;
  if (!(await liberarValidade(p))) return;
  const add = (qtd) => {
    const exist = p.unidade === 'un' && PDV.itens.find(i => i.produtoId === p.id && i.totalFixo == null && !i.desconto);
    if (exist) { exist.qtd = r3(exist.qtd + qtd); recalcItem(exist); }
    else { const it = { key: uid(), produtoId: p.id, nome: p.nome, unidade: p.unidade, qtd: r3(qtd), preco: p.preco, custo: p.custo || 0, desconto: 0 }; recalcItem(it); PDV.itens.push(it); }
    render();
  };
  if (mult) return add(mult);
  if (p.unidade === 'kg') {
    const mk = modal({
      titulo: `${p.nome} · ${brl(p.preco)}/kg`, ok: 'Adicionar',
      corpo: `${BAL.conectada ? `<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div>⚖️ Balança: <span id="bl-peso">${textoPeso()}</span></div><button class="btn p" id="bl-usar" type="button">Usar este peso</button></div>` : ''}
      <div class="row"><div><label>Peso (kg)</label><input name="kg" inputmode="decimal" placeholder="ex.: 1,250"></div>
      <div><label>ou valor em R$</label><input name="rs" inputmode="decimal" placeholder="ex.: 50,00"></div></div>`,
      onOk: (el) => {
        const kg = parseNum($('[name=kg]', el).value), rs = parseNum($('[name=rs]', el).value);
        if (kg > 0) add(kg); else if (rs > 0) add(r3(rs / p.preco)); else { toast('Informe o peso ou o valor', true); return false; }
      },
    });
    if (BAL.conectada) ligarPesoNoModal(mk);
  } else add(1);
}
function mudarQtd(i) {
  const it = PDV.itens[i];
  modal({ titulo: `Quantidade · ${it.nome}`, ok: 'Mudar', corpo: `<label>Quantidade (${it.unidade})</label><input name="q" inputmode="decimal" value="${num(it.qtd)}">`,
    onOk: async (el) => {
      const q = parseNum($('[name=q]', el).value); if (q <= 0) return false;
      if (q < it.qtd) { const ok = await autorizar('pdv.cancelarItem', 'Diminuir quantidade'); if (!ok) return false; }
      it.qtd = r3(q); delete it.totalFixo; recalcItem(it); render();
    } });
}
async function descontoItem(i) {
  const quem = await autorizar('pdv.desconto', 'Desconto no item'); if (!quem) return;
  const it = PDV.itens[i];
  modal({ titulo: `Desconto · ${it.nome}`, ok: 'Aplicar', corpo: `<div class="row"><div><label>Desconto em R$</label><input name="v" inputmode="decimal"></div><div><label>ou em %</label><input name="p" inputmode="decimal"></div></div>`,
    onOk: (el) => {
      const v = parseNum($('[name=v]', el).value), pc = parseNum($('[name=p]', el).value);
      const bruto = it.totalFixo != null ? it.totalFixo : it.qtd * it.preco;
      it.desconto = r2(v > 0 ? v : bruto * pc / 100); it.descontoPor = quem.id; recalcItem(it);
      log('desconto em item', `${it.nome}: ${brl(it.desconto)} (liberado por ${quem.nome})`); render();
    } });
}
async function descontoGeral() {
  if (!PDV.itens.length) return;
  const quem = await autorizar('pdv.desconto', 'Desconto na venda'); if (!quem) return;
  modal({ titulo: 'Desconto na venda', ok: 'Aplicar', corpo: `<div class="row"><div><label>Desconto em R$</label><input name="v" inputmode="decimal"></div><div><label>ou em %</label><input name="p" inputmode="decimal"></div></div>`,
    onOk: (el) => {
      const v = parseNum($('[name=v]', el).value), pc = parseNum($('[name=p]', el).value);
      const sub = PDV.itens.reduce((s, i) => s + i.total, 0);
      PDV.descontoGeral = r2(Math.min(sub, v > 0 ? v : sub * pc / 100)); PDV.descontoPor = quem.id;
      log('desconto na venda', `${brl(PDV.descontoGeral)} (liberado por ${quem.nome})`); render();
    } });
}

function finalizarVenda() {
  if (!PDV.itens.length) return;
  const cx = caixaAberto(); if (!cx) { toast('Abra o caixa antes de finalizar.', true); return; }
  const total = totalPDV();
  const formas = Object.entries(FORMAS);
  const m = modal({
    titulo: `Pagamento · ${brl(total)}`, ok: 'Concluir venda', wide: true,
    corpo: `<div class="grid g3">${formas.map(([k, n]) => `<div><label>${n}</label><input name="f_${k}" inputmode="decimal" data-noenter placeholder="0,00"></div>`).join('')}</div>
      <div class="row" style="margin-top:10px">${formas.map(([k, n]) => `<button class="btn sm" data-tudo="${k}">Tudo em ${n}</button>`).join('')}</div>
      <div class="card" style="margin-top:12px"><div class="grid g3">
        <div class="kpi"><div class="l">Total</div><div class="v">${brl(total)}</div></div>
        <div class="kpi"><div class="l">Pago</div><div class="v" id="pg-pago">R$ 0,00</div></div>
        <div class="kpi"><div class="l" id="pg-l">Falta</div><div class="v" id="pg-falta">${brl(total)}</div></div></div></div>
      <label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" name="imprimir" style="width:auto" ${localStorage.getItem('pdv-imprimir') === '1' ? 'checked' : ''}> Imprimir cupom</label>`,
    onOk: async (el) => {
      const pag = formas.map(([k]) => ({ forma: k, valor: r2(parseNum($(`[name=f_${k}]`, el).value)) })).filter(p => p.valor > 0);
      const pago = r2(pag.reduce((s, p) => s + p.valor, 0));
      const naoDinheiro = r2(pag.filter(p => p.forma !== 'dinheiro').reduce((s, p) => s + p.valor, 0));
      if (pago < total - 0.001) { toast('O valor pago é menor que o total.', true); return false; }
      if (naoDinheiro > total + 0.001) { toast('Só o dinheiro pode passar do total (para dar troco).', true); return false; }
      const troco = r2(pago - total);
      const fiado = pag.find(p => p.forma === 'fiado');
      if (fiado) {
        if (!PDV.clienteId) { toast('Escolha o cliente para vender fiado.', true); return false; }
        if (!(await autorizar('fiado.vender', 'Venda fiado'))) return false;
        const cli = DB.cliente(PDV.clienteId);
        const saldo = saldoFiado(cli.id);
        if (cli.limite > 0 && saldo + fiado.valor > cli.limite) {
          const ok = await autorizar('financeiro.editar', `Fiado acima do limite (${brl(cli.limite)}; já deve ${brl(saldo)})`); if (!ok) return false;
        }
      }
      localStorage.setItem('pdv-imprimir', $('[name=imprimir]', el).checked ? '1' : '0');
      const pagFinal = pag.map(p => p.forma === 'dinheiro' ? { ...p, valor: r2(p.valor - troco) } : p).filter(p => p.valor > 0);
      const v = gravarVenda(cx, total, pagFinal, troco);
      if ($('[name=imprimir]', el).checked) imprimirCupom(v);
      if (troco > 0) modal({ titulo: 'Troco', corpo: `<div class="total-box"><div class="v">${brl(troco)}</div></div>`, ok: 'Ok', cancelar: 'Fechar' });
    },
  });
  const atualizar = () => {
    const pago = r2(formas.reduce((s, [k]) => s + parseNum($(`[name=f_${k}]`, m).value), 0));
    $('#pg-pago').textContent = brl(pago);
    const dif = r2(total - pago);
    $('#pg-l').textContent = dif >= 0 ? 'Falta' : 'Troco'; $('#pg-falta').textContent = brl(Math.abs(dif));
  };
  m.addEventListener('input', atualizar);
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tudo]'); if (!b) return;
    formas.forEach(([k]) => $(`[name=f_${k}]`, m).value = '');
    $(`[name=f_${b.dataset.tudo}]`, m).value = total.toFixed(2).replace('.', ','); atualizar();
  });
}
function gravarVenda(cx, total, pagamentos, troco) {
  const numero = DB.s.config.proximaVenda++;
  const subtotal = r2(PDV.itens.reduce((s, i) => s + i.total, 0));
  const v = {
    id: uid(), numero, data: agora(), caixaId: cx.id, usuarioId: USER.id, clienteId: PDV.clienteId || '',
    itens: PDV.itens.map(i => ({ produtoId: i.produtoId, nome: i.nome, unidade: i.unidade, qtd: i.qtd, preco: i.preco, desconto: i.desconto || 0, total: i.total, custo: i.custo })),
    subtotal, desconto: PDV.descontoGeral, total, pagamentos, troco, status: 'ok',
  };
  DB.s.vendas.push(v);
  v.itens.forEach(i => moverEstoque(i.produtoId, -i.qtd, 'venda', { ref: 'Venda ' + numero, custo: i.custo }));
  const f = pagamentos.find(p => p.forma === 'fiado');
  if (f) DB.s.fiado.push({ id: uid(), clienteId: v.clienteId, data: v.data, tipo: 'debito', valor: f.valor, vendaId: v.id, usuarioId: USER.id, obs: 'Venda ' + numero });
  log('venda', `Venda ${numero} · ${brl(total)}`);
  DB.salvar();
  PDV.itens = []; PDV.descontoGeral = 0; PDV.clienteId = '';
  toast(`Venda ${numero} concluída · ${brl(total)}`);
  render();
  return v;
}
function imprimirCupom(v) {
  const c = DB.s.config, cli = DB.cliente(v.clienteId);
  imprimir(`<div class="cupom"><div style="text-align:center"><b>${esc(c.loja)}</b><br>${esc(c.documento)}<br>${esc(c.endereco)}<br>${esc(c.telefone)}</div>
  <hr><div>CUPOM NÃO FISCAL · Venda ${v.numero}<br>${horaBR(v.data)} · ${esc(nomeUsuario(v.usuarioId))}${cli ? '<br>Cliente: ' + esc(cli.nome) : ''}</div><hr>
  <table style="width:100%">${v.itens.map(i => `<tr><td colspan="2">${esc(i.nome)}</td></tr><tr><td>${num(i.qtd)} ${i.unidade} x ${brl(i.preco)}${i.desconto ? ' -' + brl(i.desconto) : ''}</td><td style="text-align:right">${brl(i.total)}</td></tr>`).join('')}</table>
  <hr>${v.desconto ? `Desconto: ${brl(v.desconto)}<br>` : ''}<b>TOTAL: ${brl(v.total)}</b><br>
  ${v.pagamentos.map(p => `${FORMAS[p.forma]}: ${brl(p.valor)}`).join('<br>')}${v.troco ? `<br>Troco: ${brl(v.troco)}` : ''}
  ${v.status === 'cancelada' ? '<br><b>*** VENDA CANCELADA ***</b>' : ''}<hr><div style="text-align:center">${esc(c.rodapeCupom)}</div></div>`);
}

/* ---------- Caixa ---------- */
function telaCaixa() {
  const cx = caixaAberto();
  const historico = DB.s.caixas.filter(c => pode('caixa.verTodos') || c.usuarioId === USER.id).slice().reverse().slice(0, 60);
  let topo;
  if (!cx) {
    topo = `<div class="card"><h2>Abrir caixa</h2>
      <div class="row"><div><label>Fundo de troco (dinheiro na gaveta)</label><input id="cx-fundo" inputmode="decimal" placeholder="0,00"></div>
      <div style="flex:0 0 auto"><button class="btn p" id="cx-abrir">Abrir caixa</button></div></div></div>`;
  } else {
    const r = resumoCaixa(cx);
    topo = `<div class="card"><div class="top"><h2>Caixa nº ${cx.numero} · aberto em ${horaBR(cx.abertura)}</h2>
      <div class="row" style="flex:0 0 auto"><button class="btn" data-cx="suprimento">+ Suprimento</button><button class="btn" data-cx="sangria">− Sangria</button><button class="btn p" data-cx="fechar">Fechar caixa</button></div></div>
      <div class="grid g4">
        <div class="kpi card"><div class="l">Vendas</div><div class="v">${r.qtdVendas}</div></div>
        <div class="kpi card"><div class="l">Total vendido</div><div class="v">${brl(r.totalVendas)}</div></div>
        <div class="kpi card"><div class="l">Dinheiro esperado na gaveta</div><div class="v">${brl(r.esperado.dinheiro)}</div></div>
        <div class="kpi card"><div class="l">Sangrias / Suprimentos</div><div class="v small">${brl(r.sang)} / ${brl(r.supr)}</div></div>
      </div>
      <table><thead><tr><th>Forma</th><th class="n">Vendas</th><th class="n">Fiado recebido</th></tr></thead><tbody>
      ${Object.entries(FORMAS).map(([k, n]) => `<tr><td>${n}</td><td class="n">${brl(r.porForma[k])}</td><td class="n">${k === 'fiado' ? '—' : brl(r.recFiado[k])}</td></tr>`).join('')}</tbody></table>
      ${cx.movs.length ? `<h3 style="margin-top:14px">Movimentos da gaveta</h3><table>${cx.movs.map(mv => `<tr><td>${horaBR(mv.data)}</td><td>${mv.tipo}</td><td>${esc(mv.motivo)}</td><td class="n">${brl(mv.valor)}</td></tr>`).join('')}</table>` : ''}
    </div>`;
  }
  return `<div class="top"><h1>Caixa</h1></div>${topo}
  <div class="card tbl"><h2>Histórico de caixas</h2><table><thead><tr><th>Nº</th><th>Operador</th><th>Abertura</th><th>Fechamento</th><th class="n">Vendido</th><th class="n">Diferença</th><th></th></tr></thead><tbody>
  ${historico.map(c => `<tr><td>${c.numero}</td><td>${esc(nomeUsuario(c.usuarioId))}</td><td>${horaBR(c.abertura)}</td><td>${c.fechamento ? horaBR(c.fechamento) : '<span class="tag ok">aberto</span>'}</td>
    <td class="n">${brl(resumoCaixa(c).totalVendas)}</td><td class="n">${c.status === 'fechado' ? `<span class="tag ${Math.abs(c.diferencaTotal) < 0.01 ? 'ok' : 'bad'}">${brl(c.diferencaTotal)}</span>` : ''}</td>
    <td class="right">${c.status === 'fechado' ? `<button class="btn sm" data-relcx="${c.id}">Relatório</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhum caixa ainda.</td></tr>'}
  </tbody></table></div>`;
}
function ligarCaixa() {
  $('#cx-abrir') && ($('#cx-abrir').onclick = () => {
    const fundo = r2(parseNum($('#cx-fundo').value));
    const cx = { id: uid(), numero: DB.s.config.proximoCaixa++, abertura: agora(), fechamento: null, usuarioId: USER.id, fundo, status: 'aberto', movs: [] };
    DB.s.caixas.push(cx); log('caixa aberto', `Caixa ${cx.numero} · fundo ${brl(fundo)}`); DB.salvar(); toast('Caixa aberto'); render();
  });
  $('#app').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cx === 'sangria' || b.dataset.cx === 'suprimento') movGaveta(b.dataset.cx);
    if (b.dataset.cx === 'fechar') fecharCaixa();
    if (b.dataset.relcx) relatorioCaixa(DB.s.caixas.find(c => c.id === b.dataset.relcx));
  };
}
function movGaveta(tipo) {
  const cx = caixaAberto();
  modal({ titulo: tipo === 'sangria' ? 'Sangria (tirar dinheiro da gaveta)' : 'Suprimento (colocar dinheiro na gaveta)', ok: 'Lançar',
    corpo: `<div class="row"><div><label>Valor</label><input name="v" inputmode="decimal"></div><div><label>Motivo</label><input name="m" placeholder="${tipo === 'sangria' ? 'ex.: depósito no cofre, pagar fornecedor' : 'ex.: reforço de troco'}"></div></div>`,
    onOk: (el) => {
      const v = r2(parseNum($('[name=v]', el).value)); if (v <= 0) return false;
      cx.movs.push({ id: uid(), tipo, valor: v, motivo: $('[name=m]', el).value, data: agora(), usuarioId: USER.id });
      log(tipo, `Caixa ${cx.numero} · ${brl(v)}`); DB.salvar(); render();
    } });
}
function fecharCaixa() {
  const cx = caixaAberto(); const r = resumoCaixa(cx);
  const formas = Object.entries(FORMAS).filter(([k]) => k !== 'fiado');
  modal({ titulo: `Fechar caixa nº ${cx.numero}`, ok: 'Fechar caixa', wide: true,
    corpo: `<p class="muted">Conte o que tem e digite. O sistema só mostra a diferença depois (conferência às cegas).</p>
      <div class="grid g3">${formas.map(([k, n]) => `<div><label>${n} contado</label><input name="c_${k}" inputmode="decimal" data-noenter placeholder="0,00"></div>`).join('')}</div>
      <label style="margin-top:10px">Observação</label><textarea name="obs"></textarea>`,
    onOk: async (el) => {
      if (!(await confirmar('Fechar o caixa agora? Depois de fechado não dá para lançar vendas nele.'))) return false;
      const contado = {}; const dif = {}; let difT = 0;
      formas.forEach(([k]) => { contado[k] = r2(parseNum($(`[name=c_${k}]`, el).value)); dif[k] = r2(contado[k] - (r.esperado[k] || 0)); difT = r2(difT + dif[k]); });
      Object.assign(cx, { status: 'fechado', fechamento: agora(), contado, esperado: r.esperado, diferenca: dif, diferencaTotal: difT, obs: $('[name=obs]', el).value });
      log('caixa fechado', `Caixa ${cx.numero} · diferença ${brl(difT)}`); await DB.salvarJa(); render();
      relatorioCaixa(cx);
    } });
}
function relatorioCaixa(cx) {
  const r = resumoCaixa(cx); const formas = Object.entries(FORMAS).filter(([k]) => k !== 'fiado');
  const html = `<div class="cupom"><b>${esc(DB.s.config.loja)}</b><br>FECHAMENTO DO CAIXA Nº ${cx.numero}<br>Operador: ${esc(nomeUsuario(cx.usuarioId))}<br>
    Abertura: ${horaBR(cx.abertura)}<br>Fechamento: ${horaBR(cx.fechamento)}<hr>
    Fundo de troco: ${brl(cx.fundo)}<br>Vendas: ${r.qtdVendas} · ${brl(r.totalVendas)}<br>Fiado vendido: ${brl(r.porForma.fiado)}<br>
    Suprimentos: ${brl(r.supr)}<br>Sangrias: ${brl(r.sang)}<br>Troco dado: ${brl(r.troco)}<hr>
    <table style="width:100%"><tr><td>Forma</td><td>Esperado</td><td>Contado</td><td>Dif.</td></tr>
    ${formas.map(([k, n]) => `<tr><td>${n}</td><td>${brl(cx.esperado[k])}</td><td>${brl(cx.contado[k])}</td><td>${brl(cx.diferenca[k])}</td></tr>`).join('')}</table><hr>
    <b>Diferença total: ${brl(cx.diferencaTotal)}</b>${cx.obs ? '<br>Obs.: ' + esc(cx.obs) : ''}<br><br><br>________________________<br>Assinatura do operador<br><br>________________________<br>Assinatura do gerente</div>`;
  modal({ titulo: `Fechamento do caixa nº ${cx.numero}`, corpo: html.replace('class="cupom"', ''), ok: 'Imprimir', cancelar: 'Fechar', onOk: () => { imprimir(html); } });
}

/* ---------- Vendas feitas ---------- */
const FV = { de: hoje(), ate: hoje() };
function telaVendas() {
  const lista = DB.s.vendas.filter(v => diaDe(v.data) >= FV.de && diaDe(v.data) <= FV.ate && (pode('caixa.verTodos') || v.usuarioId === USER.id)).slice().reverse();
  const tot = r2(lista.filter(v => v.status !== 'cancelada').reduce((s, v) => s + v.total, 0));
  return `<div class="top"><h1>Vendas feitas</h1></div>
  <div class="card"><div class="row"><div><label>De</label><input type="date" id="fv-de" value="${FV.de}"></div><div><label>Até</label><input type="date" id="fv-ate" value="${FV.ate}"></div>
    <div class="kpi"><div class="l">Total no período (sem canceladas)</div><div class="v">${brl(tot)}</div></div></div></div>
  <div class="card tbl"><table><thead><tr><th>Nº</th><th>Data</th><th>Operador</th><th>Cliente</th><th>Pagamento</th><th class="n">Total</th><th></th></tr></thead><tbody>
  ${lista.map(v => `<tr><td>${v.numero}</td><td>${horaBR(v.data)}</td><td>${esc(nomeUsuario(v.usuarioId))}</td><td>${esc((DB.cliente(v.clienteId) || {}).nome || '')}</td>
    <td class="small">${v.pagamentos.map(p => FORMAS[p.forma]).join(', ')}</td><td class="n">${v.status === 'cancelada' ? `<s>${brl(v.total)}</s> <span class="tag bad">cancelada</span>` : brl(v.total)}</td>
    <td class="right"><button class="btn sm" data-ver="${v.id}">Ver</button> <button class="btn sm" data-imp="${v.id}">Cupom</button> ${v.status !== 'cancelada' ? `<button class="btn sm bad" data-canc="${v.id}">Cancelar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhuma venda no período.</td></tr>'}
  </tbody></table></div>`;
}
function ligarVendas() {
  $('#fv-de').onchange = (e) => { FV.de = e.target.value; render(); };
  $('#fv-ate').onchange = (e) => { FV.ate = e.target.value; render(); };
  $('#app').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const v = DB.s.vendas.find(x => x.id === (b.dataset.ver || b.dataset.imp || b.dataset.canc)); if (!v) return;
    if (b.dataset.imp) imprimirCupom(v);
    if (b.dataset.ver) modal({ titulo: `Venda ${v.numero}`, ok: null, cancelar: 'Fechar', corpo: `<table>${v.itens.map(i => `<tr><td>${esc(i.nome)}</td><td class="n">${num(i.qtd)} ${i.unidade}</td><td class="n">${brl(i.total)}</td></tr>`).join('')}</table>
      <p>Total: <b>${brl(v.total)}</b> · ${v.pagamentos.map(p => FORMAS[p.forma] + ' ' + brl(p.valor)).join(' · ')}${v.troco ? ' · troco ' + brl(v.troco) : ''}</p>${v.status === 'cancelada' ? `<p class="alert bad">Cancelada por ${esc(nomeUsuario(v.canceladaPor))}: ${esc(v.motivo)}</p>` : ''}` });
    if (b.dataset.canc) {
      const quem = await autorizar('vendas.cancelar', `Cancelar a venda ${v.numero}`); if (!quem) return;
      modal({ titulo: `Cancelar venda ${v.numero}`, ok: 'Cancelar venda', corpo: `<p>O estoque volta e o fiado (se houver) é estornado. ${brl(v.total)}.</p><label>Motivo</label><input name="m">`,
        onOk: (el) => {
          const motivo = $('[name=m]', el).value.trim(); if (!motivo) { toast('Escreva o motivo', true); return false; }
          v.status = 'cancelada'; v.canceladaPor = quem.id; v.motivo = motivo; v.canceladaEm = agora();
          v.itens.forEach(i => moverEstoque(i.produtoId, i.qtd, 'cancelamento', { ref: 'Venda ' + v.numero, custo: i.custo }));
          const f = DB.s.fiado.find(x => x.vendaId === v.id && x.tipo === 'debito');
          if (f) DB.s.fiado.push({ id: uid(), clienteId: f.clienteId, data: agora(), tipo: 'pagamento', forma: 'estorno', valor: f.valor, usuarioId: quem.id, obs: 'Estorno da venda ' + v.numero });
          log('venda cancelada', `Venda ${v.numero} · ${brl(v.total)} · ${motivo} (por ${quem.nome})`); DB.salvar(); render();
        } });
    }
  };
}

/* peso ao vivo da balança dentro da janela de peso */
function ligarPesoNoModal(m) {
  const campo = $('[name=kg]', m);
  const usar = () => { if (pesoRecente() && BAL.peso > 0) { campo.value = num(BAL.peso); campo.focus(); } else toast('A balança ainda não mandou um peso válido', true); };
  if (pesoRecente() && BAL.estavel && BAL.peso > 0) campo.value = num(BAL.peso);
  $('#bl-usar', m).onclick = usar;
  const f = () => { const el = $('#bl-peso', m); if (el) el.innerHTML = textoPeso(); };
  BAL.ouvintes.add(f);
  const obs = new MutationObserver(() => { if (!document.body.contains(m)) { obs.disconnect(); BAL.ouvintes.delete(f); } });
  obs.observe($('#modal-root'), { childList: true });
}
/* mostra o peso no topo do caixa */
BAL.ouvintes.add(() => { const el = document.getElementById('pdv-peso'); if (el) el.innerHTML = textoPeso(); });
