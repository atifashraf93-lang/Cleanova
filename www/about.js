/* Cleanova Life: introduction, date of the last update and what is new. */
window.CLifeInit22 = function (CL) {
  'use strict';
  var tt = CL.tt, T = CL.T, $ = CL.$, V = CL.views, U = CL.u, lget = U.lget, lset = U.lset, B = window.CL_BUILD || 0;
  var UM = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'], EM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function day(t) { var d = new Date(t); var a = d.getDate(), y = d.getFullYear(); return tt('<bdi dir="rtl">' + a + ' ' + UM[d.getMonth()] + ' ' + y + '</bdi>', '<bdi dir="ltr">' + a + ' ' + EM[d.getMonth()] + ' ' + y + '</bdi>'); }
  function clock(t) { var d = new Date(t), H = d.getHours(), m = d.getMinutes(); return (H % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (H < 12 ? ' am' : ' pm'); }
  /* when this version was first opened on this phone */
  var ver = lget('aboutver', null); if (!ver || ver.n !== B) { ver = { n: B, t: Date.now() }; lset('aboutver', ver); }
  var NEWS = [
    ['2026-12-24', [['ایپ کا تعارف اور آخری اپ ڈیٹ کی تاریخ', 'Introduction and the date of the last update'], ['ہوم پر "آج" کا خانہ: دوا، بل اور یاد دہانی ایک جگہ', 'The Today card on Home: medicine, bills and reminders in one place'], ['ایک ہی تلاش سے ٹولز اور آپ کا اپنا ریکارڈ', 'One search for tools and your own records'], ['پیٹرول کی قیمت اور ARY کی خبریں درست', 'Petrol price and ARY news fixed']]]];
  var CAT = [['daily', '📅', 'روزمرہ', 'Daily'], ['money', '💰', 'پیسہ', 'Money'], ['travel', '🚗', 'سفر', 'Travel'], ['health', '❤️', 'صحت', 'Health'], ['files', '🗂', 'فائلیں اور صفائی', 'Files and cleaning'], ['safe', '🛡', 'حفاظت اور خاندان', 'Safety and family'], ['sense', '🧭', 'فون کے سینسر', 'Phone sensors'], ['web', '🌐', 'آن لائن', 'Online']];
  CL.TAB_OF.about = 'settings';
  V.about = function () {
    CL.setTop(T('ایپ کا تعارف', 'Introduction'));
    var R = CL.REG || {}, all = Object.keys(R).filter(function (k) { return k !== 'about'; }), kv = function (a, b) { return '<div class="kv"><span>' + a + '</span><b>' + b + '</b></div>'; };
    var h = '<div class="card center"><b style="font-size:22px;font-family:system-ui">Cleanova Life</b><p class="mut" style="margin:6px 0 0;line-height:1.9">' + tt('گھر کے روز کے کام ایک ہی مفت ایپ میں: یاد دہانی، بل، خرچ، صحت، خبریں، موسم، فیملی اور فون کی صفائی۔', 'Everyday jobs in one free app: reminders, bills, expenses, health, news, weather, family and phone cleaning.') + '</p><p class="mut" style="margin:4px 0 0">' + all.length + ' ' + tt('ٹولز · اشتہار نہیں', 'tools · no ads') + '</p></div>' +
      '<div class="card"><b>' + tt('آخری اپ ڈیٹ', 'Last update') + '</b>' + kv(tt('تاریخ', 'Date'), window.CL_DATE ? day(window.CL_DATE + 'T12:00:00') : tt('معلوم نہیں', 'not known')) + (B ? kv(tt('ورژن', 'Version'), B) : '') + kv(tt('اس فون پر', 'On this phone since'), day(ver.t) + '<br><span dir="ltr">' + clock(ver.t) + '</span>') +
      '<button class="sbtn" id="abck" style="width:100%;margin-top:10px">' + tt('نیا ورژن دیکھیں', 'Look for a new version') + '</button><p class="note" id="abst" role="status"></p></div>' +
      '<div class="card"><b>' + tt('نیا کیا ہے', 'What is new') + '</b>' + NEWS.map(function (n) { return '<div class="mut" style="margin-top:8px">' + day(n[0] + 'T12:00:00') + '</div><ul style="margin:4px 0 0;padding-inline-start:20px;line-height:1.9">' + n[1].map(function (x) { return '<li>' + tt(x[0], x[1]) + '</li>'; }).join('') + '</ul>'; }).join('') + '</div>' +
      '<div class="card"><b>' + tt('کیسے استعمال کریں', 'How to use it') + '</b><ol style="margin:6px 0 0;padding-inline-start:22px;line-height:2">' + [['ہوم پر "آج" میں دیکھیں کہ آج کیا کرنا ہے۔', 'Look at Today on Home to see what is due.'], ['تلاش میں لکھیں، مثلاً "بجلی" یا کسی کا نام۔', 'Type in search, for example "electricity" or a name.'], ['دوا، بل اور یاد دہانی ایک بار لکھیں، وقت پر اطلاع آئے گی۔', 'Enter medicine, bills and reminders once. You are told on time.'], ['مہینے میں ایک بار بیک اپ بنائیں۔', 'Make a backup once a month.']].map(function (x) { return '<li>' + tt(x[0], x[1]) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="sec">' + tt('ایپ میں کیا کیا ہے', 'WHAT IS INSIDE') + '</div>' + CAT.map(function (c) { var L = all.filter(function (k) { return R[k].cat === c[0]; }); return !L.length ? '' : '<details class="card abd"><summary><b>' + c[1] + ' ' + tt(c[2], c[3]) + '</b> <span class="mut">(' + L.length + ')</span></summary>' + L.map(function (k) { var r = R[k]; return '<button class="cat" data-ab="' + k + '"><span class="t"><b>' + r.ic + ' ' + tt(r.n[0], r.n[1]) + '</b>' + (r.d ? '<small class="e" style="display:block">' + tt(r.d[0], r.d[1]) + '</small>' : '') + '</span><span>›</span></button>'; }).join('') + '</details>'; }).join('') + CL.footer();
    $('#body').innerHTML = h;
    [].forEach.call(document.querySelectorAll('[data-ab]'), function (b) { b.onclick = function () { CL.go(b.dataset.ab); }; });
    $('#abck').onclick = function () {
      var s = $('#abst'), b = this; if (!CL.checkUpd) return; b.disabled = true; s.textContent = tt('دیکھ رہے ہیں…', 'Looking…');
      Promise.resolve(CL.checkUpd(true)).catch(function () { return null; }).then(function (x) { b.disabled = false; if (!$('#abst')) return; $('#abst').textContent = !x ? tt('معلوم نہیں ہو سکا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔', 'Could not check. Try again with internet.') : x.n > B ? tt('نیا ورژن ', 'New version ') + x.n + tt(' موجود ہے۔ ہوم کھولیں، خود لگ جائے گا۔', ' is out. Open Home, it installs by itself.') : tt('آپ کے پاس سب سے نیا ورژن ہے۔', 'You have the newest version.'); });
    };
  };
  var s = document.createElement('style'); s.textContent = '.abd summary{min-height:40px;line-height:40px;cursor:pointer}.abd .cat:last-child{border-bottom:0}'; document.head.appendChild(s);
};
