/* Conexão com a balança: USB/serial, Bluetooth e Wi-Fi/rede
   - USB / serial (RS-232, USB-serial): Web Serial (Chrome e Edge no computador)
   - Bluetooth (BLE): Web Bluetooth (Chrome e Edge; no Android também)
   - Wi-Fi / rede: o navegador não abre conexão direta com a balança na rede,
     então o programa "ponte-balanca.py" (nesta pasta) conversa com ela e entrega o peso ao sistema. */
'use strict';

const BAL = { tipo: '', conectada: false, peso: null, estavel: false, quando: 0, porta: null, reader: null, timer: null, dispositivo: null, ouvintes: new Set() };
function cfgBal() {
  const c = DB.s.config;
  c.balConexao = Object.assign({ tipo: 'serial', baud: 9600, enq: true, intervalo: 400, url: 'http://127.0.0.1:8766' }, c.balConexao || {});
  return c.balConexao;
}
function avisarPeso(peso, estavel) {
  BAL.peso = peso; BAL.estavel = estavel; BAL.quando = Date.now();
  BAL.ouvintes.forEach(f => { try { f(peso, estavel); } catch (e) { } });
}
const pesoRecente = () => BAL.conectada && BAL.peso != null && Date.now() - BAL.quando < 3000;

/* Lê o texto que a balança manda e acha o peso em kg.
   Aceita os formatos mais comuns: "1.234", "01,234 kg", "ST,GS,+  1.234kg", "  1234 g", "01234" (gramas, Toledo/Filizola).
   "IIIII" / "NNNNN" / "SSSSS" (Toledo) = peso instável, negativo ou sobrecarga. */
function interpretarPeso(txt) {
  const t = String(txt).replace(/[\x00-\x1f]/g, ' ').trim();
  if (!t) return null;
  if (/^[INS]{3,}$/i.test(t.replace(/\s/g, ''))) return { peso: null, estavel: false };
  const instavel = /\bUS\b|unstable|instavel|\?/i.test(t);
  const m = t.match(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(kg|g)?/i);
  if (!m) return null;
  let s = m[1].replace(/\s/g, ''), v;
  if (/[.,]/.test(s)) v = parseFloat(s.replace(',', '.'));
  else v = parseInt(s, 10) / 1000; /* número sem vírgula: a balança manda em gramas */
  if ((m[2] || '').toLowerCase() === 'g' && /[.,]/.test(s)) v = v / 1000;
  if (isNaN(v)) return null;
  return { peso: r3(v), estavel: !instavel };
}

/* ---------- USB / serial ---------- */
async function conectarBalancaSerial(pedir = true) {
  if (!('serial' in navigator)) { if (pedir) toast('Este navegador não fala com USB/serial. Use o Chrome ou o Edge no computador.', true); return false; }
  const cfg = cfgBal();
  try {
    let porta;
    if (pedir) porta = await navigator.serial.requestPort();
    else { const ps = await navigator.serial.getPorts(); porta = ps.find(p => p !== LEITOR.porta); if (!porta) return false; }
    await porta.open({ baudRate: +cfg.baud, dataBits: 8, stopBits: 1, parity: 'none' });
    Object.assign(BAL, { tipo: 'serial', conectada: true, porta });
    localStorage.setItem('balanca-auto', 'serial');
    lerBalancaSerial(porta);
    if (cfg.enq) {
      const w = porta.writable.getWriter();
      BAL.timer = setInterval(() => w.write(new Uint8Array([0x05])).catch(() => { }), +cfg.intervalo || 400);
      BAL.writer = w;
    }
    toast('Balança conectada (USB/serial)'); return true;
  } catch (e) { if (pedir) toast('A balança não conectou: ' + e.message, true); return false; }
}
async function lerBalancaSerial(porta) {
  const dec = new TextDecoder('latin1'); let buf = '';
  while (porta.readable && BAL.conectada) {
    const reader = porta.readable.getReader(); BAL.reader = reader;
    try {
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        /* quadros terminam em ETX (0x03), CR ou LF */
        let i; while ((i = buf.search(/[\x03\r\n]/)) >= 0) {
          const q = buf.slice(0, i); buf = buf.slice(i + 1);
          const r = interpretarPeso(q); if (r) avisarPeso(r.peso, r.estavel);
        }
        if (buf.length > 200) buf = buf.slice(-50);
      }
    } catch (e) { break; } finally { reader.releaseLock(); }
  }
}

