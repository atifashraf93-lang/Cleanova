/* Starts the web app in a headless browser and opens every bottom tab and key tools; any uncaught error fails the build. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', 'www');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); } });
});
srv.listen(8199, async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/app.js', async r => { const resp = await r.fetch(); let t = await resp.text(); t = t.replace('var CL = { views: {} };', 'var CL = window.CL = { views: {} };'); r.fulfill({ response: resp, body: t, contentType: 'application/javascript' }); });
  await p.route(/googleapis|github|firebase/, r => r.abort());
  await p.goto('http://localhost:8199/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { document.querySelector('#modal').hidden = true; });
  const ok = [];
  for (const id of ['life', 'chat', 'health', 'news', 'home', 'days']) {
    await p.evaluate(i => { CL.S.granted = true; CL.S.back = []; CL.S.view = i; CL.render(); }, id); await p.waitForTimeout(300);
    ok.push(id + ':' + (await p.evaluate(() => document.getElementById('body').innerText.length > 20)));
  }
  for (const id of ['settings', 'diag', 'family', 'studio', 'tbook', 'kids', 'sensors', 'noise', 'speed', 'level', 'light', 'vib', 'wifi', 'bills', 'fuel', 'coords', 'tts']) {
    await p.evaluate(i => { CL.S.back = []; CL.S.view = i; CL.render(); }, id); await p.waitForTimeout(300);
    ok.push(id + ':' + (await p.evaluate(() => document.getElementById('body').innerText.length > 5)));
  }
  /* bills: data from the first bills tool (a plain list) must survive the upgrade, nothing hidden, numbers cleaned */
  const bills = await p.evaluate(() => {
    CL.store('life.bills', [{ id: 'a1', type: 'elec', title: 'Home', comp: 'LESCO', ref: '04-1112-3456789-0', day: 12, amt: '3200', paid: {} }, { id: 'a2', type: 'rent', title: 'Rent', day: 5, amt: '45000', paid: {} }]);
    const d = CL.billsData(); CL.S.back = []; CL.S.view = 'bills'; CL.render();
    return d.items.map(b => b.co + ':' + b.num).join(',') + '|' + document.getElementById('body').innerText.includes('Rent');
  });
  /* Today card: a medicine whose time has passed stays until it is ticked, and own records can be searched */
  const today = await p.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 3); d.setHours(0, 0, 0, 0);
    CL.store('life.rem', [{ id: 'sm1', nid: 1, title: 'Smoke pill', cat: 'med', at: d.getTime(), rep: 'daily' }]);
    CL.store('life.ledger', [{ id: 's2', t: 1, who: 'Kamran', amt: 5000, dir: 'owed', note: '', done: 0 }]);
    CL.S.back = []; CL.S.view = 'life'; CL.render();
    const b = document.querySelector('#tdc [data-tdok="sm1"]'); if (!b) return false; b.click();
    return !document.querySelector('#tdc [data-tdok="sm1"]') && CL.findMine('kamran', x => String(x).toLowerCase()).includes('Kamran');
  });
  ok.push('today:' + today);
  ok.push('billsMigrate:' + (bills === 'lesco:04111234567890,other:|true'));
  /* text to voice: a WAV from the (mock) engine must become a real MP3 with lamejs */
  const mp3 = await p.evaluate(async () => {
    const r = await window.SpeechMock.synth({ text: 'آزمائش کے لیے ایک جملہ', format: 'raw', save: false, rate: 1 });
    const s = atob(r.b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    const blob = await CL.ttsTest.toMp3(CL.ttsTest.parseWav(a.buffer));
    const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    return blob.size > 1000 && h[0] === 0xFF && (h[1] & 0xE0) === 0xE0;
  });
  ok.push('ttsMp3:' + mp3);
  console.log(ok.join(' '));
  await b.close(); srv.close();
  const bad = errs.filter(e => !/plugin|Capacitor/i.test(e));
  if (bad.length || ok.some(x => /:false/.test(x))) { console.log('FAIL', JSON.stringify(bad), ok.join(' ')); process.exit(1); }
  console.log('smoke ok');
});
