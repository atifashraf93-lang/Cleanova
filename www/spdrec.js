/* Cleanova Life: daily speed record.
   Two sources, both kept only on the phone:
   1. the daily movement record (TravelPlugin, runs in the background when turned on): vehicle distance, vehicle time, top speed per day;
   2. this file's own log, filled while the Speedometer screen or the Home speed card has GPS on.
   For each day the source with more driving time gives the average; the top speed is the higher of the two.
   Only driving counts (faster than about 8 km/h), so walking does not pull the average down. */
window.CLifeInit20 = function (CL) {
  'use strict';
  var S = CL.S, T = CL.T, tt = CL.tt, $ = CL.$, V = CL.views, U = CL.u, lget = U.lget, lset = U.lset;
  var VEH = 2.3; /* m/s, about 8 km/h: same line the daily record uses between walking and vehicle */

  CL.regTool('spdrec', '📊', 1, ['رفتار کا روزانہ ریکارڈ', 'Daily speed record'], 'sense', ['آج کی اوسط اور تیز ترین رفتار، پچھلے دن', "Today's average and top speed, past days"], 'رفتار speed average اوسط record ریکارڈ daily روزانہ top تیز km/h', false);

  function dkey(t) { var d = new Date(t); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); }
  function isMph() { return !!lget('spmph', false); }
  function cv(ms) { return ms * (isMph() ? 2.23694 : 3.6); }
  function unit() { return isMph() ? 'mph' : 'km/h'; }
  function dist(m) { var d = isMph() ? m / 1609.34 : m / 1000; return d.toFixed(d < 10 ? 1 : 0) + (isMph() ? ' mi' : ' km'); }
  function hm(sec) { var m = Math.round(sec / 60); return m < 60 ? m + tt(' منٹ', ' min') : Math.floor(m / 60) + tt(' گھنٹے ', ' h ') + (m % 60) + tt(' منٹ', ' min'); }

  /* ---------- the app's own log ---------- */
  var LC = null, dirty = false;
  function load() { if (!LC) { LC = lget('spdlog', {}) || {}; } return LC; }
  function flush() {
    if (!dirty) return; dirty = false;
    var L = load(), ks = Object.keys(L).sort(); while (ks.length > 120) delete L[ks.shift()];
    lset('spdlog', L);
  }
  setInterval(flush, 10000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  /* dd metres covered in dts seconds between two good fixes; v the GPS speed now (m/s) */
  CL.spdLog = function (dd, dts, v) {
    var L = load(), k = dkey(Date.now()), x = L[k] || (L[k] = { d: 0, s: 0, mx: 0 });
    if (dd > 2 && dts > 0 && dts <= 30) { var sv = dd / dts; if (sv >= VEH && sv < 70) { x.d += dd; x.s += dts; dirty = true; } }
    if (v >= VEH && v < 70 && v > x.mx) { x.mx = v; dirty = true; }
  };

  /* ---------- merge with the daily movement record ---------- */
  var NAT = null;
  function TP() { var C = window.Capacitor; return (C && C.Plugins && C.Plugins.Travel && !window.CLEANOVA_MOCK) ? C.Plugins.Travel : window.TravelMock; }
  function fetchNat(cb) {
    var p = TP(); if (!p || !p.dayList) { cb(); return; }
    p.dayList({ days: 31 }).then(function (r) { NAT = (r && r.days) || []; cb(); }).catch(function () { cb(); });
  }
  function days() {
    var L = load(), out = {};
    Object.keys(L).forEach(function (k) { var x = L[k]; out[k] = { d: x.d, s: x.s, mx: x.mx, src: 'app' }; });
    (NAT || []).forEach(function (x) {
      if (x.vehSec == null) return; /* app version without the new fields */
      var o = out[x.date] || (out[x.date] = { d: 0, s: 0, mx: 0, src: 'day' });
      if (x.vehSec > o.s) { o.d = x.vehicle || 0; o.s = x.vehSec; o.src = 'day'; }
      if ((x.maxSp || 0) > o.mx) o.mx = x.maxSp;
    });
    return out;
  }
  function avg(o) { return o && o.s >= 60 && o.d > 0 ? o.d / o.s : null; }
  /* short line for the Home speed card */
  CL.spdTodayText = function () {
    var o = days()[dkey(Date.now())], a = avg(o);
    if (!a) return '';
    return tt('آج اوسط ', 'Today avg ') + Math.round(cv(a)) + ' · ' + tt('تیز ترین ', 'top ') + Math.round(cv(o.mx)) + ' ' + unit();
  };

  /* ---------- screen ---------- */
  V.spdrec = function () {
    CL.setTop(T('رفتار کا روزانہ ریکارڈ', 'Daily speed record'));
    paint();
    fetchNat(function () { if (S.view === 'spdrec') paint(); });
  };
  function paint() {
    flush();
    var D = days(), now = Date.now(), tk = dkey(now), to = D[tk], ta = avg(to), u = unit(), h = '';
    h += '<div class="card" style="margin-top:8px;text-align:center"><div class="mut" style="font-size:13px">' + tt('آج کی اوسط رفتار', "Today's average speed") + '</div>' +
      '<div style="font:800 56px/1.15 system-ui;direction:ltr;margin-top:4px">' + (ta ? Math.round(cv(ta)) : '–') + ' <span style="font-size:16px;font-weight:600" class="mut">' + u + '</span></div>' +
      (ta ? '<div class="mut" style="font-size:12px">' + tt('صرف گاڑی میں چلنے کا وقت گنا گیا، رکنا اور پیدل چلنا نہیں', 'Only time moving in a vehicle counts, not stops or walking') + '</div>' : '<div class="mut" style="font-size:13px;margin-top:4px">' + tt('آج ابھی کوئی گاڑی کا سفر ریکارڈ نہیں ہوا', 'No vehicle travel recorded today yet') + '</div>') +
      '</div>';
    if (to && (to.s || to.mx)) {
      h += '<div class="card"><div class="kv"><span>🏁 ' + tt('تیز ترین رفتار', 'Top speed') + '</span><b style="direction:ltr">' + Math.round(cv(to.mx)) + ' ' + u + '</b></div>' +
        '<div class="kv"><span>🚗 ' + tt('گاڑی میں فاصلہ', 'Distance by vehicle') + '</span><b style="direction:ltr">' + dist(to.d) + '</b></div>' +
        '<div class="kv"><span>⏱ ' + tt('گاڑی میں وقت', 'Time in vehicle') + '</span><b>' + hm(to.s) + '</b></div>' +
        '<div class="kv"><span>' + tt('ذریعہ', 'Source') + '</span><b style="font-size:12.5px">' + (to.src === 'day' ? tt('روزانہ نقل و حرکت کا ریکارڈ', 'Daily movement record') : tt('رفتار میٹر (ایپ کھلی ہونے پر)', 'Speedometer (while app open)')) + '</b></div></div>';
    }
    /* last 7 days together */
    var wk = { d: 0, s: 0, mx: 0 }, list = [];
    for (var i = 0; i < 14; i++) {
      var k = dkey(now - i * 86400000), o = D[k];
      if (i < 7 && o) { wk.d += o.d; wk.s += o.s; if (o.mx > wk.mx) wk.mx = o.mx; }
      list.push({ k: k, i: i, o: o });
    }
    var wa = avg(wk);
    h += '<div class="card"><div class="kv"><span>' + tt('پچھلے 7 دن کی اوسط', 'Last 7 days average') + '</span><b style="direction:ltr">' + (wa ? Math.round(cv(wa)) + ' ' + u : '–') + '</b></div>' +
      '<div class="kv"><span>' + tt('7 دن میں تیز ترین', 'Top in 7 days') + '</span><b style="direction:ltr">' + (wk.mx ? Math.round(cv(wk.mx)) + ' ' + u : '–') + '</b></div>' +
      '<div class="kv"><span>' + tt('7 دن گاڑی میں', 'By vehicle in 7 days') + '</span><b style="direction:ltr">' + dist(wk.d) + ' · ' + hm(wk.s) + '</b></div></div>';
    /* day by day bars */
    var top = 1; list.forEach(function (x) { var a = avg(x.o); if (a && cv(a) > top) top = cv(a); if (x.o && cv(x.o.mx) > top) top = cv(x.o.mx); });
    h += '<div class="sec">' + tt('دن بہ دن', 'DAY BY DAY') + '</div><div class="card">' + list.map(function (x) {
      var a = avg(x.o), d = new Date(now - x.i * 86400000);
      var lbl = x.i === 0 ? tt('آج', 'Today') : x.i === 1 ? tt('کل', 'Yesterday') : d.toLocaleDateString(CL.PREF && CL.PREF.lang === 'en' ? 'en-GB' : 'ur-PK', { weekday: 'short', day: 'numeric', month: 'short' });
      var wA = a ? Math.max(3, cv(a) / top * 100) : 0, wM = x.o && x.o.mx ? Math.max(3, cv(x.o.mx) / top * 100) : 0;
      return '<div style="padding:7px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between;font-size:13.5px"><span>' + lbl + '</span><b style="direction:ltr;font-family:system-ui">' +
        (a ? Math.round(cv(a)) + ' ' + u + ' <span class="mut" style="font-weight:500">· ' + tt('تیز ', 'top ') + Math.round(cv(x.o.mx)) + '</span>' : '<span class="mut" style="font-weight:500">–</span>') + '</b></div>' +
        (a || wM ? '<div style="position:relative;height:6px;border-radius:3px;background:var(--soft,rgba(127,127,127,.12));margin-top:5px;direction:ltr"><i style="position:absolute;left:0;top:0;bottom:0;width:' + wM + '%;border-radius:3px;background:var(--acc);opacity:.28"></i><i style="position:absolute;left:0;top:0;bottom:0;width:' + wA + '%;border-radius:3px;background:var(--acc)"></i></div>' : '') + '</div>';
    }).join('') + '<div class="mut" style="font-size:11.5px;margin-top:8px">' + tt('گہری پٹی = اوسط، ہلکی پٹی = تیز ترین', 'Dark bar = average, light bar = top speed') + '</div></div>';
    var noNat = !NAT || !NAT.some(function (x) { return x.vehSec != null; });
    h += '<div class="card"><b>' + tt('ریکارڈ کیسے بنتا ہے', 'How it is recorded') + '</b><p class="mut" style="font-size:12.5px;margin:6px 0 0">' +
      tt('پورے دن کا ریکارڈ "روزانہ نقل و حرکت" سے آتا ہے، جو ایپ بند ہونے پر بھی چلتا ہے۔ وہ بند ہو تو صرف تب ریکارڈ بنتا ہے جب رفتار میٹر یا ہوم کا رفتار کارڈ کھلا ہو۔ سب کچھ صرف آپ کے فون میں رہتا ہے۔', 'The full-day record comes from "Daily movement", which runs even when the app is closed. Without it, speed is recorded only while the speedometer or the Home speed card is open. Everything stays on your phone.') + '</p>' +
      (noNat ? '<button class="btn" id="srDays" style="min-height:44px;font-size:15px">' + T('روزانہ نقل و حرکت کا ریکارڈ کھولیں', 'Open daily movement record') + '</button>' : '') +
      '<button class="btn o" id="srSpeed" style="min-height:44px;font-size:15px">🚗 ' + T('رفتار میٹر کھولیں', 'Open speedometer') + '</button>' +
      '<button class="btn o" id="srClear" style="min-height:40px;font-size:13px;margin-top:6px">' + T('ایپ کا رفتار لاگ صاف کریں', 'Clear the app speed log') + '</button></div>' + CL.footer();
    $('#body').innerHTML = h;
    var b = $('#srDays'); if (b) b.onclick = function () { S.dl = null; CL.go('days'); };
    $('#srSpeed').onclick = function () { CL.go('speed'); };
    $('#srClear').onclick = function () {
      var c = $('#srClear'); if (!c.dataset.sure) { c.dataset.sure = '1'; c.innerHTML = T('تصدیق کے لیے دوبارہ دبائیں', 'Tap again to confirm'); return; }
      LC = {}; dirty = false; lset('spdlog', {}); paint(); CL.toast('رفتار لاگ صاف ہو گیا', 'Speed log cleared');
    };
  }
};
