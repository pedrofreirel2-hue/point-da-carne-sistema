/* Painel, clientes e fiado, fornecedores, financeiro, relatórios, documentos, usuários, configurações */
'use strict';

/* ---------- Painel ---------- */
function telaPainel() {
  const vh = DB.s.vendas.filter(v => diaDe(v.data) === hoje() && v.status !== 'cancelada');
  const vm = DB.s.vendas.filter(v => diaDe(v.data) >= inicioMes() && v.status !== 'cancelada');
  const totH = r2(vh.reduce((s, v) => s + v.total, 0)), totM = r2(vm.reduce((s, v) => s + v.total, 0));
  const lucroM = r2(vm.reduce((s, v) => s + v.total - v.itens.reduce((a, i) => a + i.qtd * (i.custo || 0), 0), 0));
  const contas = DB.s.financeiro.filter(f => !f.pago && f.tipo === 'saida' && diasAte(f.vencimento) <= 3).sort((a, b) => a.vencimento < b.vencimento ? -1 : 1);
  const receber = DB.s.financeiro.filter(f => !f.pago && f.tipo === 'entrada' && diasAte(f.vencimento) <= 3);
  const fiadoTot = r2(DB.s.clientes.reduce((s, c) => s + Math.max(0, saldoFiado(c.id)), 0));
  const venc = alertasValidade(), baixo = estoqueBaixo();
  const cx = caixaAberto();
  const fin = pode('financeiro.ver') || pode('relatorios.ver');
  /* vendas dos últimos 7 dias */
  const dias = [...Array(7)].map((_, i) => addDias(hoje(), i - 6));
  const porDia = dias.map(d => r2(DB.s.vendas.filter(v => diaDe(v.data) === d && v.status !== 'cancelada').reduce((s, v) => s + v.total, 0)));
  const mx = Math.max(1, ...porDia);
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  return `<div class="top"><h1>${saud}, ${esc(USER.nome.split(' ')[0])}</h1><span class="muted">${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
  ${pode('pdv.vender') ? `<div class="alert ${cx ? 'ok' : 'warn'}">${cx ? `Seu caixa nº ${cx.numero} está aberto. <a href="#pdv">Ir vender →</a>` : `Seu caixa está fechado. <a href="#caixa">Abrir caixa →</a>`}</div>` : ''}
  ${fin ? `<div class="grid g4">
    <div class="card kpi"><div class="l">Vendido hoje</div><div class="v">${brl(totH)}</div><div class="small muted">${vh.length} vendas · ticket médio ${brl(vh.length ? totH / vh.length : 0)}</div></div>
    <div class="card kpi"><div class="l">Vendido no mês</div><div class="v">${brl(totM)}</div><div class="small muted">${vm.length} vendas</div></div>
    <div class="card kpi"><div class="l">Lucro bruto no mês</div><div class="v">${brl(lucroM)}</div><div class="small muted">margem ${num(totM ? lucroM / totM * 100 : 0, 1)}%</div></div>
    <div class="card kpi"><div class="l">Fiado na rua</div><div class="v">${brl(fiadoTot)}</div></div></div>
  <div class="card"><h2>Últimos 7 dias</h2><div style="display:flex;gap:10px;align-items:flex-end;height:140px">
    ${porDia.map((v, i) => `<div style="flex:1;text-align:center"><div class="small">${v ? brl(v).replace('R$', '').trim() : ''}</div><div style="height:${Math.round(v / mx * 100)}px;background:var(--brand);border-radius:4px 4px 0 0;min-height:2px"></div><div class="small muted">${new Date(dias[i] + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' })}</div></div>`).join('')}
  </div></div>` : ''}
  <div class="grid g3">
    <div class="card"><h2>⚠️ Validade</h2>${venc.slice(0, 8).map(l => `<div style="margin-bottom:4px">${esc(l.produto.nome)} · ${num(l.qtd)} ${l.produto.unidade} · ${tagValidade(l.dias)}</div>`).join('') || '<p class="muted">Nada vencendo.</p>'}${venc.length ? '<a href="#estoque" class="small">Ver e dar baixa →</a>' : ''}</div>
    <div class="card"><h2>📦 Repor</h2>${baixo.slice(0, 6).map(p => `<div>${esc(p.nome)} · ${num(p.estoque)} ${p.unidade}</div>`).join('') || '<p class="muted">Estoque em dia.</p>'}</div>
    ${pode('financeiro.ver') ? `<div class="card"><h2>💸 Contas (até 3 dias)</h2>${contas.slice(0, 6).map(f => `<div>${esc(f.descricao)} · ${brl(f.valor)} · <span class="tag ${diasAte(f.vencimento) < 0 ? 'bad' : 'warn'}">${dataBR(f.vencimento)}</span></div>`).join('') || '<p class="muted">Nenhuma conta para pagar.</p>'}
      ${receber.length ? `<p class="small">A receber: ${receber.map(f => esc(f.descricao) + ' ' + brl(f.valor)).join(', ')}</p>` : ''}</div>` : ''}
  </div>`;
}

