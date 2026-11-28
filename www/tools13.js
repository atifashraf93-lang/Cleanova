/* Cleanova Life: mobile security check.
   - Phone check: screen lock, root, USB debugging, developer options, security patch, encryption, Android version -> a score.
   - Apps audit: which apps hold sensitive permissions or came from outside a store. Only looks; the person decides.
   - Scam check: paste a link or SMS and see warning signs. Everything runs on the phone.
   - Password check: strength on the phone; leak check sends only the first 5 characters of a hash (k-anonymity). */
window.CLifeInit18 = function (CL) {
  'use strict';
  var S = CL.S, T = CL.T, tt = CL.tt, $ = CL.$, esc = CL.esc, V = CL.views, U = CL.u;
  var lget = U.lget, lset = U.lset;
  var SEC = function () { var c = window.Capacitor; return (c && c.Plugins && c.Plugins.Security && !window.CLEANOVA_MOCK) ? c.Plugins.Security : window.SecurityMock; };

  CL.regTool('security', '🛡️', 3, ['سکیورٹی چیک', 'Security check'], 'safe', ['فون کی حفاظت، ایپس کی اجازتیں، لنک/SMS اسکیم اور پاس ورڈ ٹیسٹ', 'Phone safety score, app permissions, scam link/SMS check and password test'], 'سکیورٹی حفاظت اسکیم فراڈ لنک پاس ورڈ وائرس اجازتیں security scam phishing password permissions root', true);

  var tab = 'phone', apps = null, appFilter = 'risk', data = null;

  /* ---------- phone check ---------- */
  function patchAgeDays(p) { if (!p) return null; var t = new Date(p + 'T00:00:00'); if (isNaN(t)) return null; return Math.round((Date.now() - t) / 86400000); }
  function checks(d) {
    var out = [], age = patchAgeDays(d.patch);
    function add(id, w, ok, title, sub, fix) { out.push({ id: id, w: w, ok: ok, title: title, sub: sub, fix: fix }); }
    add('lock', 25, d.lock === undefined ? null : d.lock, tt('اسکرین لاک', 'Screen lock'),
      d.lock ? tt('پن، پیٹرن یا فنگر پرنٹ لگا ہے', 'PIN, pattern or fingerprint is set') : tt('لاک نہیں ہے: فون ملے تو کوئی بھی سب کچھ دیکھ سکتا ہے', 'No lock: anyone who picks up the phone sees everything'), 'lock');
    add('root', 20, d.root === undefined ? null : !d.root, tt('روٹ / چھیڑ چھاڑ', 'Root / tampering'),
      d.root ? tt('فون روٹ یا ترمیم شدہ لگتا ہے: بینکنگ ایپس غیر محفوظ ہو سکتی ہیں', 'Phone looks rooted or modified: banking apps may not be safe') : tt('کوئی نشان نہیں ملا', 'No signs found'), null);
    add('patch', 15, age === null ? null : age <= 200, tt('سکیورٹی اپڈیٹ', 'Security update'),
      age === null ? tt('تاریخ معلوم نہیں', 'Date unknown') : (tt('آخری پیچ: ', 'Last patch: ') + d.patch + ' (' + (age > 365 ? tt('1 سال سے پرانا', 'over a year old') : tt(age + ' دن پہلے', age + ' days ago')) + ')'), 'update');
    add('enc', 10, d.enc === undefined ? null : d.enc, tt('ڈیٹا انکرپشن', 'Storage encryption'), d.enc ? tt('فون کا ڈیٹا انکرپٹڈ ہے', 'Phone storage is encrypted') : tt('انکرپشن بند یا معلوم نہیں', 'Encryption is off or unknown'), 'security');
    add('adb', 10, d.adb === undefined ? null : !d.adb, tt('USB ڈیبگنگ', 'USB debugging'), d.adb ? tt('آن ہے: کمپیوٹر سے فون کھل سکتا ہے، بند کر دیں', 'On: a computer can reach the phone, turn it off') : tt('بند ہے', 'Off'), 'dev');
    add('dev', 5, d.dev === undefined ? null : !d.dev, tt('ڈیولپر آپشنز', 'Developer options'), d.dev ? tt('آن ہیں، ضرورت نہ ہو تو بند کریں', 'On; turn off if you do not need them') : tt('بند ہیں', 'Off'), 'dev');
    add('ver', 15, d.sdk === undefined ? null : d.sdk >= 30, tt('اینڈرائیڈ ورژن', 'Android version'), tt('اینڈرائیڈ ' + d.release, 'Android ' + d.release) + (d.sdk < 30 ? tt(' (پرانا: کم حفاظت)', ' (old: fewer protections)') : ''), 'update');
    return out;
  }
  function score(cs) { var t = 0, g = 0; cs.forEach(function (c) { if (c.ok === null) return; t += c.w; if (c.ok) g += c.w; }); return t ? Math.round(g * 100 / t) : 0; }
  function verdict(s) { return s >= 85 ? [tt('محفوظ', 'Safe'), '#22c55e'] : s >= 60 ? [tt('کچھ کمزوریاں', 'Some weak spots'), '#f59e0b'] : [tt('توجہ چاہیے', 'Needs attention'), '#f43f5e']; }
  function ring(s) {
    var v = verdict(s), r = 52, c = 2 * Math.PI * r, o = c * (1 - s / 100);
    return '<div class="secring"><svg viewBox="0 0 130 130" width="150" height="150"><circle cx="65" cy="65" r="' + r + '" fill="none" stroke="rgba(128,128,128,.22)" stroke-width="12"/><circle cx="65" cy="65" r="' + r + '" fill="none" stroke="' + v[1] + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + o.toFixed(1) + '" transform="rotate(-90 65 65)"/></svg><div class="secnum"><b>' + s + '</b><small>/100</small></div></div><div class="secv" style="color:' + v[1] + '">' + v[0] + '</div>';
  }
  function run() {
    var p = SEC(); if (!p) return Promise.resolve(null);
    return p.audit().then(function (d) { data = d; var cs = checks(d), s = score(cs); lset('sec.last', { s: s, t: Date.now(), bad: cs.filter(function (c) { return c.ok === false; }).length }); return d; }).catch(function () { return null; });
  }
  function phoneHtml() {
    if (!data) return '<div class="card center"><p class="note">' + tt('یہ فیچر صرف اصل فون پر کام کرتا ہے۔', 'This works on the real phone only.') + '</p></div>';
    var cs = checks(data), s = score(cs), bad = cs.filter(function (c) { return c.ok === false; });
    var h = '<div class="card center" style="padding:18px 10px">' + ring(s) + '<div class="note" style="margin-top:6px">' + esc(data.model || '') + '</div></div>';
    h += '<div class="sec">' + (bad.length ? tt('یہ ٹھیک کریں', 'FIX THESE') : tt('سب جانچ', 'ALL CHECKS')) + '</div>';
    cs.sort(function (a, b) { return (a.ok === false ? 0 : a.ok === null ? 2 : 1) - (b.ok === false ? 0 : b.ok === null ? 2 : 1); });
    h += cs.map(function (c) {
      return '<div class="card"><div class="row" style="align-items:flex-start;padding:0;border:0"><span style="font-size:22px;width:34px;text-align:center">' + (c.ok === null ? '➖' : c.ok ? '✅' : '⚠️') + '</span><div class="t" style="flex:1;min-width:0"><b>' + c.title + '</b><small class="e" style="display:block;margin-top:2px;white-space:normal">' + c.sub + '</small></div></div>' +
        (c.ok === false && c.fix ? '<button class="sbtn p" style="width:100%;margin-top:8px" data-sfix="' + c.fix + '">' + tt('سیٹنگز کھولیں', 'Open settings') + '</button>' : '') + '</div>';
    }).join('');
    h += '<div class="card"><div class="row" style="padding:0;border:0"><span style="font-size:22px;width:34px;text-align:center">' + (data.vpn ? '🔒' : 'ℹ️') + '</span><div class="t" style="flex:1"><b>VPN</b><small class="e" style="display:block;white-space:normal">' + (data.vpn ? tt('VPN چل رہا ہے', 'A VPN is running') : tt('VPN نہیں ہے۔ پبلک وائی فائی پر بینکنگ نہ کریں۔', 'No VPN. Avoid banking on public Wi-Fi.')) + '</small></div></div></div>';
    h += '<p class="note">' + tt('یہ جانچ صرف دیکھتی ہے، فون میں کچھ نہیں بدلتی۔ یہ اینٹی وائرس نہیں ہے۔', 'This check only looks and changes nothing. It is not an antivirus.') + '</p>';
    return h;
  }

  /* ---------- apps audit ---------- */
  var PW = { sms: 3, bgloc: 3, calls: 2, files: 2, overlay: 2, install: 2, camera: 1, mic: 1, loc: 1, contacts: 1 };
  var PI = { camera: '📷', mic: '🎤', loc: '📍', bgloc: '📍⏱', sms: '💬', contacts: '👥', calls: '📞', files: '🗂️', overlay: '🪟', install: '📦' };
  var PN = { camera: ['کیمرا', 'Camera'], mic: ['مائیک', 'Mic'], loc: ['لوکیشن', 'Location'], bgloc: ['ہر وقت لوکیشن', 'Location always'], sms: ['SMS', 'SMS'], contacts: ['رابطے', 'Contacts'], calls: ['کالز', 'Calls'], files: ['تمام فائلیں', 'All files'], overlay: ['دوسری ایپس پر', 'Draw over apps'], install: ['ایپ انسٹال', 'Install apps'] };
  var STORES = /^(com\.android\.vending|com\.google\.android\.packageinstaller|com\.sec\.android\.app\.samsungapps|com\.xiaomi\.mipicks|com\.huawei\.appmarket|com\.heytap\.market|com\.oppo\.market|com\.vivo\.appstore|com\.amazon\.venezia|com\.android\.packageinstaller)$/;
  function risk(a) { var r = 0; (a.perms || []).forEach(function (p) { r += PW[p] || 0; }); if (!a.inst || !STORES.test(a.inst)) r += 2; return r; }
  function sideloaded(a) { return !a.inst || !STORES.test(a.inst); }
  function appsHtml() {
    if (!apps) return '<div class="card center"><p class="note">' + tt('ایپس کی فہرست لوڈ ہو رہی ہے…', 'Loading apps…') + '</p></div>';
    var list = apps.slice();
    if (appFilter === 'risk') list = list.filter(function (a) { return risk(a) >= 6; });
    else if (appFilter === 'out') list = list.filter(sideloaded);
    else if (appFilter === 'loc') list = list.filter(function (a) { return (a.perms || []).indexOf('bgloc') >= 0; });
    list.sort(function (a, b) { return risk(b) - risk(a); });
    var f = [['risk', tt('زیادہ خطرہ', 'High risk')], ['out', tt('اسٹور سے باہر', 'Outside store')], ['loc', tt('ہر وقت لوکیشن', 'Always-on location')], ['all', tt('سب', 'All')]];
    var h = '<div class="chips" style="flex-wrap:wrap;margin-top:8px">' + f.map(function (x) { return '<button class="chip' + (x[0] === appFilter ? ' on' : '') + '" data-saf="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    h += '<p class="note">' + tt(apps.length + ' انسٹال کی ہوئی ایپس میں سے ' + list.length + ' دکھائی جا رہی ہیں۔', 'Showing ' + list.length + ' of ' + apps.length + ' installed apps.') + '</p>';
    if (!list.length) h += '<div class="card center"><p>✅ ' + tt('اس فلٹر میں کوئی ایپ نہیں', 'No apps in this filter') + '</p></div>';
    h += list.slice(0, 60).map(function (a, i) {
      var rk = risk(a), col = rk >= 6 ? '#f43f5e' : rk >= 3 ? '#f59e0b' : 'var(--acc)';
      return '<div class="card"><div class="row" style="padding:0;align-items:flex-start;border:0"><span class="dd" style="background:' + col + '22;color:' + col + ';font-weight:800">' + (rk >= 6 ? '!' : rk >= 3 ? '•' : '✓') + '</span><div class="t" style="flex:1;min-width:0"><b dir="auto">' + esc(a.name) + '</b><small class="e" style="display:block;direction:ltr;text-align:start">' + esc(a.pkg) + '</small>' +
        '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px">' + (a.perms || []).map(function (p) { return '<span class="pill" style="font-size:11.5px;padding:2px 8px;border-radius:12px;background:var(--card2)">' + PI[p] + ' ' + tt(PN[p][0], PN[p][1]) + '</span>'; }).join('') + (sideloaded(a) ? '<span class="pill" style="font-size:11.5px;padding:2px 8px;border-radius:12px;background:#f59e0b33">📥 ' + tt('اسٹور سے نہیں', 'Not from a store') + '</span>' : '') + '</div></div></div>' +
        '<div class="two" style="margin-top:8px"><button class="sbtn" data-sap="' + esc(a.pkg) + '">⚙️ ' + tt('اجازتیں', 'Permissions') + '</button><button class="sbtn" data-sun="' + esc(a.pkg) + '">🗑️ ' + tt('ہٹائیں', 'Uninstall') + '</button></div></div>';
    }).join('');
    h += '<p class="note">' + tt('زیادہ اجازتیں ہونا خود خطرہ نہیں: کیمرا ایپ کو کیمرا چاہیے۔ دیکھیں کہ ایپ کے کام سے اجازت میل کھاتی ہے یا نہیں۔', 'Many permissions are not danger by themselves: a camera app needs the camera. Check that each permission fits what the app does.') + '</p>';
    return h;
  }
  function loadApps() { var p = SEC(); if (!p) { apps = []; return Promise.resolve(); } return p.apps().then(function (r) { apps = r.apps || []; }).catch(function () { apps = []; }); }

  /* ---------- scam / link check ---------- */
  var OFFICIAL = { hbl: 'hbl.com', ubl: 'ubl.com.pk', meezan: 'meezanbank.com', easypaisa: 'easypaisa.com.pk', jazzcash: 'jazzcash.com.pk', nadra: 'nadra.gov.pk', bisp: 'bisp.gov.pk', ehsaas: 'ehsaas.gov.pk', 'k-electric': 'ke.com.pk', ke: 'ke.com.pk', ssgc: 'ssgc.com.pk', pta: 'pta.gov.pk', sbp: 'sbp.org.pk', alfalah: 'bankalfalah.com', allied: 'abl.com', mcb: 'mcb.com.pk', daraz: 'daraz.pk', careem: 'careem.com', fbr: 'fbr.gov.pk', pakpost: 'pakpost.gov.pk', tcs: 'tcsexpress.com', leopards: 'leopardscourier.com' };
  var SHORT = /(^|\.)(bit\.ly|tinyurl\.com|t\.co|is\.gd|cutt\.ly|rb\.gy|shorturl\.at|tiny\.cc|ow\.ly|goo\.gl|rebrand\.ly|wa\.link)$/i;
  var BADTLD = /\.(xyz|top|click|link|work|loan|gq|tk|ml|cf|ga|icu|buzz|monster|rest|zip|mov)$/i;
  var CUES = [
    [/otp|one.?time|verification code|pin code|ایک بار|او ?ٹی ?پی|پن کوڈ/i, 3, ['OTP یا پن مانگا جا رہا ہے: بینک کبھی نہیں مانگتا', 'Asks for an OTP or PIN: banks never do']],
    [/cnic|شناختی کارڈ|account number|اکاؤنٹ نمبر|password|پاس ورڈ|card number|کارڈ نمبر|cvv/i, 3, ['ذاتی یا بینک معلومات مانگ رہا ہے', 'Asks for personal or bank details']],
    [/prize|winner|won|lottery|reward|انعام|لاٹری|جیت|مبارک|ehsaas|بے نظیر|bisp|8171/i, 2, ['انعام یا امداد کا لالچ', 'Prize or aid bait']],
    [/block|suspend|blocked|expire|limit|بلاک|بند|معطل|ختم ہو|منقطع|disconnect/i, 2, ['اکاؤنٹ بند ہونے کی دھمکی', 'Threat that an account will be closed']],
    [/urgent|immediately|within \d+ (hour|min)|last chance|فوری|جلد|ابھی|آخری موقع|24 گھنٹے/i, 1, ['جلدی کا دباؤ', 'Pressure to act fast']],
    [/click|tap|link|لنک|کلک|ٹچ کریں|visit|login|log in|verify|تصدیق/i, 1, ['لنک دبانے کو کہا جا رہا ہے', 'Asks you to tap a link']],
    [/send (money|rs|payment)|easypaisa|jazzcash|رقم بھیج|پیسے بھیج|ٹرانسفر|advance|ایڈوانس|fee|فیس/i, 2, ['پیسے یا فیس بھیجنے کو کہا', 'Asks you to send money or a fee']],
    [/whatsapp.*(job|earn)|part.?time|work from home|گھر بیٹھے|ڈیلی ?ارننگ|daily earning|investment|crypto|منافع|profit/i, 2, ['گھر بیٹھے کمائی یا منافع کا جھانسہ', 'Easy-money or investment bait']]
  ];
  function hostOf(u) { try { return new URL(/^[a-z]+:\/\//i.test(u) ? u : 'http://' + u).hostname.toLowerCase(); } catch (e) { return ''; } }
  function analyze(text) {
    var pts = 0, why = [], urls = (text.match(/(https?:\/\/[^\s]+|\b[a-z0-9-]+(\.[a-z0-9-]+)+\.[a-z]{2,}(\/[^\s]*)?)/gi) || []).filter(function (u) { return !/^\d+(\.\d+)?$/.test(u); }).slice(0, 5);
    CUES.forEach(function (c) { if (c[0].test(text)) { pts += c[1]; why.push(tt(c[2][0], c[2][1])); } });
    urls.forEach(function (u) {
      var h = hostOf(u); if (!h) return;
      if (SHORT.test(h)) { pts += 2; why.push(tt('چھوٹا لنک (' + h + '): اصل ویب سائٹ چھپی ہوئی ہے', 'Shortened link (' + h + '): real site is hidden')); }
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) { pts += 3; why.push(tt('لنک میں ویب نام کے بجائے IP نمبر ہے', 'Link uses an IP number, not a site name')); }
      if (/^http:\/\//i.test(u)) { pts += 1; why.push(tt('لنک محفوظ (https) نہیں ہے', 'Link is not secure (https)')); }
      if (BADTLD.test(h)) { pts += 2; why.push(tt('مشکوک ویب ایڈریس کا اختتام (' + h.split('.').pop() + ')', 'Suspicious address ending (' + h.split('.').pop() + ')')); }
      if (/xn--/.test(h)) { pts += 2; why.push(tt('ملتے جلتے حروف سے بنایا ہوا نام', 'Look-alike letters in the name')); }
      if (/@/.test(u.replace(/^https?:\/\//i, '').split('/')[0])) { pts += 3; why.push(tt('لنک میں @ ہے: اصل منزل مختلف ہے', 'Link contains @: real destination differs')); }
      if ((h.match(/-/g) || []).length >= 3 || h.split('.').length >= 5) { pts += 1; why.push(tt('بہت لمبا یا عجیب ویب نام', 'Very long or odd site name')); }
      Object.keys(OFFICIAL).forEach(function (k) {
        var re = new RegExp('(^|[.-])' + k.replace('_', '').replace('-', '\\-') + '([.-]|\\d|$)', 'i'), off = OFFICIAL[k];
        if (re.test(h) && !(h === off || h.slice(-off.length - 1) === '.' + off)) { pts += 4; why.push(tt('"' + k.toUpperCase() + '" کا نام ہے مگر اصل سائٹ (' + off + ') نہیں', 'Uses the "' + k.toUpperCase() + '" name but is not the real site (' + off + ')')); }
      });
    });
    var lvl = pts >= 6 ? 2 : pts >= 3 ? 1 : 0;
    return { pts: pts, lvl: lvl, why: why.filter(function (x, i, a) { return a.indexOf(x) === i; }), urls: urls };
  }
  function scamHtml() {
    return '<div class="card"><b>' + tt('لنک یا SMS چیک کریں', 'Check a link or SMS') + '</b><textarea class="inp" id="scT" rows="5" placeholder="' + tt('مشکوک میسج یا لنک یہاں پیسٹ کریں', 'Paste the suspicious message or link here') + '" style="margin-top:8px;width:100%"></textarea><div class="two" style="margin-top:8px"><button class="sbtn" id="scP">📋 ' + tt('پیسٹ', 'Paste') + '</button><button class="sbtn p" id="scG">🔎 ' + tt('چیک کریں', 'Check') + '</button></div></div><div id="scR"></div>' +
      '<div class="card"><b>' + tt('یاد رکھیں', 'Remember') + '</b><p class="note" style="margin-top:6px;line-height:1.9">• ' + tt('بینک، ایزی پیسہ یا جاز کیش کبھی OTP، پن یا پاس ورڈ نہیں مانگتے۔', 'Banks, EasyPaisa and JazzCash never ask for your OTP, PIN or password.') + '<br>• ' + tt('انعام یا امداد کا میسج آئے تو سرکاری نمبر پر خود فون کر کے پوچھیں۔', 'For a prize or aid message, call the official number yourself.') + '<br>• ' + tt('جلدی کا دباؤ دھوکے کی نشانی ہے۔ رک کر کسی اپنے سے پوچھ لیں۔', 'Pressure to hurry is a warning sign. Pause and ask someone you trust.') + '</p></div>';
  }
  function showScam() {
    var t = ($('#scT').value || '').trim(), box = $('#scR'); if (!t) { box.innerHTML = ''; return; }
    var r = analyze(t), L = [[tt('کوئی بڑی نشانی نہیں ملی', 'No clear warning signs'), '#22c55e', '✅'], [tt('مشکوک: احتیاط کریں', 'Suspicious: be careful'), '#f59e0b', '⚠️'], [tt('دھوکے کا امکان بہت زیادہ', 'Very likely a scam'), '#f43f5e', '🚫']][r.lvl];
    box.innerHTML = '<div class="card" style="border-color:' + L[1] + '"><div style="font-size:20px;font-weight:800;color:' + L[1] + '">' + L[2] + ' ' + L[0] + '</div>' + (r.why.length ? '<ul style="margin:8px 0 0;padding-inline-start:20px;line-height:1.9">' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + (r.lvl ? '<p class="note" style="margin-top:8px">' + tt('لنک نہ دبائیں، کوئی کوڈ یا رقم نہ بھیجیں۔ ادارے کے سرکاری نمبر پر خود رابطہ کریں۔', 'Do not tap the link or send any code or money. Contact the organisation on its official number yourself.') + '</p>' : '<p class="note" style="margin-top:8px">' + tt('یہ اندازہ ہے، ضمانت نہیں۔ شک ہو تو لنک نہ کھولیں۔', 'This is an estimate, not a guarantee. When in doubt, do not open it.') + '</p>') + '</div>';
  }

  /* ---------- password check ---------- */
  var COMMON = ['123456', 'password', '12345678', 'qwerty', '123456789', '111111', '12345', 'abc123', 'password1', 'iloveyou', '000000', 'pakistan', 'pakistan123', 'allah', 'allah123', 'muhammad', 'admin', 'welcome', 'letmein', '1234567', '123123', 'qwerty123', 'karachi', 'lahore', '786786', '03001234567'];
  function strength(p) {
    var pool = 0; if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^A-Za-z0-9]/.test(p)) pool += 32;
    var bits = p.length * Math.log(pool || 1) / Math.LN2; if (COMMON.indexOf(p.toLowerCase()) >= 0) bits = 5; if (/^(.)\1+$/.test(p) || /^(0123|1234|abcd|qwer)/i.test(p)) bits = Math.min(bits, 18);
    return bits;
  }
  function sha1(s) { var b = new TextEncoder().encode(s); return crypto.subtle.digest('SHA-1', b).then(function (h) { return Array.prototype.map.call(new Uint8Array(h), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').toUpperCase(); }); }
  function pwHtml() {
    return '<div class="card"><b>' + tt('پاس ورڈ ٹیسٹ', 'Password test') + '</b><input class="inp" id="pwI" type="password" autocomplete="off" placeholder="' + tt('اپنا پاس ورڈ لکھیں', 'Type a password') + '" style="margin-top:8px;direction:ltr;width:100%"><div class="two" style="margin-top:8px"><button class="sbtn" id="pwS">👁️ ' + tt('دکھائیں', 'Show') + '</button><button class="sbtn p" id="pwG">🔎 ' + tt('چیک کریں', 'Check') + '</button></div><p class="note" style="margin-top:8px">' + tt('پاس ورڈ فون سے باہر نہیں جاتا۔ لیک چیک میں صرف اس کے ایک خفیہ کوڈ کے پہلے 5 حروف بھیجے جاتے ہیں۔', 'The password never leaves the phone. The leak check sends only the first 5 characters of its hash.') + '</p></div><div id="pwR"></div>';
  }
  function showPw() {
    var p = $('#pwI').value, box = $('#pwR'); if (!p) { box.innerHTML = ''; return; }
    var bits = strength(p), lv = bits < 36 ? [tt('کمزور', 'Weak'), '#f43f5e', 1] : bits < 60 ? [tt('درمیانہ', 'Fair'), '#f59e0b', 2] : [tt('مضبوط', 'Strong'), '#22c55e', 3];
    box.innerHTML = '<div class="card"><div style="display:flex;gap:6px">' + [1, 2, 3].map(function (i) { return '<span style="flex:1;height:8px;border-radius:5px;background:' + (i <= lv[2] ? lv[1] : 'var(--card2)') + '"></span>'; }).join('') + '</div><div style="font-weight:800;color:' + lv[1] + ';margin-top:8px">' + lv[0] + '</div><p class="note" style="margin-top:6px">' + (p.length < 10 ? tt('کم از کم 12 حروف رکھیں۔ تین چار الفاظ ملا کر جملہ بنا لیں۔', 'Use at least 12 characters. A phrase of 3 to 4 words works well.') : tt('لمبائی اچھی ہے۔', 'Good length.')) + '</p><div id="pwL" class="note" style="margin-top:8px">⏳ ' + tt('لیک چیک ہو رہا ہے…', 'Checking leaks…') + '</div></div>';
    sha1(p).then(function (h) { return fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' } }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) { var m = t.split(/\r?\n/).filter(function (l) { return l.slice(0, 35) === h.slice(5); })[0], n = m ? parseInt(m.split(':')[1], 10) : 0, el = $('#pwL'); if (!el) return; el.innerHTML = n > 0 ? '🚫 <b style="color:#f43f5e">' + tt('یہ پاس ورڈ ' + n.toLocaleString('en') + ' بار لیک ہوا ہے۔ اسے کبھی استعمال نہ کریں۔', 'This password appeared in leaks ' + n.toLocaleString('en') + ' times. Never use it.') + '</b>' : '✅ ' + tt('کسی معلوم لیک میں نہیں ملا۔', 'Not found in known leaks.'); }); }).catch(function () { var el = $('#pwL'); if (el) el.textContent = tt('لیک چیک کے لیے انٹرنیٹ چاہیے۔', 'Leak check needs internet.'); });
  }

  /* ---------- screen ---------- */
  function paint() {
    var tabs = [['phone', '📱 ' + tt('فون', 'Phone')], ['apps', '🧩 ' + tt('ایپس', 'Apps')], ['scam', '🎣 ' + tt('اسکیم', 'Scam')], ['pw', '🔑 ' + tt('پاس ورڈ', 'Password')]];
    $('#body').innerHTML = '<div class="chips" style="flex-wrap:wrap;margin-top:6px">' + tabs.map(function (x) { return '<button class="chip' + (x[0] === tab ? ' on' : '') + '" data-stab="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div id="secB">' + (tab === 'phone' ? phoneHtml() : tab === 'apps' ? appsHtml() : tab === 'scam' ? scamHtml() : pwHtml()) + '</div>';
    [].forEach.call(document.querySelectorAll('[data-stab]'), function (b) { b.onclick = function () { tab = b.dataset.stab; if (tab === 'apps' && !apps) { paint(); loadApps().then(function () { if (S.view === 'security') paint(); }); } else paint(); }; });
    [].forEach.call(document.querySelectorAll('[data-sfix]'), function (b) { b.onclick = function () { var p = SEC(); if (p) p.openSettings({ kind: b.dataset.sfix }); }; });
    [].forEach.call(document.querySelectorAll('[data-saf]'), function (b) { b.onclick = function () { appFilter = b.dataset.saf; paint(); }; });
    [].forEach.call(document.querySelectorAll('[data-sap]'), function (b) { b.onclick = function () { var p = SEC(); if (p) p.openApp({ pkg: b.dataset.sap }); }; });
    [].forEach.call(document.querySelectorAll('[data-sun]'), function (b) { b.onclick = function () { var p = SEC(); if (p) p.uninstall({ pkg: b.dataset.sun }); }; });
    var g = $('#scG'); if (g) { g.onclick = showScam; $('#scP').onclick = function () { try { navigator.clipboard.readText().then(function (t) { $('#scT').value = t; showScam(); }); } catch (e) { /* ignore */ } }; }
    var pg = $('#pwG'); if (pg) { pg.onclick = showPw; $('#pwS').onclick = function () { var i = $('#pwI'); i.type = i.type === 'password' ? 'text' : 'password'; }; }
  }
  V.security = function () {
    CL.setTop(T('سکیورٹی چیک', 'Security check'));
    paint();
    run().then(function () { if (S.view === 'security' && tab === 'phone') paint(); });
  };

  /* ---------- Home card ---------- */
  CL.secCard = function () {
    var l = lget('sec.last', null), v = l ? verdict(l.s) : null;
    var days = l ? Math.floor((Date.now() - l.t) / 86400000) : 0;
    var h = '<button class="card smsec2" id="smsec" style="display:flex;align-items:center;gap:12px;width:100%;text-align:start;margin-top:12px;padding:13px 14px;border-radius:22px"><span class="smi" style="background:' + (v ? v[1] + '2e' : 'rgba(var(--c3),.2)') + ';font-size:24px;width:48px;height:48px">🛡️</span><span style="flex:1;min-width:0"><b style="display:block;font-size:15px">' + tt('موبائل سکیورٹی', 'Mobile security') + '</b><small class="e" style="display:block;white-space:normal;margin-top:2px">' +
      (l ? (tt('پچھلا سکور: ', 'Last score: ') + '<b style="color:' + v[1] + '">' + l.s + '/100</b> · ' + (l.bad ? tt(l.bad + ' مسئلے', l.bad + ' issue' + (l.bad > 1 ? 's' : '')) : tt('سب ٹھیک', 'all good')) + (days > 7 ? ' · ' + tt('دوبارہ چیک کریں', 'check again') : '')) : tt('ایک منٹ میں اپنا فون چیک کریں', 'Check your phone in one minute')) + '</small></span><span style="opacity:.7">›</span></button>';
    return h;
  };
};