/* ---------- Bluetooth (BLE) ---------- */
const BLE = {
  balancaPadrao: 0x181d, medida: 0x2a9d,                               /* serviço "Weight Scale" do Bluetooth */
  nus: '6e400001-b5a3-f393-e0a9-e50e24dcca9e', nusTx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e', /* "serial" Nordic */
  hm10: 0xffe0, hm10c: 0xffe1,                                         /* módulos serial-Bluetooth comuns (HM-10) */
};
async function conectarBalancaBluetooth() {
  if (!('bluetooth' in navigator)) { toast('Este navegador não usa Bluetooth. Use o Chrome ou o Edge (computador ou Android). No iPhone não funciona.', true); return false; }
  try {
    const disp = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [BLE.balancaPadrao, BLE.nus, BLE.hm10] });
    const gatt = await disp.gatt.connect();
    let carac = null, modo = '';
    for (const [serv, car, m] of [[BLE.balancaPadrao, BLE.medida, 'padrao'], [BLE.nus, BLE.nusTx, 'texto'], [BLE.hm10, BLE.hm10c, 'texto']]) {
      try { const s = await gatt.getPrimaryService(serv); carac = await s.getCharacteristic(car); modo = m; break; } catch (e) { }
    }
    if (!carac) { gatt.disconnect(); toast('Essa balança Bluetooth usa um formato próprio que o sistema ainda não conhece. Me mande o modelo para eu configurar.', true); return false; }
    const dec = new TextDecoder(); let buf = '';
    carac.addEventListener('characteristicvaluechanged', (ev) => {
      const dv = ev.target.value;
      if (modo === 'padrao') {
        const flags = dv.getUint8(0), bruto = dv.getUint16(1, true);
        const imperial = flags & 1;
        const kg = imperial ? bruto * 0.01 * 0.45359237 : bruto * 0.005;
        avisarPeso(r3(kg), true);
      } else {
        buf += dec.decode(dv.buffer);
        let i; while ((i = buf.search(/[\x03\r\n]/)) >= 0) { const q = buf.slice(0, i); buf = buf.slice(i + 1); const r = interpretarPeso(q); if (r) avisarPeso(r.peso, r.estavel); }
        if (buf.length > 200) buf = '';
      }
    });
    await carac.startNotifications();
    disp.addEventListener('gattserverdisconnected', () => { BAL.conectada = false; toast('Balança Bluetooth desconectada', true); });
    Object.assign(BAL, { tipo: 'bluetooth', conectada: true, dispositivo: disp });
    toast('Balança conectada (Bluetooth): ' + (disp.name || 'sem nome')); return true;
  } catch (e) { if (e.name !== 'NotFoundError') toast('A balança Bluetooth não conectou: ' + e.message, true); return false; }
}

/* ---------- Wi-Fi / rede (pela ponte local) ---------- */
async function conectarBalancaRede(avisar = true) {
  const cfg = cfgBal();
  try {
    const r = await fetch(cfg.url.replace(/\/$/, '') + '/peso', { cache: 'no-store' }); if (!r.ok) throw new Error('resposta ' + r.status);
    await r.json();
  } catch (e) {
    if (avisar) toast('Não achei a ponte da balança em ' + cfg.url + '. Abra o programa ponte-balanca.py neste computador.', true);
    return false;
  }
  Object.assign(BAL, { tipo: 'rede', conectada: true });
  localStorage.setItem('balanca-auto', 'rede');
  BAL.timer = setInterval(async () => {
    try { const j = await (await fetch(cfg.url.replace(/\/$/, '') + '/peso', { cache: 'no-store' })).json(); if (j.peso != null || j.estavel === false) avisarPeso(j.peso, !!j.estavel); }
    catch (e) { }
  }, +cfg.intervalo || 400);
  if (avisar) toast('Balança conectada (Wi-Fi/rede)'); return true;
}

async function desconectarBalanca() {
  clearInterval(BAL.timer); BAL.timer = null; BAL.conectada = false; localStorage.removeItem('balanca-auto');
  try { if (BAL.writer) { BAL.writer.releaseLock(); BAL.writer = null; } if (BAL.reader) await BAL.reader.cancel(); if (BAL.porta) await BAL.porta.close(); } catch (e) { }
  try { if (BAL.dispositivo && BAL.dispositivo.gatt.connected) BAL.dispositivo.gatt.disconnect(); } catch (e) { }
  Object.assign(BAL, { porta: null, reader: null, dispositivo: null, peso: null, tipo: '' });
  toast('Balança desligada');
}
/* reconecta sozinho ao abrir o sistema (USB e rede; Bluetooth pede um clique por segurança do navegador) */
function reconectarBalanca() {
  const t = localStorage.getItem('balanca-auto');
  if (t === 'serial') conectarBalancaSerial(false);
  if (t === 'rede') conectarBalancaRede(false);
}
function textoPeso() {
  if (!BAL.conectada) return '<span class="muted">Balança não conectada</span>';
  if (!pesoRecente()) return '<span class="tag warn">esperando a balança…</span>';
  if (BAL.peso == null) return '<span class="tag warn">peso instável</span>';
  return `<b style="font-size:1.3rem">${num(BAL.peso)} kg</b> ${BAL.estavel ? '<span class="tag ok">estável</span>' : '<span class="tag warn">mexendo</span>'}`;
}