/* ---------- Clientes e fiado ---------- */
function telaClientes() {
  const ed = pode('clientes.editar');
  const lista = DB.s.clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome));
  return `<div class="top"><h1>Clientes e fiado</h1>${ed ? '<button class="btn p" id="nc">+ Novo cliente</button>' : ''}</div>
  <div class="card tbl"><table><thead><tr><th>Cliente</th><th>Telefone</th><th>Endereço</th><th class="n">Limite fiado</th><th class="n">Deve</th><th></th></tr></thead><tbody>
  ${lista.map(c => { const s = saldoFiado(c.id); return `<tr><td><b>${esc(c.nome)}</b>${c.tipo === 'contrato' ? ' <span class="tag">contrato</span>' : ''}</td><td>${esc(c.telefone)}</td><td class="small">${esc(c.endereco)}</td><td class="n">${c.limite ? brl(c.limite) : '—'}</td>
    <td class="n">${s > 0 ? `<span class="tag ${c.limite && s > c.limite ? 'bad' : 'warn'}">${brl(s)}</span>` : brl(0)}</td>
    <td class="right"><button class="btn sm" data-ext="${c.id}">Extrato</button> ${pode('fiado.receber') && s > 0 ? `<button class="btn sm ok" data-rec="${c.id}">Receber</button>` : ''} ${ed ? `<button class="btn sm" data-edc="${c.id}">Editar</button>` : ''}
    ${s > 0 && c.telefone ? `<a class="btn sm" target="_blank" href="https://wa.me/55${esc(c.telefone.replace(/\D/g, ''))}?text=${encodeURIComponent(`Olá ${c.nome.split(' ')[0]}, tudo bem? Aqui é do ${DB.s.config.loja}. Seu saldo em aberto conosco é de ${brl(s)}. Qualquer dúvida, estamos à disposição!`)}">Cobrar no WhatsApp</a>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nenhum cliente.</td></tr>'}
  </tbody></table></div>`;
}
function editarCliente(c) {
  const novo = !c; c = c || { tipo: 'comum', limite: 0 };
  modal({ titulo: novo ? 'Novo cliente' : 'Editar cliente', wide: true,
    corpo: `<div class="row"><div style="flex:2 1 240px"><label>Nome</label><input name="nome" value="${esc(c.nome || '')}"></div><div><label>Telefone / WhatsApp</label><input name="telefone" value="${esc(c.telefone || '')}"></div><div><label>CPF/CNPJ</label><input name="documento" value="${esc(c.documento || '')}"></div></div>
    <div class="row"><div style="flex:3 1 260px"><label>Endereço de entrega</label><input name="endereco" value="${esc(c.endereco || '')}"></div><div><label>Limite de fiado (R$, 0 = sem limite)</label><input name="limite" inputmode="decimal" value="${num(c.limite, 2)}"></div>
    <div><label>Tipo</label><select name="tipo">${opcoes([['comum', 'Cliente comum'], ['contrato', 'Contrato (ex.: restaurante)']], c.tipo)}</select></div></div>
    <label>Observações (preferências, corte, dia de entrega)</label><textarea name="obs">${esc(c.obs || '')}</textarea>`,
    onOk: (el) => {
      const d = formDados(el); if (!d.nome.trim()) return false;
      Object.assign(c, { ...d, nome: d.nome.trim(), limite: r2(parseNum(d.limite)) });
      if (novo) { c.id = uid(); c.criado = agora(); DB.s.clientes.push(c); }
      log(novo ? 'cliente criado' : 'cliente alterado', c.nome); DB.salvar(); render();
    } });
}
function ligarClientes() {
  $('#nc') && ($('#nc').onclick = () => editarCliente());
  $('#app').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.edc) editarCliente(DB.cliente(b.dataset.edc));
    if (b.dataset.ext) {
      const c = DB.cliente(b.dataset.ext); let saldo = 0;
      const l = DB.s.fiado.filter(f => f.clienteId === c.id).sort((a, b) => a.data < b.data ? -1 : 1).map(f => { saldo += f.tipo === 'debito' ? f.valor : -f.valor; return { ...f, saldo }; });
      modal({ titulo: `Extrato de fiado · ${c.nome}`, ok: 'Imprimir', cancelar: 'Fechar', wide: true,
        corpo: `<table><thead><tr><th>Data</th><th>Lançamento</th><th class="n">Valor</th><th class="n">Saldo</th></tr></thead>${l.map(f => `<tr><td>${horaBR(f.data)}</td><td>${f.tipo === 'debito' ? 'Compra' : 'Pagamento'} ${esc(f.obs || '')}</td><td class="n">${f.tipo === 'debito' ? '' : '−'}${brl(f.valor)}</td><td class="n">${brl(f.saldo)}</td></tr>`).join('') || '<tr><td class="muted">Sem lançamentos.</td></tr>'}</table>`,
        onOk: (el) => { imprimir(`<h2>${esc(DB.s.config.loja)} · Extrato de ${esc(c.nome)}</h2>` + $('.mcorpo', el).innerHTML); } });
    }
    if (b.dataset.rec) {
      const c = DB.cliente(b.dataset.rec), s = saldoFiado(c.id), cx = caixaAberto();
      modal({ titulo: `Receber fiado · ${c.nome}`, ok: 'Receber',
        corpo: `<p>Deve: <b>${brl(s)}</b></p>${!cx ? '<div class="alert warn">Seu caixa está fechado: o recebimento não entra em nenhum caixa (vai direto para o financeiro).</div>' : ''}
          <div class="row"><div><label>Valor recebido</label><input name="v" inputmode="decimal" value="${num(s, 2)}"></div><div><label>Forma</label><select name="f">${opcoes(Object.entries(FORMAS).filter(([k]) => k !== 'fiado'))}</select></div></div>`,
        onOk: (el) => {
          const v = r2(parseNum($('[name=v]', el).value)); if (v <= 0) return false;
          const forma = $('[name=f]', el).value;
          DB.s.fiado.push({ id: uid(), clienteId: c.id, data: agora(), tipo: 'pagamento', valor: v, forma, caixaId: cx ? cx.id : '', usuarioId: USER.id, obs: FORMAS[forma] });
          log('fiado recebido', `${c.nome} · ${brl(v)} (${FORMAS[forma]})`); DB.salvar(); toast('Recebido'); render();
        } });
    }
  };
}

