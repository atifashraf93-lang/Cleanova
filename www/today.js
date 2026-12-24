/* Cleanova Life: "Today" card on Home (medicine, bills, reminders and money owed in one place) and
   search inside the user's own records. Everything is read from this phone's storage; nothing is sent. */
window.CLifeInit21 = function (CL) {
  'use strict';
  var S = CL.S, tt = CL.tt, esc = CL.esc, ico = CL.ico, U = CL.u, lget = U.lget, lset = U.lset, L = U.L, rgba = U.rgba;
  var MAX = 6, open = false;
  function pad(n) { return String(n).padStart(2, '0'); }
  function clock(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function rs(n) { return '<bdi dir="ltr">Rs ' + Math.round(n).toLocaleString('en') + '</bdi>'; }

  /* the time today at which a reminder falls, or null. nextOcc() moves on once the time has passed; a missed dose must stay visible */
  function todayAt(r, now) {
    var a = new Date(r.at), n = new Date(now), t = new Date(now); if (isNaN(a)) return null;
    t.setHours(a.getHours(), a.getMinutes(), 0, 0);
    if (r.rep === 'none') return a.toDateString() === n.toDateString() ? a.getTime() : null;
    if (r.at > t.getTime() + 60000 && a.toDateString() !== n.toDateString()) return null; /* a repeating reminder that has not started yet */
    if (r.rep === 'weekly' && a.getDay() !== n.getDay()) return null;
    if (r.rep === 'monthly' && a.getDate() !== n.getDate()) return null;
    if (r.rep === 'yearly' && (a.getDate() !== n.getDate() || a.getMonth() !== n.getMonth())) return null;
    return t.getTime();
  }
  function rows(now) {
    now = now || Date.now();
    var out = [], done = 0, taken = lget('taken', {}), day = U.dkey(new Date(now));
    lget('rem', []).forEach(function (r) {
      var t = todayAt(r, now), c = U.RC[r.cat] || U.RC.other;
      if (t !== null) {
        if (taken[r.id + day]) { done++; return; }
        var late = t < now - 60000;
        out.push({ k: 'rem', id: r.id, p: late ? 1 : 2, t: t, c: c[0], ic: ico(c[1]), a: esc(r.title), b: L(c[2]) + ' · <bdi dir="ltr">' + clock(t) + '</bdi>' + (late ? ' · ' + tt('وقت گزر گیا', 'time passed') : ''), hot: late, chk: 1 });
        return;
      }
      var n = U.nextOcc(r), tm = new Date(now); tm.setDate(tm.getDate() + 1);
      if (n && r.cat !== 'med' && new Date(n).toDateString() === tm.toDateString()) out.push({ k: 'rem', id: r.id, p: 4, t: n, c: c[0], ic: ico(c[1]), a: esc(r.title), b: tt('کل ', 'Tomorrow ') + '<bdi dir="ltr">' + clock(n) + '</bdi>' });
    });
    var bd = CL.billsData ? CL.billsData() : { items: [] };
    bd.items.forEach(function (b) {
      if (b.paid || b.est) return; var n = CL.billDaysLeft(b.due); if (n === null || n > 5) return;
      var nm = CL.billLabel(b);
      out.push({ k: 'bills', p: n <= 0 ? 0 : 3, t: now + n * 864e5, c: 4, ic: '<span style="font-size:18px">' + nm[1] + '</span>', a: esc(nm[0]) + (b.amt ? ' · ' + rs(b.amt) : ''), hot: n <= 0,
        b: n < 0 ? tt('آخری تاریخ گزر گئی', 'Due date has passed') : n === 0 ? tt('آج آخری تاریخ ہے', 'Due today') : n === 1 ? tt('کل آخری تاریخ', 'Due tomorrow') : tt(n + ' دن باقی', n + ' days left') });
    });
    var inn = 0, outt = 0; lget('ledger', []).forEach(function (x) { if (!x.done) { if (x.dir === 'owed') inn += x.amt; else outt += x.amt; } });
    if (inn || outt) out.push({ k: 'ledger', p: 5, t: 0, c: 6, ic: ico('card'), a: tt('ادھار', 'Money ledger'), b: [inn ? tt('لینا ہے ', 'to receive ') + rs(inn) : '', outt ? tt('دینا ہے ', 'to pay ') + rs(outt) : ''].filter(Boolean).join(' · ') });
    out.sort(function (x, y) { return x.p - y.p || x.t - y.t; });
    return { list: out, done: done, due: out.filter(function (x) { return x.p <= 2; }).length };
  }
  CL.todayRows = rows;

  function html() {
    var d = rows(), l = open ? d.list : d.list.slice(0, MAX);
    var h = '<div class="tdh"><b>' + tt('آج', 'Today') + '</b><span>' + (d.due ? tt(d.due + ' کام باقی', d.due + ' to do') : d.done ? '✓ ' + tt('آج کے سب کام ہو گئے', 'All done for today') : '') + '</span></div>';
    h += l.map(function (x) {
      return '<div class="tdr' + (x.hot ? ' hot' : '') + '"><button class="tdm" data-tdgo="' + x.k + '"><span class="tdi" style="background:' + rgba(x.c, .18) + ';color:rgb(var(--c' + x.c + '))">' + x.ic + '</span><span class="tdt"><b>' + x.a + '</b><small>' + x.b + '</small></span></button>' +
        (x.chk ? '<button class="tdc" data-tdok="' + esc(x.id) + '" aria-label="' + tt('ہو گیا', 'Done') + '">' + ico('check') + '</button>' : '') + '</div>';
    }).join('');
    if (!d.list.length) h += '<p class="tde">' + (d.done ? tt('آج مزید کچھ باقی نہیں۔', 'Nothing else today.') : tt('دوا، بل، یاد دہانی یا ادھار لکھیں، وقت آنے پر یہیں نظر آئیں گے۔', 'Add a medicine, bill, reminder or loan and it will show here when it is due.')) + '</p>';
    if (d.list.length > MAX) h += '<button class="tdx" id="tdall">' + (open ? tt('کم دکھائیں', 'Show less') : tt('باقی ' + (d.list.length - MAX) + ' بھی دکھائیں', 'Show ' + (d.list.length - MAX) + ' more')) + '</button>';
    return h + '<div class="tda">' + [['exp', tt('خرچ', 'Expense')], ['med', tt('دوا', 'Medicine')], ['rem', tt('یاد دہانی', 'Reminder')], ['bills', tt('بل', 'Bill')], ['ledger', tt('ادھار', 'Loan')]].map(function (x) { return '<button data-tdadd="' + x[0] + '">+ ' + x[1] + '</button>'; }).join('') + '</div>';
  }
  function go(k) { S.remCat = k === 'med' ? 'med' : null; CL.go(k === 'med' ? 'rem' : k); }
  function paint(c) {
    c.innerHTML = html();
    [].forEach.call(c.querySelectorAll('[data-tdgo]'), function (b) { b.onclick = function () { go(b.dataset.tdgo); }; });
    [].forEach.call(c.querySelectorAll('[data-tdadd]'), function (b) { b.onclick = function () { go(b.dataset.tdadd); }; });
    [].forEach.call(c.querySelectorAll('[data-tdok]'), function (b) {
      b.onclick = function () {
        var k = b.dataset.tdok + U.dkey(), t = lget('taken', {}); t[k] = 1; lset('taken', t); paint(c);
        var m = document.getElementById('toast'); CL.toast('ہو گیا', 'Done');
        var u = document.createElement('button'); u.className = 'tdun'; u.textContent = tt('واپس کریں', 'Undo'); if (m) m.appendChild(u); u.onclick = function () { var q = lget('taken', {}); delete q[k]; lset('taken', q); m.hidden = true; if (document.body.contains(c)) paint(c); };
      };
    });
    var a = c.querySelector('#tdall'); if (a) a.onclick = function () { open = !open; paint(c); };
  }
  /* must run before the hook that arranges Home (tools12.js) */
  CL.homeHooks.unshift(function () {
    if (S.view !== 'life' || document.getElementById('tdc')) return; var g = document.querySelector('#body .lgreet'); if (!g) return;
    var c = document.createElement('div'); c.className = 'card'; c.id = 'tdc'; g.insertAdjacentElement('afterend', c); paint(c);
  });

  /* ================= SEARCH IN OWN RECORDS ================= */
  function dt(t) { return t ? U.fday(t) : ''; }
  function records() {
    var o = [], EN = { food: 'کھانا food', travel: 'سفر پیٹرول transport petrol', bills: 'بل bills', shop: 'خریداری shopping', health: 'دوا صحت health', edu: 'تعلیم education', other: 'دیگر other' };
    function add(v, ic, a, b, t, x) { a = String(a || '').trim(); if (a) o.push({ v: v, ic: ic, a: a, b: b, t: t || 0, x: x || '' }); }
    (CL.billsData ? CL.billsData().items : []).forEach(function (b) { var n = CL.billLabel(b); add('bills', n[1], n[0] + (b.num ? ' · ' + b.num : ''), tt('بل', 'Bill') + (b.amt ? ' · Rs ' + b.amt.toLocaleString('en') : ''), 0, 'bill bijli gas بل ' + b.co + ' ' + (b.amt || '')); });
    lget('rem', []).forEach(function (r) { var c = U.RC[r.cat] || U.RC.other; add('rem', r.cat === 'med' ? '💊' : '🔔', r.title, L(c[2]), r.at, c[2].join(' ') + ' dawa'); });
    lget('exp', []).forEach(function (e) { var n = e.note || e.n || ''; add('exp', '💳', (n || (EN[e.cat] || EN.other).split(' ')[0]) + ' · Rs ' + (+e.amt).toLocaleString('en'), tt('خرچ', 'Expense') + ' · ' + dt(e.t), e.t, 'kharch ' + (EN[e.cat] || '') + ' ' + e.amt); });
    lget('ledger', []).forEach(function (x) { add('ledger', '🤝', x.who + ' · Rs ' + (+x.amt).toLocaleString('en'), (x.dir === 'owed' ? tt('لینا ہے', 'Owes me') : tt('دینا ہے', 'I owe')) + (x.done ? ' · ' + tt('ادا ہو گیا', 'settled') : '') + (x.note ? ' · ' + x.note : ''), x.t, 'udhar ادھار ' + x.amt); });
    lget('nums', []).forEach(function (x) { add('mynums', '🔢', x.l + ' · ' + x.v, tt('میرے نمبرز', 'My numbers'), 0, ''); });
    lget('parcels', []).forEach(function (x) { add('parcel', '📦', x.no, tt('پارسل', 'Parcel') + (x.t ? ' · ' + x.t : ''), x.at, x.c); });
    lget('journal', []).forEach(function (x) { add('journal', '📔', x.x.length > 70 ? x.x.slice(0, 70) + '…' : x.x, tt('ڈائری', 'Journal') + ' · ' + dt(x.t), x.t, x.x); });
    return o;
  }
  CL.findMine = function (q, norm) {
    var w = norm(q).split(/\s+/).filter(Boolean); if (!w.length || w.join('').length < 2) return '';
    var hit = records().filter(function (r) { var h = norm(r.a + ' ' + r.b + ' ' + r.x), g = h.replace(/[,-]/g, ''); return w.every(function (k) { return h.indexOf(k) >= 0 || g.indexOf(k.replace(/[,-]/g, '')) >= 0; }); });
    if (!hit.length) return ''; hit.sort(function (a, b) { return b.t - a.t; });
    return '<div class="sec">' + tt('آپ کے ریکارڈ میں', 'IN YOUR RECORDS') + ' (' + hit.length + ')</div><div class="card tdf">' + hit.slice(0, 8).map(function (r) { return '<button class="tdm" data-fm="' + r.v + '"><span class="tdi">' + r.ic + '</span><span class="tdt"><b dir="auto">' + esc(r.a) + '</b><small>' + esc(r.b) + '</small></span></button>'; }).join('') + (hit.length > 8 ? '<p class="note">' + tt('پہلے 8 دکھائے گئے، مزید لفظ لکھیں', 'First 8 shown, type more to narrow down') + '</p>' : '') + '</div>';
  };

  var st = document.createElement('style');
  st.textContent = '#tdc{margin:12px 0;padding:14px}.tdh{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}.tdh b{font-size:19px}.tdh span{font-size:13px;color:var(--mut)}' +
    '.tdr{display:flex;align-items:center;border-top:1px solid var(--line)}.tdr:first-of-type{border-top:0}.tdm{display:flex;align-items:center;flex:1;min-width:0;min-height:58px;background:none;border:0;color:inherit;text-align:start;padding:6px 0;width:100%}' +
    '.tdi{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:none;margin-inline-end:12px;background:var(--bg)}.tdt{flex:1;min-width:0}.tdt b{display:block;font-size:15.5px;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tdt small{display:block;font-size:13px;line-height:1.5;color:var(--mut)}.tdr.hot small{color:var(--red,#d9534f);font-weight:600}' +
    '.tdc{width:44px;height:44px;border-radius:50%;border:2px solid var(--line);background:none;color:var(--mut);flex:none;display:flex;align-items:center;justify-content:center;margin-inline-start:8px}.tdc:active{background:var(--acc);color:#fff}.tde{color:var(--mut);font-size:14px;margin:4px 0 8px;line-height:1.8}' +
    '.tdx{width:100%;min-height:42px;background:none;border:0;color:var(--acc);font-weight:700}.tda{display:flex;flex-wrap:wrap;margin:8px -3px 0}.tda button{flex:1 0 29%;margin:3px;min-height:40px;padding:0 10px;border-radius:12px;border:1px solid var(--line);background:none;color:var(--text);font-size:13.5px}' +
    '.tdun{margin-inline-start:12px;background:none;border:0;color:inherit;font-weight:800;text-decoration:underline;padding:6px}.tdf .tdm+.tdm{border-top:1px solid var(--line);border-radius:0}';
  document.head.appendChild(st);
};