/* ---------- Fornecedores ---------- */
function telaFornecedores() {
  const ed = pode('clientes.editar');
  return `<div class="top"><h1>Fornecedores</h1>${ed ? '<button class="btn p" id="nf">+ Novo fornecedor</button>' : ''}</div>
  <div class="card tbl"><table><thead><tr><th>Nome</th><th>CNPJ/CPF</th><th>Telefone</th><th>Contato</th><th class="n">Em aberto</th><th></th></tr></thead><tbody>
  ${DB.s.fornecedores.map(f => { const ab = r2(DB.s.financeiro.filter(x => x.fornecedorId === f.id && !x.pago).reduce((s, x) => s + x.valor, 0)); return `<tr><td><b>${esc(f.nome)}</b></td><td>${esc(f.documento)}</td><td>${esc(f.telefone)}</td><td>${esc(f.contato)}</td><td class="n">${brl(ab)}</td><td class="right">${ed ? `<button class="btn sm" data-edf="${f.id}">Editar</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nenhum fornecedor.</td></tr>'}
  </tbody></table></div>`;
}
function editarFornecedor(f) {
  const novo = !f; f = f || {};
  modal({ titulo: novo ? 'Novo fornecedor' : 'Editar fornecedor',
    corpo: `<label>Nome</label><input name="nome" value="${esc(f.nome || '')}"><div class="row"><div><label>CNPJ/CPF</label><input name="documento" value="${esc(f.documento || '')}"></div><div><label>Telefone</label><input name="telefone" value="${esc(f.telefone || '')}"></div></div>
      <label>Contato / observações (dia de entrega, prazo de pagamento)</label><input name="contato" value="${esc(f.contato || '')}">`,
    onOk: (el) => { const d = formDados(el); if (!d.nome.trim()) return false; Object.assign(f, d); if (novo) { f.id = uid(); DB.s.fornecedores.push(f); } log('fornecedor salvo', f.nome); DB.salvar(); render(); } });
}
function ligarFornecedores() {
  $('#nf') && ($('#nf').onclick = () => editarFornecedor());
  $('#app').onclick = (e) => { const b = e.target.closest('[data-edf]'); if (b) editarFornecedor(DB.fornecedor(b.dataset.edf)); };
}

/* ---------- Financeiro ---------- */
const FF = { aba: 'pagar', de: inicioMes(), ate: addDias(hoje(), 30) };
function telaFinanceiro() {
  const ed = pode('financeiro.editar');
  const tipo = FF.aba === 'pagar' ? 'saida' : 'entrada';
  let corpo;
  if (FF.aba === 'fluxo') corpo = fluxoCaixa();
  else {
    const l = DB.s.financeiro.filter(f => f.tipo === tipo && f.vencimento >= FF.de && f.vencimento <= FF.ate || (f.tipo === tipo && !f.pago && f.vencimento < FF.de))
      .sort((a, b) => (a.pago - b.pago) || (a.vencimento < b.vencimento ? -1 : 1));
    const aberto = r2(l.filter(f => !f.pago).reduce((s, f) => s + f.valor, 0)), pago = r2(l.filter(f => f.pago).reduce((s, f) => s + f.valor, 0));
    corpo = `<div class="card"><div class="row"><div><label>Vencimento de</label><input type="date" id="ff-de" value="${FF.de}"></div><div><label>até</label><input type="date" id="ff-ate" value="${FF.ate}"></div>
      <div class="kpi"><div class="l">Em aberto</div><div class="v">${brl(aberto)}</div></div><div class="kpi"><div class="l">${tipo === 'saida' ? 'Pago' : 'Recebido'}</div><div class="v">${brl(pago)}</div></div>
      ${ed ? `<div style="flex:0 0 auto"><button class="btn p" id="nl">+ Lançar ${tipo === 'saida' ? 'conta a pagar' : 'valor a receber'}</button></div>` : ''}</div></div>
    <div class="card tbl"><table><thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria</th><th>${tipo === 'saida' ? 'Fornecedor' : 'Cliente'}</th><th class="n">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
    ${l.map(f => { const d = diasAte(f.vencimento); return `<tr><td>${dataBR(f.vencimento)}</td><td>${esc(f.descricao)}${f.docId ? ' 📎' : ''}${f.recorrente ? ' <span class="tag">mensal</span>' : ''}</td><td class="small">${esc(f.categoria)}</td>
      <td class="small">${esc(((tipo === 'saida' ? DB.fornecedor(f.fornecedorId) : DB.cliente(f.clienteId)) || {}).nome || '')}</td><td class="n">${brl(f.valor)}</td>
      <td>${f.pago ? `<span class="tag ok">${tipo === 'saida' ? 'pago' : 'recebido'} ${dataBR(f.dataPagamento)}</span>` : `<span class="tag ${d < 0 ? 'bad' : d <= 3 ? 'warn' : ''}">${d < 0 ? 'atrasado' : 'em aberto'}</span>`}</td>
      <td class="right">${ed ? `${!f.pago ? `<button class="btn sm ok" data-pagar="${f.id}">${tipo === 'saida' ? 'Pagar' : 'Receber'}</button>` : ''} <button class="btn sm" data-edl="${f.id}">Editar</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Nada no período.</td></tr>'}
    </tbody></table></div>`;
  }
  return `<div class="top"><h1>Financeiro</h1></div><div class="tabs">${[['pagar', 'Contas a pagar'], ['receber', 'Contas a receber'], ['fluxo', 'Fluxo de caixa']].map(([k, n]) => `<button data-ffa="${k}" class="${FF.aba === k ? 'on' : ''}">${n}</button>`).join('')}</div>${corpo}`;
}
function editarLanc(f, tipo) {
  const novo = !f; f = f || { tipo, vencimento: hoje(), pago: false, categoria: CATEG_FIN[tipo][0] };
  modal({ titulo: novo ? (tipo === 'saida' ? 'Nova conta a pagar' : 'Novo valor a receber') : 'Editar lançamento', wide: true,
    corpo: `<div class="row"><div style="flex:2 1 240px"><label>Descrição</label><input name="descricao" value="${esc(f.descricao || '')}" placeholder="${f.tipo === 'saida' ? 'ex.: Aluguel de dezembro' : 'ex.: Contrato restaurante · semana 50'}"></div>
      <div><label>Categoria</label><select name="categoria">${opcoes(CATEG_FIN[f.tipo], f.categoria)}</select></div></div>
    <div class="row"><div><label>Valor</label><input name="valor" inputmode="decimal" value="${f.valor != null ? num(f.valor, 2) : ''}"></div><div><label>Vencimento</label><input type="date" name="vencimento" value="${f.vencimento}"></div>
      ${f.tipo === 'saida' ? `<div><label>Fornecedor</label><select name="fornecedorId">${opcoes(DB.s.fornecedores.map(x => [x.id, x.nome]), f.fornecedorId, '—')}</select></div>` : `<div><label>Cliente</label><select name="clienteId">${opcoes(DB.s.clientes.map(x => [x.id, x.nome]), f.clienteId, '—')}</select></div>`}</div>
    <div class="row"><div><label>Documento guardado (nota, boleto)</label><select name="docId">${opcoes(DB.s.documentos.map(d => [d.id, d.nome]), f.docId, '—')}</select></div>
      ${novo ? `<div><label>Repetir todo mês por</label><select name="repetir">${opcoes([['1', 'Só uma vez'], ['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']])}</select></div>` : ''}
      <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="pago" style="width:auto" ${f.pago ? 'checked' : ''}> Já ${f.tipo === 'saida' ? 'pago' : 'recebido'}</label></div>
    <label>Observação</label><input name="obs" value="${esc(f.obs || '')}">`,
    onOk: (el) => {
      const d = formDados(el); const valor = r2(parseNum(d.valor));
      if (!d.descricao.trim() || valor <= 0) { toast('Preencha descrição e valor', true); return false; }
      const vezes = novo ? +(d.repetir || 1) : 1; delete d.repetir;
      for (let i = 0; i < vezes; i++) {
        const alvo = i === 0 ? f : { tipo: f.tipo };
        const venc = new Date(d.vencimento + 'T12:00'); venc.setMonth(venc.getMonth() + i);
        Object.assign(alvo, d, { valor, vencimento: venc.toISOString().slice(0, 10), pago: i === 0 ? d.pago : false, recorrente: vezes > 1 });
        if (alvo.pago && !alvo.dataPagamento) alvo.dataPagamento = hoje();
        if (!alvo.pago) alvo.dataPagamento = '';
        if (novo) { alvo.id = uid(); alvo.origem = 'manual'; alvo.criado = agora(); alvo.usuarioId = USER.id; DB.s.financeiro.push(alvo); }
      }
      log('lançamento financeiro', `${d.descricao} · ${brl(valor)}${vezes > 1 ? ` · ${vezes}x` : ''}`); DB.salvar(); render();
    } });
}
function fluxoCaixa() {
  const dias = []; for (let d = FF.de; d <= FF.ate && dias.length < 120; d = addDias(d, 1)) dias.push(d);
  const linhas = dias.map(d => {
    const vendas = r2(DB.s.vendas.filter(v => diaDe(v.data) === d && v.status !== 'cancelada').reduce((s, v) => s + v.pagamentos.filter(p => p.forma !== 'fiado').reduce((a, p) => a + p.valor, 0), 0));
    const fiado = r2(DB.s.fiado.filter(f => f.tipo === 'pagamento' && f.forma !== 'estorno' && diaDe(f.data) === d).reduce((s, f) => s + f.valor, 0));
    const ent = r2(DB.s.financeiro.filter(f => f.tipo === 'entrada' && (f.pago ? f.dataPagamento : f.vencimento) === d).reduce((s, f) => s + f.valor, 0));
    const sai = r2(DB.s.financeiro.filter(f => f.tipo === 'saida' && (f.pago ? f.dataPagamento : f.vencimento) === d).reduce((s, f) => s + f.valor, 0));
    return { d, vendas, fiado, ent, sai, saldo: r2(vendas + fiado + ent - sai) };
  });
  let acum = 0;
  return `<div class="card"><div class="row"><div><label>De</label><input type="date" id="ff-de" value="${FF.de}"></div><div><label>até</label><input type="date" id="ff-ate" value="${FF.ate}"></div></div>
    <p class="small muted">Datas passadas: o que entrou e saiu de verdade. Datas futuras: o que está previsto (contas em aberto pelo vencimento).</p></div>
    <div class="card tbl"><table><thead><tr><th>Dia</th><th class="n">Vendas (sem fiado)</th><th class="n">Fiado recebido</th><th class="n">Outras entradas</th><th class="n">Saídas</th><th class="n">Saldo do dia</th><th class="n">Acumulado</th></tr></thead><tbody>
    ${linhas.filter(l => l.vendas || l.fiado || l.ent || l.sai).map(l => { acum = r2(acum + l.saldo); return `<tr${l.d > hoje() ? ' class="muted"' : ''}><td>${dataBR(l.d)}${l.d > hoje() ? ' (previsto)' : ''}</td><td class="n">${brl(l.vendas)}</td><td class="n">${brl(l.fiado)}</td><td class="n">${brl(l.ent)}</td><td class="n">${brl(l.sai)}</td><td class="n"><b style="color:${l.saldo < 0 ? 'var(--bad)' : 'var(--ok)'}">${brl(l.saldo)}</b></td><td class="n">${brl(acum)}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Sem movimento no período.</td></tr>'}
    </tbody></table></div>`;
}
function ligarFinanceiro() {
  $('#ff-de') && ($('#ff-de').onchange = (e) => { FF.de = e.target.value; render(); });
  $('#ff-ate') && ($('#ff-ate').onchange = (e) => { FF.ate = e.target.value; render(); });
  $('#nl') && ($('#nl').onclick = () => editarLanc(null, FF.aba === 'pagar' ? 'saida' : 'entrada'));
  $('#app').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ffa) { FF.aba = b.dataset.ffa; render(); }
    if (b.dataset.edl) editarLanc(DB.s.financeiro.find(f => f.id === b.dataset.edl));
    if (b.dataset.pagar) {
      const f = DB.s.financeiro.find(x => x.id === b.dataset.pagar);
      modal({ titulo: `${f.tipo === 'saida' ? 'Pagar' : 'Receber'} · ${f.descricao}`, ok: 'Confirmar',
        corpo: `<div class="row"><div><label>Valor</label><input name="v" inputmode="decimal" value="${num(f.valor, 2)}"></div><div><label>Data</label><input type="date" name="d" value="${hoje()}"></div>
          <div><label>Forma</label><select name="f">${opcoes([['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['boleto', 'Boleto'], ['transferencia', 'Transferência'], ['cartao', 'Cartão']])}</select></div></div>`,
        onOk: (el) => { f.valor = r2(parseNum($('[name=v]', el).value)); f.pago = true; f.dataPagamento = $('[name=d]', el).value; f.forma = $('[name=f]', el).value; log(f.tipo === 'saida' ? 'conta paga' : 'valor recebido', `${f.descricao} · ${brl(f.valor)}`); DB.salvar(); render(); } });
    }
  };
}

/* ---------- Relatórios ---------- */
const FR = { tipo: 'dre', de: inicioMes(), ate: hoje() };
function vendasPeriodo() { return DB.s.vendas.filter(v => v.status !== 'cancelada' && diaDe(v.data) >= FR.de && diaDe(v.data) <= FR.ate); }
function telaRelatorios() {
  const tipos = [['dre', 'Resultado (DRE simples)'], ['produtos', 'Vendas por produto (curva ABC)'], ['formas', 'Por forma de pagamento'], ['horas', 'Por dia e horário'], ['operadores', 'Por operador'], ['perdas', 'Perdas'], ['estoque', 'Estoque valorizado'], ['caixas', 'Fechamentos de caixa'], ['canceladas', 'Cancelamentos e descontos']];
  const r = relatorio(FR.tipo);
  return `<div class="top"><h1>Relatórios</h1><div class="row" style="flex:0 0 auto"><button class="btn" id="r-csv">Exportar planilha</button><button class="btn" id="r-imp">Imprimir</button></div></div>
  <div class="card"><div class="row"><div style="flex:2 1 240px"><label>Relatório</label><select id="r-t">${opcoes(tipos, FR.tipo)}</select></div>
    <div><label>De</label><input type="date" id="r-de" value="${FR.de}"></div><div><label>Até</label><input type="date" id="r-ate" value="${FR.ate}"></div>
    <div style="flex:0 0 auto">${[['Hoje', 0], ['7 dias', 6], ['30 dias', 29]].map(([n, d]) => `<button class="btn sm" data-per="${d}">${n}</button>`).join(' ')} <button class="btn sm" data-per="mes">Este mês</button></div></div></div>
  <div class="card tbl" id="rel">${r.html}</div>`;
}
function relatorio(t) {
  const vs = vendasPeriodo();
  const tab = (cab, linhas, nums = []) => ({ cab, linhas, html: `<table><thead><tr>${cab.map((c, i) => `<th class="${nums.includes(i) ? 'n' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map((c, i) => `<td class="${nums.includes(i) ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cab.length}" class="muted">Sem dados no período.</td></tr>`}</tbody></table>` });
  if (t === 'dre') {
    const receita = r2(vs.reduce((s, v) => s + v.total, 0));
    const cmv = r2(vs.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.qtd * (i.custo || 0), 0), 0));
    const perdas = r2(DB.s.movEstoque.filter(m => m.tipo === 'perda' && diaDe(m.data) >= FR.de && diaDe(m.data) <= FR.ate).reduce((s, m) => s + -m.qtd * (m.custo || 0), 0));
    const outrasEnt = DB.s.financeiro.filter(f => f.tipo === 'entrada' && f.pago && f.dataPagamento >= FR.de && f.dataPagamento <= FR.ate && f.categoria !== 'Aporte do dono');
    const desp = DB.s.financeiro.filter(f => f.tipo === 'saida' && f.pago && f.dataPagamento >= FR.de && f.dataPagamento <= FR.ate && !/^Compra/.test(f.categoria) && f.categoria !== 'Retirada do dono');
    const porCat = {}; desp.forEach(f => porCat[f.categoria] = r2((porCat[f.categoria] || 0) + f.valor));
    const outras = r2(outrasEnt.reduce((s, f) => s + f.valor, 0)), despT = r2(desp.reduce((s, f) => s + f.valor, 0));
    const bruto = r2(receita - cmv), liquido = r2(bruto + outras - perdas - despT);
    const pc = (v) => receita ? num(v / receita * 100, 1) + '%' : '';
    const linhas = [['Vendas no balcão', brl(receita), '100%'], ['(−) Custo da carne vendida (CMV)', brl(-cmv), pc(cmv)], ['= Lucro bruto', brl(bruto), pc(bruto)],
      ['(+) Outras entradas (contratos, etc.)', brl(outras), pc(outras)], ['(−) Perdas de estoque', brl(-perdas), pc(perdas)],
      ...Object.entries(porCat).map(([c, v]) => ['(−) ' + c, brl(-v), pc(v)]), ['= Resultado do período', brl(liquido), pc(liquido)]];
    const r = tab(['Linha', 'Valor', '% das vendas'], linhas, [1, 2]);
    r.html = `<p class="small muted">Compras de mercadoria não entram como despesa aqui: entram como custo quando a carne é vendida (CMV). Retiradas e aportes do dono ficam de fora. O custo vem do cadastro de cada produto.</p>` + r.html.replace(/<tr><td class="">= /g, '<tr style="font-weight:700;background:#f7f2ee"><td class="">= ');
    return r;
  }
  if (t === 'produtos') {
    const m = {}; vs.forEach(v => v.itens.forEach(i => { const x = m[i.produtoId] = m[i.produtoId] || { nome: i.nome, un: i.unidade, q: 0, tot: 0, custo: 0 }; x.q += i.qtd; x.tot += i.total; x.custo += i.qtd * (i.custo || 0); }));
    const arr = Object.values(m).sort((a, b) => b.tot - a.tot); const total = arr.reduce((s, x) => s + x.tot, 0) || 1; let ac = 0;
    return tab(['Produto', 'Quantidade', 'Faturamento', 'Lucro bruto', 'Margem', '% do total', 'Curva'], arr.map(x => { const antes = ac / total; ac += x.tot; return [x.nome, num(x.q) + ' ' + x.un, brl(x.tot), brl(x.tot - x.custo), num(x.tot ? (x.tot - x.custo) / x.tot * 100 : 0, 1) + '%', num(x.tot / total * 100, 1) + '%', antes < 0.8 ? 'A' : antes < 0.95 ? 'B' : 'C']; }), [1, 2, 3, 4, 5]);
  }
  if (t === 'formas') {
    const m = {}; vs.forEach(v => v.pagamentos.forEach(p => m[p.forma] = (m[p.forma] || 0) + p.valor));
    const tot = Object.values(m).reduce((s, x) => s + x, 0) || 1;
    return tab(['Forma', 'Valor', '%'], Object.entries(m).sort((a, b) => b[1] - a[1]).map(([f, v]) => [FORMAS[f], brl(v), num(v / tot * 100, 1) + '%']), [1, 2]);
  }
  if (t === 'horas') {
    const sem = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']; const m = {};
    vs.forEach(v => { const d = new Date(v.data); const k = sem[d.getDay()] + ' · ' + String(d.getHours()).padStart(2, '0') + 'h'; const x = m[k] = m[k] || { n: 0, t: 0, o: d.getDay() * 100 + d.getHours() }; x.n++; x.t += v.total; });
    return tab(['Dia e hora', 'Vendas', 'Faturamento', 'Ticket médio'], Object.entries(m).sort((a, b) => a[1].o - b[1].o).map(([k, x]) => [k, x.n, brl(x.t), brl(x.t / x.n)]), [1, 2, 3]);
  }
  if (t === 'operadores') {
    const m = {}; vs.forEach(v => { const x = m[v.usuarioId] = m[v.usuarioId] || { n: 0, t: 0, d: 0 }; x.n++; x.t += v.total; x.d += v.desconto + v.itens.reduce((s, i) => s + (i.desconto || 0), 0); });
    return tab(['Operador', 'Vendas', 'Faturamento', 'Ticket médio', 'Descontos dados'], Object.entries(m).map(([u, x]) => [nomeUsuario(u), x.n, brl(x.t), brl(x.t / x.n), brl(x.d)]), [1, 2, 3, 4]);
  }
  if (t === 'perdas') {
    const l = DB.s.movEstoque.filter(m => m.tipo === 'perda' && diaDe(m.data) >= FR.de && diaDe(m.data) <= FR.ate);
    return tab(['Data', 'Produto', 'Quantidade', 'Valor a custo', 'Motivo', 'Quem'], l.map(m => { const p = DB.produto(m.produtoId) || {}; return [horaBR(m.data), p.nome, num(-m.qtd) + ' ' + (p.unidade || ''), brl(-m.qtd * (m.custo || 0)), m.obs, nomeUsuario(m.usuarioId)]; }), [2, 3]);
  }
  if (t === 'estoque') {
    const ps = DB.s.produtos.filter(p => p.ativo !== false).sort((a, b) => b.estoque * b.custo - a.estoque * a.custo);
    return tab(['Produto', 'Estoque', 'Custo', 'Valor a custo', 'Valor a preço de venda'], ps.map(p => [p.nome, num(p.estoque) + ' ' + p.unidade, brl(p.custo), brl(Math.max(0, p.estoque) * p.custo), brl(Math.max(0, p.estoque) * p.preco)]), [1, 2, 3, 4]);
  }
  if (t === 'caixas') {
    const l = DB.s.caixas.filter(c => c.status === 'fechado' && diaDe(c.fechamento) >= FR.de && diaDe(c.fechamento) <= FR.ate);
    return tab(['Nº', 'Operador', 'Abertura', 'Fechamento', 'Vendido', 'Sangrias', 'Diferença'], l.map(c => { const r = resumoCaixa(c); return [c.numero, nomeUsuario(c.usuarioId), horaBR(c.abertura), horaBR(c.fechamento), brl(r.totalVendas), brl(r.sang), brl(c.diferencaTotal)]; }), [4, 5, 6]);
  }
  if (t === 'canceladas') {
    const canc = DB.s.vendas.filter(v => v.status === 'cancelada' && diaDe(v.data) >= FR.de && diaDe(v.data) <= FR.ate).map(v => [horaBR(v.data), 'Venda ' + v.numero + ' cancelada', brl(v.total), nomeUsuario(v.usuarioId), nomeUsuario(v.canceladaPor) + ' · ' + v.motivo]);
    const desc = vs.filter(v => v.desconto || v.itens.some(i => i.desconto)).map(v => [horaBR(v.data), 'Desconto na venda ' + v.numero, brl(v.desconto + v.itens.reduce((s, i) => s + (i.desconto || 0), 0)), nomeUsuario(v.usuarioId), '']);
    return tab(['Data', 'O quê', 'Valor', 'Operador', 'Liberado por / motivo'], [...canc, ...desc], [2]);
  }
  return { html: '', cab: [], linhas: [] };
}
function ligarRelatorios() {
  $('#r-t').onchange = (e) => { FR.tipo = e.target.value; render(); };
  $('#r-de').onchange = (e) => { FR.de = e.target.value; render(); };
  $('#r-ate').onchange = (e) => { FR.ate = e.target.value; render(); };
  $('#r-csv').onclick = () => { const r = relatorio(FR.tipo); baixar(`relatorio-${FR.tipo}-${FR.de}-a-${FR.ate}.csv`, csv([r.cab, ...r.linhas]), 'text/csv'); };
  $('#r-imp').onclick = () => imprimir(`<h2>${esc(DB.s.config.loja)} · ${esc($('#r-t').selectedOptions[0].text)}</h2><p>${dataBR(FR.de)} a ${dataBR(FR.ate)}</p>${$('#rel').innerHTML}`);
  $('#app').onclick = (e) => {
    const b = e.target.closest('[data-per]'); if (!b) return;
    if (b.dataset.per === 'mes') { FR.de = inicioMes(); FR.ate = hoje(); } else { FR.de = addDias(hoje(), -b.dataset.per); FR.ate = hoje(); }
    render();
  };
}

/* ---------- Documentos ---------- */
const CAT_DOC = ['Nota fiscal de compra', 'Boleto', 'Comprovante de pagamento', 'Contrato', 'Alvará e licenças', 'Vigilância sanitária', 'Funcionários', 'Impostos', 'Outros'];
const FD = { cat: '', busca: '' };
function telaDocumentos() {
  const l = DB.s.documentos.filter(d => (!FD.cat || d.categoria === FD.cat) && (!FD.busca || (d.nome + ' ' + d.descricao).toLowerCase().includes(FD.busca.toLowerCase()))).slice().reverse();
  const venc = DB.s.documentos.filter(d => d.validade && diasAte(d.validade) <= 30);
  return `<div class="top"><h1>Documentos</h1>${pode('documentos.editar') ? '<button class="btn p" id="nd">+ Guardar documento</button>' : ''}</div>
  ${venc.length ? `<div class="alert warn">Documentos vencendo em 30 dias: ${venc.map(d => `${esc(d.nome)} (${dataBR(d.validade)})`).join(', ')}</div>` : ''}
  <div class="card"><div class="row"><div><label>Categoria</label><select id="fd-c">${opcoes(CAT_DOC, FD.cat, 'Todas')}</select></div><div style="flex:2 1 240px"><label>Buscar</label><input id="fd-b" value="${esc(FD.busca)}"></div></div></div>
  <div class="card tbl"><table><thead><tr><th>Documento</th><th>Categoria</th><th>Data</th><th>Validade</th><th>Tamanho</th><th>Guardado por</th><th></th></tr></thead><tbody>
  ${l.map(d => `<tr><td><b>${esc(d.nome)}</b><div class="small muted">${esc(d.descricao)}</div></td><td>${esc(d.categoria)}</td><td>${dataBR(d.dataDoc)}</td><td>${d.validade ? `<span class="tag ${diasAte(d.validade) < 0 ? 'bad' : diasAte(d.validade) <= 30 ? 'warn' : 'ok'}">${dataBR(d.validade)}</span>` : ''}</td><td class="small">${num(d.tamanho / 1024, 0)} KB</td><td class="small">${esc(nomeUsuario(d.usuarioId))}</td>
    <td class="right"><button class="btn sm" data-abrir="${d.id}">Abrir</button> <button class="btn sm" data-down="${d.id}">Baixar</button> ${pode('documentos.editar') ? `<button class="btn sm bad" data-arq="${d.id}">Arquivar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhum documento guardado.</td></tr>'}
  </tbody></table></div>
  ${DB.s.documentosArquivados && DB.s.documentosArquivados.length ? `<details class="card"><summary>Arquivados (${DB.s.documentosArquivados.length})</summary><table>${DB.s.documentosArquivados.map(d => `<tr><td>${esc(d.nome)}</td><td>${esc(d.categoria)}</td><td><button class="btn sm" data-down="${d.id}">Baixar</button> <button class="btn sm" data-rest="${d.id}">Restaurar</button></td></tr>`).join('')}</table></details>` : ''}`;
}
function ligarDocumentos() {
  $('#fd-c').onchange = (e) => { FD.cat = e.target.value; render(); };
  $('#fd-b').onchange = (e) => { FD.busca = e.target.value; render(); };
  $('#nd') && ($('#nd').onclick = () => modal({ titulo: 'Guardar documento', wide: true,
    corpo: `<label>Arquivo (PDF, foto, planilha · até 15 MB)</label><input type="file" name="arq" accept=".pdf,image/*,.xml,.xls,.xlsx,.doc,.docx,.csv,.txt">
      <div class="row"><div style="flex:2 1 220px"><label>Nome</label><input name="nome" placeholder="ex.: NF 1234 Frigorífico X"></div><div><label>Categoria</label><select name="categoria">${opcoes(CAT_DOC)}</select></div></div>
      <div class="row"><div><label>Data do documento</label><input type="date" name="dataDoc" value="${hoje()}"></div><div><label>Validade (alvará, licença…)</label><input type="date" name="validade"></div></div>
      <label>Descrição</label><input name="descricao">`,
    onOk: async (el) => {
      const f = $('[name=arq]', el).files[0]; if (!f) { toast('Escolha o arquivo', true); return false; }
      if (f.size > 15 * 1024 * 1024) { toast('Arquivo maior que 15 MB', true); return false; }
      const d = formDados(el); delete d.arq;
      const doc = { id: uid(), ...d, nome: d.nome || f.name, arquivo: f.name, tipoArq: f.type, tamanho: f.size, criado: agora(), usuarioId: USER.id };
      await idbPut('arquivos', doc.id, f);
      DB.s.documentos.push(doc); log('documento guardado', doc.nome); DB.salvar(); render();
    } }));
  $('#app').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.abrir || b.dataset.down || b.dataset.arq || b.dataset.rest; if (!id) return;
    const todos = [...DB.s.documentos, ...(DB.s.documentosArquivados || [])]; const d = todos.find(x => x.id === id);
    if (b.dataset.abrir || b.dataset.down) {
      const blob = await idbGet('arquivos', id); if (!blob) { toast('Arquivo não encontrado neste computador', true); return; }
      if (b.dataset.down) baixar(d.arquivo || d.nome, blob); else window.open(URL.createObjectURL(blob), '_blank');
    }
    if (b.dataset.arq) {
      if (!(await confirmar(`Arquivar “${esc(d.nome)}”? Ele sai da lista, mas continua guardado e pode ser restaurado.`))) return;
      DB.s.documentos = DB.s.documentos.filter(x => x.id !== id); (DB.s.documentosArquivados = DB.s.documentosArquivados || []).push({ ...d, arquivadoEm: agora() });
      log('documento arquivado', d.nome); DB.salvar(); render();
    }
    if (b.dataset.rest) { DB.s.documentosArquivados = DB.s.documentosArquivados.filter(x => x.id !== id); DB.s.documentos.push(d); DB.salvar(); render(); }
  };
}

/* ---------- Usuários e permissões ---------- */
function telaUsuarios() {
  const papeis = Object.entries(DB.s.papeis);
  return `<div class="top"><h1>Usuários e permissões</h1><div class="row" style="flex:0 0 auto"><button class="btn" id="npap">+ Novo cargo</button><button class="btn p" id="nu">+ Novo usuário</button></div></div>
  <div class="card tbl"><table><thead><tr><th>Nome</th><th>Usuário</th><th>Cargo</th><th>Situação</th><th></th></tr></thead><tbody>
  ${DB.s.usuarios.map(u => `<tr><td><b>${esc(u.nome)}</b></td><td>${esc(u.login)}</td><td>${esc((DB.s.papeis[u.papel] || {}).nome || u.papel)}</td><td>${u.ativo !== false ? '<span class="tag ok">ativo</span>' : '<span class="tag">bloqueado</span>'}</td><td class="right"><button class="btn sm" data-edu="${u.id}">Editar</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="card tbl"><h2>O que cada cargo pode fazer</h2><p class="small muted">Marque e desmarque. Vale na hora. O Gestor sempre pode tudo.</p>
  <table class="perm-grid"><thead><tr><th>Permissão</th>${papeis.map(([k, p]) => `<th style="text-align:center">${esc(p.nome)}</th>`).join('')}</tr></thead><tbody>
  ${PERMISSOES.map(([perm, nome]) => `<tr><td>${esc(nome)}</td>${papeis.map(([k, p]) => `<td><input type="checkbox" style="width:auto" data-perm="${perm}" data-papel="${k}" ${p.perms.includes(perm) ? 'checked' : ''} ${k === 'gestor' ? 'disabled' : ''}></td>`).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}
function editarUsuario(u) {
  const novo = !u; u = u || { papel: 'caixa', ativo: true };
  modal({ titulo: novo ? 'Novo usuário' : 'Editar usuário',
    corpo: `<label>Nome</label><input name="nome" value="${esc(u.nome || '')}"><div class="row"><div><label>Usuário (para entrar)</label><input name="login" value="${esc(u.login || '')}" autocomplete="off"></div>
      <div><label>${novo ? 'Senha' : 'Nova senha (vazio = não muda)'}</label><input name="senha" type="password" autocomplete="new-password"></div></div>
      <div class="row"><div><label>Cargo</label><select name="papel">${opcoes(Object.entries(DB.s.papeis).map(([k, p]) => [k, p.nome]), u.papel)}</select></div>
      <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="ativo" style="width:auto" ${u.ativo !== false ? 'checked' : ''}> Ativo (pode entrar)</label></div>`,
    onOk: async (el) => {
      const d = formDados(el);
      if (!d.nome.trim() || !d.login.trim()) { toast('Preencha nome e usuário', true); return false; }
      if (DB.s.usuarios.some(x => x.login.toLowerCase() === d.login.trim().toLowerCase() && x.id !== u.id)) { toast('Esse usuário já existe', true); return false; }
      if (novo && d.senha.length < 4) { toast('Senha com pelo menos 4 caracteres', true); return false; }
      const gestoresAtivos = DB.s.usuarios.filter(x => x.papel === 'gestor' && x.ativo !== false && x.id !== u.id).length;
      if (!novo && u.papel === 'gestor' && (d.papel !== 'gestor' || !d.ativo) && gestoresAtivos === 0) { toast('Precisa ficar ao menos um Gestor ativo', true); return false; }
      Object.assign(u, { nome: d.nome.trim(), login: d.login.trim(), papel: d.papel, ativo: d.ativo });
      if (d.senha) { u.salt = uid(); u.hash = await hashSenha(d.senha, u.salt); }
      if (novo) { u.id = uid(); u.criado = agora(); DB.s.usuarios.push(u); }
      log(novo ? 'usuário criado' : 'usuário alterado', `${u.nome} · ${DB.s.papeis[u.papel].nome}`); DB.salvar(); render();
    } });
}
function ligarUsuarios() {
  $('#nu').onclick = () => editarUsuario();
  $('#npap').onclick = () => modal({ titulo: 'Novo cargo', corpo: '<label>Nome do cargo</label><input name="n" placeholder="ex.: Entregador">', onOk: (el) => {
    const n = $('[name=n]', el).value.trim(); if (!n) return false;
    const k = n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '') || uid();
    if (DB.s.papeis[k]) { toast('Esse cargo já existe', true); return false; }
    DB.s.papeis[k] = { nome: n, perms: ['produtos.ver'] }; log('cargo criado', n); DB.salvar(); render(); } });
  $('#app').onclick = (e) => { const b = e.target.closest('[data-edu]'); if (b) editarUsuario(DB.usuario(b.dataset.edu)); };
  $('#app').onchange = (e) => {
    const c = e.target.closest('[data-perm]'); if (!c) return;
    const p = DB.s.papeis[c.dataset.papel];
    if (c.checked) { if (!p.perms.includes(c.dataset.perm)) p.perms.push(c.dataset.perm); } else p.perms = p.perms.filter(x => x !== c.dataset.perm);
    log('permissão alterada', `${p.nome}: ${c.dataset.perm} ${c.checked ? 'liberada' : 'retirada'}`); DB.salvar(); toast('Permissão salva');
  };
}

/* ---------- Configurações e backup ---------- */
function telaConfig() {
  const c = DB.s.config, b = c.balanca;
  const ultimo = localStorage.getItem('ultimo-backup');
  return `<div class="top"><h1>Configurações</h1></div>
  <div class="alert ${ultimo && diasAte(ultimo) >= -1 ? 'ok' : 'warn'}">Os dados ficam guardados neste computador, neste navegador. ${ultimo ? `Último backup: ${dataBR(ultimo)}.` : 'Você ainda não fez backup.'} Faça backup todo dia e guarde fora do computador (pen drive, Google Drive).</div>
  <div class="grid g2">
  <div class="card"><h2>Dados da loja (saem no cupom)</h2>
    <label>Nome</label><input id="c-loja" value="${esc(c.loja)}"><label>CNPJ</label><input id="c-doc" value="${esc(c.documento)}">
    <label>Endereço</label><input id="c-end" value="${esc(c.endereco)}"><label>Telefone</label><input id="c-tel" value="${esc(c.telefone)}">
    <label>Rodapé do cupom</label><input id="c-rod" value="${esc(c.rodapeCupom)}">
    <label>Avisar validade com quantos dias de antecedência</label><input id="c-val" inputmode="numeric" value="${c.alertaValidadeDias}">
    <label>Categorias de produto (separe por vírgula)</label><input id="c-cat" value="${esc(c.categorias.join(', '))}"></div>
  <div class="card"><h2>Etiqueta da balança</h2><p class="small muted">Para o caixa ler a etiqueta que a balança imprime (EAN-13 que começa com 2). Confira no manual da balança e teste com uma etiqueta real.</p>
    <label>A etiqueta começa com</label><input id="b-pre" value="${esc(b.prefixo)}">
    <label>Quantos dígitos tem o código do produto</label><select id="b-dig">${opcoes([['4', '4 (ex.: 2 0012 …)'], ['5', '5'], ['6', '6']], b.digitosCodigo)}</select>
    <label>A etiqueta traz</label><select id="b-tipo">${opcoes([['preco', 'O preço total (R$)'], ['peso', 'O peso (kg)']], b.tipoValor)}</select>
    <label style="margin-top:10px">Testar uma etiqueta: passe o leitor aqui</label><input id="b-teste" placeholder="2001230012345" data-noenter><div id="b-res" class="small"></div></div></div>
  ${cartaoNuvem()}
  <div class="card"><h2>⚖️ Conexão com a balança</h2>
    <p class="small muted">Com a balança conectada, o peso aparece sozinho no caixa quando você escolhe um produto vendido por quilo.</p>
    <div class="row"><div><label>Como a balança se liga</label><select id="bc-tipo">${opcoes([['serial', 'USB ou cabo serial (RS-232)'], ['bluetooth', 'Bluetooth'], ['rede', 'Wi-Fi ou cabo de rede']], cfgBal().tipo)}</select></div>
      <div class="bc-serial"><label>Velocidade (baud)</label><select id="bc-baud">${opcoes(['2400', '4800', '9600', '19200', '38400', '115200'], String(cfgBal().baud))}</select></div>
      <div class="bc-serial"><label>Pedir o peso</label><select id="bc-enq">${opcoes([['1', 'Sim: o sistema pergunta (ENQ)'], ['0', 'Não: a balança manda sozinha']], cfgBal().enq ? '1' : '0')}</select></div>
      <div class="bc-rede"><label>Endereço da ponte</label><input id="bc-url" value="${esc(cfgBal().url)}"></div></div>
    <div class="row" style="margin-top:10px;align-items:center"><div style="flex:0 0 auto">${BAL.conectada ? `<span class="tag ok">conectada (${BAL.tipo})</span> <button class="btn sm" id="bc-off">Desligar</button>` : '<button class="btn p" id="bc-on">Conectar balança</button>'}</div>
      <div>Peso agora: <span id="bc-peso">${textoPeso()}</span></div></div>
    <details style="margin-top:10px"><summary class="small">Como ligar cada tipo</summary><div class="small">
      <p><b>USB ou serial:</b> ligue o cabo, escolha a velocidade do manual da balança (Toledo e Filizola costumam usar 2400, 4800 ou 9600) e clique em Conectar. O Chrome mostra a lista de portas: escolha a da balança. Se o peso não aparecer, troque a velocidade ou o “Pedir o peso”. Na balança, deixe ligado o protocolo de comunicação com computador.</p>
      <p><b>Bluetooth:</b> ligue o Bluetooth da balança, clique em Conectar e escolha a balança na lista. Funciona com balanças que seguem o padrão Bluetooth de balança ou que mandam o peso como texto (módulos serial-Bluetooth). Cada vez que abrir o sistema, clique em Conectar de novo (regra do navegador).</p>
      <p><b>Wi-Fi ou rede:</b> o navegador não pode falar direto com aparelhos da rede. Rode o programa <code>ponte-balanca.py</code> (fica na pasta do sistema) no computador do caixa com o IP e a porta da balança; ele entrega o peso para cá. Se a sua balança de rede é das que imprimem etiqueta, o caminho mais simples é pesar e imprimir a etiqueta lá: o caixa lê a etiqueta (veja “Etiqueta da balança” acima).</p></div></details></div>
  <div class="card"><h2>Leitor de código de barras</h2>
    <p class="small"><b>Leitor USB comum (a maioria):</b> é só ligar no computador. Ele funciona como um teclado: lê o código e aperta Enter sozinho. Não precisa instalar nada. Teste no campo abaixo.</p>
    <input id="lt-teste" placeholder="Clique aqui e passe o leitor em qualquer produto" data-noenter><div id="lt-res" class="small" style="margin-top:4px"></div>
    <p class="small" style="margin-top:12px"><b>Leitor serial (porta COM / RS-232):</b> conecte aqui. Funciona no Chrome e no Edge. Depois de conectado, o sistema reconecta sozinho quando abrir.</p>
    <div class="row" style="justify-content:flex-start"><div style="flex:0 0 140px"><label>Velocidade (baud)</label><select id="lt-baud">${opcoes(['9600', '19200', '38400', '57600', '115200'], c.leitorBaud || '9600')}</select></div>
      <div style="flex:0 0 auto">${LEITOR.ativo ? '<span class="tag ok">conectado</span> <button class="btn sm" id="lt-off">Desligar</button>' : '<button class="btn" id="lt-on">Conectar leitor serial</button>'}</div></div>
    <p class="small muted">Sem leitor? No celular ou tablet, o botão “📷 Câmera” do caixa lê o código pela câmera (quando o navegador permite).</p></div>
  <div class="card"><button class="btn p" id="c-salvar">Salvar configurações</button></div>
  <div class="card"><h2>Backup</h2><div class="row" style="justify-content:flex-start">
    <button class="btn p" id="bk-exp" style="flex:0 0 auto">Baixar backup completo</button>
    <label class="btn" style="flex:0 0 auto;margin:0">Restaurar de um backup <input type="file" id="bk-imp" accept=".json" class="hide"></label></div>
    <p class="small muted">O backup inclui os documentos guardados. Restaurar troca tudo o que está aqui pelo conteúdo do arquivo.</p></div>`;
}
function ligarConfig() {
  $('#c-salvar').onclick = () => {
    const c = DB.s.config;
    Object.assign(c, { loja: $('#c-loja').value, documento: $('#c-doc').value, endereco: $('#c-end').value, telefone: $('#c-tel').value, rodapeCupom: $('#c-rod').value,
      alertaValidadeDias: parseInt($('#c-val').value) || 0, categorias: $('#c-cat').value.split(',').map(s => s.trim()).filter(Boolean) });
    c.balanca = { prefixo: $('#b-pre').value.trim() || '2', digitosCodigo: +$('#b-dig').value, tipoValor: $('#b-tipo').value };
    log('configurações alteradas'); DB.salvar(); toast('Configurações salvas'); render();
  };
  ligarCartaoNuvem();
  const mostrarTipo = () => { const t = $('#bc-tipo').value; $$('.bc-serial').forEach(e => e.classList.toggle('hide', t !== 'serial')); $$('.bc-rede').forEach(e => e.classList.toggle('hide', t !== 'rede')); };
  mostrarTipo();
  $('#bc-tipo').onchange = () => { cfgBal().tipo = $('#bc-tipo').value; DB.salvar(); mostrarTipo(); };
  $('#bc-baud').onchange = (e) => { cfgBal().baud = +e.target.value; DB.salvar(); };
  $('#bc-enq').onchange = (e) => { cfgBal().enq = e.target.value === '1'; DB.salvar(); };
  $('#bc-url').onchange = (e) => { cfgBal().url = e.target.value.trim(); DB.salvar(); };
  $('#bc-on') && ($('#bc-on').onclick = async () => {
    const t = cfgBal().tipo;
    const ok = t === 'serial' ? await conectarBalancaSerial(true) : t === 'bluetooth' ? await conectarBalancaBluetooth() : await conectarBalancaRede(true);
    if (ok) log('balança conectada', t); render();
  });
  $('#bc-off') && ($('#bc-off').onclick = async () => { await desconectarBalanca(); render(); });
  const vivo = () => { const el = document.getElementById('bc-peso'); if (el) el.innerHTML = textoPeso(); };
  BAL.ouvintes.add(vivo);
  $('#lt-teste').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const c = e.target.value.trim(); e.target.value = '';
    const p = DB.s.produtos.find(x => x.codigo === c); const et = !p && lerEtiquetaBalanca(c);
    $('#lt-res').innerHTML = `Leitor funcionando ✅ Código lido: <b>${esc(c)}</b>${eanValido(c) ? ' (EAN-13 válido)' : ''} · ${p ? 'produto: <b>' + esc(p.nome) + '</b>' : et && et.produto ? 'etiqueta da balança: <b>' + esc(et.produto.nome) + '</b>' : 'não cadastrado'}`;
  });
  $('#lt-baud').onchange = (e) => { DB.s.config.leitorBaud = e.target.value; DB.salvar(); };
  $('#lt-on') && ($('#lt-on').onclick = async () => { await conectarLeitorSerial(true); render(); });
  $('#lt-off') && ($('#lt-off').onclick = async () => { await desconectarLeitorSerial(); render(); });
  $('#b-teste').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return; e.preventDefault();
    DB.s.config.balanca = { prefixo: $('#b-pre').value.trim() || '2', digitosCodigo: +$('#b-dig').value, tipoValor: $('#b-tipo').value };
    const r = lerEtiquetaBalanca(e.target.value.trim());
    $('#b-res').innerHTML = !r ? 'Não é uma etiqueta de balança com essa configuração.' : r.naoAchou ? `Código do produto lido: <b>${r.naoAchou}</b>. Nenhum produto tem esse código de balança.` : `Produto: <b>${esc(r.produto.nome)}</b> · ${num(r.qtd)} kg${r.total != null ? ' · ' + brl(r.total) : ''}`;
  });
  $('#bk-exp').onclick = async () => {
    await DB.salvarJa();
    const arqs = await idbAll('arquivos'); const docs = {};
    for (const [k, blob] of Object.entries(arqs)) docs[k] = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
    baixar(`backup-point-da-carne-${hoje()}.json`, JSON.stringify({ tipo: 'backup-point-da-carne', criado: agora(), estado: DB.s, arquivos: docs }), 'application/json');
    localStorage.setItem('ultimo-backup', hoje()); log('backup baixado'); DB.salvar(); render();
  };
  $('#bk-imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let dados; try { dados = JSON.parse(await f.text()); } catch (er) { toast('Arquivo inválido', true); return; }
    if (dados.tipo !== 'backup-point-da-carne' || !dados.estado) { toast('Este arquivo não é um backup do sistema', true); return; }
    if (!(await confirmar(`Restaurar o backup de ${horaBR(dados.criado)}? Tudo o que está neste computador será trocado por ele. Baixe um backup do estado atual antes, por segurança.`))) return;
    DB.s = dados.estado;
    for (const [k, url] of Object.entries(dados.arquivos || {})) { const blob = await (await fetch(url)).blob(); await idbPut('arquivos', k, blob); }
    await DB.salvarJa(); toast('Backup restaurado. Entre de novo.'); USER = null; sessionStorage.removeItem('uid'); render();
  };
}

/* ---------- Auditoria ---------- */
function telaLog() {
  const l = DB.s.log.slice().reverse().slice(0, 500);
  return `<div class="top"><h1>Histórico de ações</h1></div><div class="card tbl"><table><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody>
  ${l.map(x => `<tr><td>${horaBR(x.data)}</td><td>${esc(nomeUsuario(x.usuarioId))}</td><td>${esc(x.acao)}</td><td class="small">${esc(x.detalhe)}</td></tr>`).join('')}</tbody></table></div>`;
}
