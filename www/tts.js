/* Cleanova Life: Text to voice (Urdu first). Reads text aloud with the phone's own speech engine and saves it as
   MP3, M4A or WAV in Music/Cleanova. The text stays on the phone (unless an "online" voice of the engine is chosen). */
window.CLifeInit19 = function (CL) {
  'use strict';
  var S = CL.S, T = CL.T, tt = CL.tt, $ = CL.$, esc = CL.esc, V = CL.views, U = CL.u;
  var lget = U.lget, lset = U.lset;
  CL.regTool('tts', '🗣', 6, ['اردو آواز (ٹیکسٹ سے آواز)', 'Text to voice'], 'files', ['اردو لکھیں، سنیں اور MP3 / M4A / WAV میں محفوظ کریں', 'Type Urdu, listen, save as MP3 / M4A / WAV'], 'آواز ٹیکسٹ text to speech tts voice urdu اردو بولنا پڑھ کر سنائیں mp3 m4a wav audio آڈیو ریکارڈ naat نعت تقریر speech read aloud', true);

  var P = function () { var p = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Speech; return p || window.SpeechMock || null; };
  var FP = function () { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Files; };
  var LANGS = [['ur-PK', 'اردو', 'Urdu'], ['en-US', 'انگریزی', 'English'], ['ar-SA', 'عربی', 'Arabic'], ['hi-IN', 'ہندی', 'Hindi']];
  var FMT = [['mp3', 'MP3'], ['m4a', 'M4A (AAC)'], ['wav', 'WAV']];
  var ST = { info: null, speaking: false, busy: false, last: null, lis: false };
  var cfg = function () { return Object.assign({ lang: 'ur-PK', voice: '', rate: 1, pitch: 1, fmt: 'mp3', engine: '' }, lget('tts.cfg', {}) || {}); };
  function saveCfg(c) { lset('tts.cfg', c); }
  function pad(n) { return ('0' + n).slice(-2); }
  function stamp() { var d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()); }
  function mmss(ms) { var s = Math.round((ms || 0) / 1000); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  /* roughly 13 Urdu characters a second at normal speed */
  function estMs(text, rate) { return text.replace(/\s+/g, ' ').length / 13 / (rate || 1) * 1000; }
  function voiceLabel(v) {
    var n = String(v.name || '').replace(/^[a-z]{2,3}-[a-z]{2,3}-x-/i, '').replace(/-(local|network)$/i, '');
    return n + (v.net ? ' ☁' : '');
  }

  /* ---------- MP3 (lamejs, added to www/lib by the build) ---------- */
  var lameP = null;
  function loadLame() {
    if (window.lamejs) return Promise.resolve(window.lamejs);
    if (lameP) return lameP;
    lameP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'lib/lame.min.js';
      s.onload = function () { if (window.lamejs) res(window.lamejs); else { lameP = null; rej(new Error('mp3 encoder missing')); } };
      s.onerror = function () { lameP = null; rej(new Error('mp3 encoder missing')); };
      document.head.appendChild(s);
    });
    return lameP;
  }
  function parseWav(buf) {
    var dv = new DataView(buf), id = function (o) { return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)); };
    if (buf.byteLength < 44 || id(0) !== 'RIFF' || id(8) !== 'WAVE') throw new Error('not a WAV file');
    var pos = 12, w = {};
    while (pos + 8 <= buf.byteLength) {
      var cid = id(pos), sz = dv.getUint32(pos + 4, true), body = pos + 8;
      if (cid === 'fmt ') { w.fmt = dv.getUint16(body, true); w.ch = dv.getUint16(body + 2, true); w.rate = dv.getUint32(body + 4, true); w.bits = dv.getUint16(body + 14, true); }
      if (cid === 'data') { if (!sz || body + sz > buf.byteLength) sz = buf.byteLength - body; w.start = body; w.len = sz - (sz % 2); break; }
      pos = body + sz + (sz & 1);
    }
    if (!w.rate || w.start == null) throw new Error('unreadable WAV');
    if (w.bits !== 16 || w.fmt !== 1) throw new Error('only 16-bit PCM WAV can become MP3');
    w.pcm = new Int16Array(buf.slice(w.start, w.start + w.len));
    return w;
  }
  /* encodes in slices so the screen keeps moving; returns an audio/mpeg Blob */
  function toMp3(w, onPct) {
    return loadLame().then(function (lame) {
      return new Promise(function (res, rej) {
        try {
          var kbps = w.rate <= 24000 ? 48 : 96, enc = new lame.Mp3Encoder(w.ch === 2 ? 2 : 1, w.rate, kbps), out = [], i = 0, step = 1152 * 40;
          var frames = w.ch === 2 ? w.pcm.length / 2 : w.pcm.length, L = null, R = null;
          if (w.ch === 2) { L = new Int16Array(frames); R = new Int16Array(frames); for (var k = 0; k < frames; k++) { L[k] = w.pcm[2 * k]; R[k] = w.pcm[2 * k + 1]; } }
          (function slice() {
            try {
              var end = Math.min(frames, i + step);
              for (; i < end; i += 1152) {
                var e = Math.min(end, i + 1152), b = w.ch === 2 ? enc.encodeBuffer(L.subarray(i, e), R.subarray(i, e)) : enc.encodeBuffer(w.pcm.subarray(i, e));
                if (b.length) out.push(new Int8Array(b));
              }
              if (onPct) onPct(Math.round(i / frames * 100));
              if (i < frames) { setTimeout(slice, 0); return; }
              var f = enc.flush(); if (f.length) out.push(new Int8Array(f));
              res(new Blob(out, { type: 'audio/mpeg' }));
            } catch (x) { rej(x); }
          })();
        } catch (x) { rej(x); }
      });
    });
  }
  function b64ToBuf(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  function blobToB64(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  /* the audio file the native side made, as bytes */
  function fileBytes(r) {
    if (r.b64) return Promise.resolve(b64ToBuf(r.b64));
    var C = window.Capacitor, src = C && C.convertFileSrc ? C.convertFileSrc(r.path) : r.path;
    return fetch(src).then(function (x) { if (!x.ok) throw new Error('cannot read audio'); return x.arrayBuffer(); });
  }

  /* ---------- engine status ---------- */
  function loadInfo(force) {
    var p = P(); if (!p || !p.status) return Promise.resolve(null);
    if (ST.info && !force) return Promise.resolve(ST.info);
    return p.status({ engine: cfg().engine || '' }).then(function (r) { ST.info = r; return r; }).catch(function (e) { ST.info = { urdu: 'no', voices: [], engines: [], err: String((e && (e.message || e.errorMessage)) || e || 'error') }; return ST.info; });
  }
  function listen(p) {
    if (ST.lis || !p.addListener) return; ST.lis = true;
    try {
      p.addListener('ttsDone', function (e) { ST.speaking = false; paintPlay(); if (e && e.ok === false && e.code !== -100) CL.toast.apply(null, codeText(e.code)); });
      p.addListener('ttsProgress', function (e) { prog(tt('آواز بن رہی ہے… ', 'Making audio… ') + e.done + ' / ' + e.total, e.done / e.total * (cfg().fmt === 'mp3' ? 70 : 100)); });
    } catch (e) { /* ignore */ }
  }
  function prog(txt, pct) {
    var el = $('#tsp'); if (!el) return;
    if (txt == null) { el.hidden = true; return; }
    el.hidden = false; $('#tspt').textContent = txt; $('#tspb').style.width = Math.max(3, Math.min(100, pct || 0)) + '%';
  }
  function paintPlay() { var b = $('#tsl'); if (b) b.innerHTML = ST.speaking ? '⏹ ' + tt('روکیں', 'Stop') : '▶ ' + tt('سنیں', 'Listen'); }

  /* ---------- screen ---------- */
  V.tts = function () {
    CL.setTop(T('اردو آواز', 'Text to voice'));
    var c = cfg(), p = P(), text = lget('tts.text', '') || '';
    var h = '<div class="card" style="margin-top:8px"><textarea id="tst" rows="7" dir="auto" placeholder="' + tt('یہاں اردو لکھیں یا چپکائیں…', 'Type or paste text here…') + '" style="width:100%;border-radius:14px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:10px 12px;font-size:17px;line-height:1.9;resize:vertical;font-family:inherit">' + esc(text) + '</textarea>' +
      '<div class="kv" style="border:0;padding-top:6px"><span class="mut" id="tsc" style="font-size:12.5px"></span><span><button class="chip" id="tspa">📋 ' + tt('چپکائیں', 'Paste') + '</button> <button class="chip" id="tsfi">📄 ' + tt('فائل', 'File') + '</button> <button class="chip" id="tscl">✕ ' + tt('صاف', 'Clear') + '</button><input type="file" id="tsfin" hidden accept=".txt,.text,.md,.srt,.csv,.htm,.html,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></span></div>' +
      '<div class="chips">' + LANGS.map(function (l) { return '<button class="chip' + (l[0] === c.lang ? ' on' : '') + '" data-tsl="' + l[0] + '">' + tt(l[1], l[2]) + '</button>'; }).join('') + '</div>' +
      '<div id="tsv"></div>' +
      '<div class="kv" style="border:0"><span>' + tt('رفتار', 'Speed') + ' <b id="tsrv" style="direction:ltr;display:inline-block">' + (+c.rate).toFixed(1) + '×</b></span><input id="tsr" type="range" min="0.5" max="2" step="0.1" value="' + c.rate + '" style="width:55%"></div>' +
      '<div class="kv" style="border:0"><span>' + tt('آواز کی پچ', 'Pitch') + ' <b id="tspv" style="direction:ltr;display:inline-block">' + (+c.pitch).toFixed(1) + '</b></span><input id="tsq" type="range" min="0.5" max="2" step="0.1" value="' + c.pitch + '" style="width:55%"></div>' +
      '<button class="btn" id="tsl">▶ ' + tt('سنیں', 'Listen') + '</button><div class="mut" style="font-size:12px;margin-top:6px">🔊 ' + tt('آواز نہیں آ رہی؟ فون کا میڈیا والیوم (گانے والا) اونچا کریں۔', 'No sound? Turn up the phone\'s media volume.') + '</div></div>' +
      '<div class="card"><b>' + tt('آڈیو فائل بنائیں', 'Save as audio file') + '</b><div class="chips">' + FMT.map(function (f) { return '<button class="chip' + (f[0] === c.fmt ? ' on' : '') + '" data-tsf="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<div class="mut" style="font-size:12.5px" id="tsfh"></div>' +
      '<input id="tsn" dir="auto" value="' + esc('cleanova-voice-' + stamp()) + '" style="width:100%;min-height:46px;border-radius:14px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:0 12px;font-size:15px;margin-top:8px">' +
      '<div id="tsp" hidden style="margin-top:10px"><div class="mut" id="tspt" style="font-size:13px"></div><div style="height:10px;border-radius:5px;background:var(--bg);overflow:hidden;margin-top:4px"><i id="tspb" style="display:block;height:100%;width:0;background:var(--acc);transition:width .2s"></i></div><button class="chip" id="tsx" style="margin-top:6px">✕ ' + tt('منسوخ', 'Cancel') + '</button></div>' +
      '<button class="btn" id="tsg">💾 ' + tt('بنائیں اور محفوظ کریں', 'Make and save') + '</button><div id="tso"></div></div>' +
      '<div id="tsh"></div>' +
      '<p class="note">' + tt('آواز آپ کے فون کا اپنا انجن بناتا ہے (Google Speech Services بہترین ہے)۔ فائلیں Music/Cleanova میں محفوظ ہوتی ہیں، واٹس ایپ پر بھیج سکتے ہیں۔ ☁ والی آوازوں کے لیے انٹرنیٹ چاہیے اور متن گوگل کو جاتا ہے۔', 'Voices come from your phone\'s own speech engine (Google Speech Services works best). Files are saved in Music/Cleanova and can be sent on WhatsApp. Voices marked ☁ need internet and send the text to the engine\'s server.') + '</p>' + CL.footer();
    $('#body').innerHTML = h;
    var ta = $('#tst');
    function count() { var t = ta.value.trim(); $('#tsc').textContent = t.length + ' ' + tt('حروف', 'chars') + (t ? ' · ≈ ' + mmss(estMs(t, cfg().rate)) : ''); }
    ta.oninput = function () { lset('tts.text', ta.value.slice(0, 20000)); count(); }; count();
    $('#tsfi').onclick = function () { $('#tsfin').value = ''; $('#tsfin').click(); };
    $('#tsfin').onchange = function () {
      var file = this.files && this.files[0]; if (!file) return;
      if (file.size > 5 * 1024 * 1024) { CL.toast('فائل بہت بڑی ہے (5 MB تک)', 'File too large (up to 5 MB)'); return; }
      readTextFile(file).then(function (txt) {
        txt = String(txt || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (!txt) { CL.toast('اس فائل میں متن نہیں ملا', 'No text found in this file'); return; }
        if (txt.length > 20000) { txt = txt.slice(0, 20000); CL.toast('پہلے 20,000 حروف لیے گئے', 'Took the first 20,000 characters'); }
        ta.value = txt; ta.oninput(); var n = $('#tsn'); if (n) n.value = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || n.value;
        CL.toast('فائل کا متن آ گیا ✅', 'Text loaded from the file ✅');
      }).catch(function (e) { CL.toast.apply(null, /pdf/.test(String(e && e.message)) ? ['PDF سے متن نہیں نکلتا۔ PDF سے متن کاپی کر کے یہاں چپکائیں۔', 'Cannot read text from PDF here. Copy the text and paste it.'] : ['فائل نہیں پڑھ سکا: ' + String(e && e.message || e).slice(0, 80), 'Could not read the file: ' + String(e && e.message || e).slice(0, 80)]); });
    };
    $('#tscl').onclick = function () { ta.value = ''; lset('tts.text', ''); count(); ta.focus(); };
    $('#tspa').onclick = function () { try { navigator.clipboard.readText().then(function (t) { if (t) { ta.value = (ta.value ? ta.value + '\n' : '') + t; ta.oninput(); } }, function () { CL.toast('کلپ بورڈ نہیں پڑھ سکا، خود چپکائیں', 'Cannot read clipboard; paste by hand'); }); } catch (e) { CL.toast('کلپ بورڈ نہیں پڑھ سکا', 'Cannot read clipboard'); } };
    [].forEach.call(document.querySelectorAll('[data-tsl]'), function (b) { b.onclick = function () { var k = cfg(); k.lang = b.dataset.tsl; k.voice = ''; saveCfg(k); [].forEach.call(document.querySelectorAll('[data-tsl]'), function (x) { x.classList.toggle('on', x === b); }); paintVoices(); }; });
    [].forEach.call(document.querySelectorAll('[data-tsf]'), function (b) { b.onclick = function () { var k = cfg(); k.fmt = b.dataset.tsf; saveCfg(k); [].forEach.call(document.querySelectorAll('[data-tsf]'), function (x) { x.classList.toggle('on', x === b); }); fmtHint(); }; });
    $('#tsr').oninput = function () { var k = cfg(); k.rate = +this.value; saveCfg(k); $('#tsrv').textContent = k.rate.toFixed(1) + '×'; count(); };
    $('#tsq').oninput = function () { var k = cfg(); k.pitch = +this.value; saveCfg(k); $('#tspv').textContent = k.pitch.toFixed(1); };
    function fmtHint() { var f = cfg().fmt; $('#tsfh').textContent = f === 'mp3' ? tt('ہر جگہ چلتی ہے، چھوٹی فائل', 'Plays everywhere, small file') : f === 'm4a' ? tt('سب سے چھوٹی فائل، اچھی آواز (واٹس ایپ کے لیے بہترین)', 'Smallest file, good quality (best for WhatsApp)') : tt('بغیر کمپریشن، بڑی فائل (ایڈیٹنگ کے لیے)', 'Uncompressed, large file (for editing)'); }
    fmtHint();
    $('#tsl').onclick = speakOrStop;
    $('#tsg').onclick = make;
    $('#tsx').onclick = function () { var q = P(); if (q && q.stop) q.stop().catch(function () {}); ST.cancel = true; };
    paintVoices(); paintHist(); paintPlay();
    if (ST.last) showResult(ST.last);
    if (p) { listen(p); loadInfo(false).then(paintVoices); }
  };

  function paintVoices() {
    var el = $('#tsv'); if (!el) return;
    var c = cfg(), p = P(), info = ST.info, h = '';
    if (!p) {
      h = '<p class="note">' + (window.speechSynthesis ? tt('یہاں صرف سن سکتے ہیں۔ آڈیو فائل انسٹال شدہ ایپ میں بنتی ہے۔', 'Here you can only listen. Audio files are made in the installed app.') : tt('یہ فیچر انسٹال شدہ ایپ میں چلتا ہے۔', 'This works in the installed app.')) + '</p>';
    } else if (!info) {
      h = '<div class="mut" style="font-size:13px;margin-top:6px">' + tt('آوازیں دیکھ رہے ہیں…', 'Checking voices…') + '</div>';
    } else if (info.err) {
      h = '<div class="card" style="margin:8px 0;border-color:#ef4444"><b>⚠️ ' + tt('آواز کا انجن شروع نہیں ہو سکا', 'The speech engine could not start') + '</b><p class="note" style="margin:6px 0">' + tt('فون میں Google Speech Services (Speech Recognition & Synthesis) انسٹال/اپڈیٹ کریں، پھر سیٹنگز میں اسے ڈیفالٹ انجن بنائیں اور اردو آواز ڈاؤن لوڈ کریں۔', 'Install or update Google Speech Services (Speech Recognition & Synthesis), make it the default engine in settings, and download the Urdu voice.') + '</p><div class="mut" style="font-size:11.5px;direction:ltr">' + esc(String(info.err).slice(0, 140)) + '</div><div class="chips"><button class="chip on" id="tsgp">⬇ Google Speech Services</button><button class="chip" id="tsst">⚙ ' + tt('آواز کی سیٹنگز', 'Speech settings') + '</button><button class="chip" id="tsre">↻ ' + tt('دوبارہ دیکھیں', 'Check again') + '</button></div></div>';
    } else {
      var lang = c.lang.split('-')[0], vs = (info.voices || []).filter(function (v) { return String(v.lang || '').split('-')[0] === lang; }).sort(function (a, b) { return (a.net - b.net) || (b.q - a.q); });
      if (lang === 'ur' && info.urdu !== 'yes') {
        h += '<div class="card" style="margin:8px 0;border-color:#f59e0b"><b>⚠️ ' + tt('اس فون میں اردو آواز نہیں ملی', 'No Urdu voice on this phone yet') + '</b><p class="note" style="margin:6px 0">' + tt('Google Speech Services انسٹال کریں، پھر: سیٹنگز ← آواز کا ڈیٹا انسٹال کریں ← اردو (پاکستان)۔ پھر یہاں "دوبارہ دیکھیں" دبائیں۔', 'Install Google Speech Services, then: Settings → Install voice data → Urdu (Pakistan). Then tap "Check again".') + '</p><div class="chips"><button class="chip on" id="tsin">⬇ ' + tt('اردو آواز انسٹال کریں', 'Install Urdu voice') + '</button><button class="chip" id="tsst">⚙ ' + tt('آواز کی سیٹنگز', 'Speech settings') + '</button><button class="chip" id="tsre">↻ ' + tt('دوبارہ دیکھیں', 'Check again') + '</button></div></div>';
      }
      if ((info.engines || []).length > 1) {
        h += '<div class="mut" style="font-size:12.5px;margin-top:6px">' + tt('انجن', 'Engine') + '</div><div class="chips">' + info.engines.map(function (e) { var on = (c.engine || info.engine) === e.name; return '<button class="chip' + (on ? ' on' : '') + '" data-tse="' + esc(e.name) + '">' + esc(e.label || e.name) + '</button>'; }).join('') + '</div>';
      }
      if (vs.length) {
        h += '<div class="mut" style="font-size:12.5px;margin-top:6px">' + tt('آواز', 'Voice') + '</div><select id="tsvs" style="width:100%;min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:0 10px;font-size:15px;direction:ltr"><option value="">' + tt('خودکار', 'Automatic') + '</option>' + vs.map(function (v, i) { return '<option value="' + esc(v.name) + '"' + (v.name === c.voice ? ' selected' : '') + '>' + (i + 1) + '. ' + esc(voiceLabel(v)) + '</option>'; }).join('') + '</select>';
      }
    }
    el.innerHTML = h;
    var q = P();
    var a = $('#tsin'); if (a) a.onclick = function () { q.installVoice().catch(function () { CL.toast('نہیں کھل سکا', 'Could not open'); }); };
    var s = $('#tsst'); if (s) s.onclick = function () { q.settings().catch(function () { CL.toast('نہیں کھل سکا', 'Could not open'); }); };
    var gp = $('#tsgp'); if (gp) gp.onclick = function () { var u = 'https://play.google.com/store/apps/details?id=com.google.android.tts'; if (CL.openUrl) CL.openUrl(u); else window.open(u, '_system'); };
    var r = $('#tsre'); if (r) r.onclick = function () { ST.info = null; paintVoices(); loadInfo(true).then(paintVoices); };
    var vsel = $('#tsvs'); if (vsel) vsel.onchange = function () { var k = cfg(); k.voice = vsel.value; saveCfg(k); };
    [].forEach.call(document.querySelectorAll('[data-tse]'), function (b) { b.onclick = function () { var k = cfg(); k.engine = b.dataset.tse; k.voice = ''; saveCfg(k); ST.info = null; paintVoices(); loadInfo(true).then(paintVoices); }; });
  }

  function opts(extra) { var c = cfg(); return Object.assign({ text: ($('#tst').value || '').trim(), lang: c.lang, voice: c.voice || '', rate: +c.rate || 1, pitch: +c.pitch || 1, engine: c.engine || '' }, extra || {}); }
  function errText(e) {
    var m = String((e && (e.message || e.errorMessage)) || e || '');
    if (/missing-data|not-supported/.test(m)) return ['اس زبان کی آواز فون میں نہیں۔ اوپر سے انسٹال کریں۔', 'This language\'s voice is not installed. Install it above.'];
    var ec = /engine error (-?\d+)/.exec(m); if (ec) return codeText(+ec[1]);
    if (/no speech engine/.test(m)) return ['فون میں آواز کا انجن نہیں۔ Google Speech Services انسٹال کریں۔', 'No speech engine. Install Google Speech Services.'];
    if (/cancelled/.test(m)) return ['منسوخ کر دیا', 'Cancelled'];
    if (/mp3 encoder missing/.test(m)) return ['MP3 دستیاب نہیں، M4A منتخب کریں', 'MP3 is not available; choose M4A'];
    return ['نہیں ہو سکا: ' + m.slice(0, 120), 'Failed: ' + m.slice(0, 120)];
  }

  /* the engine's own error codes (TextToSpeech.ERROR_*) in plain words */
  function codeText(c) {
    if (c === -9) return ['اردو آواز ابھی ڈاؤن لوڈ نہیں ہوئی۔ آواز کی سیٹنگز میں اردو (پاکستان) ڈاؤن لوڈ کریں یا ☁ والی آواز چنیں۔', 'The Urdu voice is not downloaded yet. Download Urdu (Pakistan) in speech settings, or pick a ☁ voice.'];
    if (c === -6 || c === -7) return ['یہ آواز انٹرنیٹ مانگتی ہے۔ انٹرنیٹ چلائیں یا آف لائن آواز چنیں۔', 'This voice needs internet. Go online or pick an offline voice.'];
    if (c === -5) return ['آواز چل نہیں سکی۔ فون کا میڈیا والیوم چیک کریں۔', 'Could not play the sound. Check the phone\'s media volume.'];
    if (c === -4) return ['آواز کا انجن بند ہو گیا۔ دوبارہ کوشش کریں۔', 'The speech engine stopped. Try again.'];
    return ['آواز نہیں بن سکی (کوڈ ' + c + ')۔ دوسری آواز یا انجن چن کر دیکھیں۔', 'No voice (code ' + c + '). Try another voice or engine.'];
  }

  /* text from a picked file: plain text (UTF-8, UTF-16 or old Urdu Windows-1256), HTML, or Word .docx */
  function readTextFile(file) {
    var name = (file.name || '').toLowerCase();
    if (/\.pdf$/.test(name)) return Promise.reject(new Error('pdf'));
    return file.arrayBuffer().then(function (buf) {
      var u = new Uint8Array(buf);
      if (/\.docx$/.test(name) || (u[0] === 0x50 && u[1] === 0x4B)) return docxText(u);
      var txt;
      if (u[0] === 0xFF && u[1] === 0xFE) txt = new TextDecoder('utf-16le').decode(u);
      else if (u[0] === 0xFE && u[1] === 0xFF) txt = new TextDecoder('utf-16be').decode(u);
      else { try { txt = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { txt = new TextDecoder('windows-1256').decode(u); } }
      txt = txt.replace(/^\uFEFF/, '');
      if (/\.html?$/.test(name) || /^\s*<(!doctype|html)/i.test(txt)) { var d = new DOMParser().parseFromString(txt, 'text/html'); [].forEach.call(d.querySelectorAll('script,style'), function (x) { x.remove(); }); [].forEach.call(d.querySelectorAll('br,p,div,li,tr,h1,h2,h3,h4,h5,h6'), function (x) { x.after('\n'); }); txt = d.body ? d.body.textContent : txt; }
      if (/\.srt$/.test(name)) txt = txt.replace(/^\d+\s*$/gm, '').replace(/^\d\d:\d\d:\d\d[,.]\d+\s*-->.*$/gm, '');
      return txt;
    });
  }
  /* Word .docx is a zip: find word/document.xml, unzip it with the browser's own inflater, keep the paragraphs */
  function docxText(u) {
    var dv = new DataView(u.buffer, u.byteOffset, u.byteLength), eocd = -1;
    for (var i = u.length - 22; i >= Math.max(0, u.length - 65600); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return Promise.reject(new Error('not a .docx file'));
    var n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), hit = null;
    for (var k = 0; k < n && p + 46 <= u.length; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var meth = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var nm = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
      if (nm === 'word/document.xml') { hit = { meth: meth, csize: csize, off: off }; break; }
      p += 46 + nl + xl + cl;
    }
    if (!hit) return Promise.reject(new Error('not a Word document'));
    var lh = hit.off, start = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true), data = u.subarray(start, start + hit.csize), xmlP;
    if (hit.meth === 0) xmlP = Promise.resolve(data);
    else if (hit.meth === 8 && window.DecompressionStream) xmlP = new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
    else return Promise.reject(new Error('cannot unzip on this phone; save as .txt'));
    return xmlP.then(function (x) {
      var xml = new TextDecoder().decode(x);
      return xml.replace(/<w:tab\/>/g, ' ').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    });
  }

  function speakOrStop() {
    var p = P(), o = opts();
    if (ST.speaking) { ST.speaking = false; paintPlay(); if (p && p.stop) p.stop().catch(function () {}); else if (window.speechSynthesis) speechSynthesis.cancel(); return; }
    if (!o.text) { CL.toast('پہلے کچھ لکھیں', 'Type something first'); return; }
    if (p) {
      ST.speaking = true; paintPlay();
      p.speak(o).catch(function (e) { ST.speaking = false; paintPlay(); CL.toast.apply(null, errText(e)); if (/missing-data|not-supported/.test(String(e && e.message || e))) { ST.info = null; loadInfo(true).then(paintVoices); } });
      return;
    }
    if (!window.speechSynthesis) { CL.toast('یہ فیچر انسٹال شدہ ایپ میں چلتا ہے', 'This works in the installed app'); return; }
    var u = new SpeechSynthesisUtterance(o.text); u.lang = o.lang; u.rate = o.rate; u.pitch = o.pitch;
    u.onend = u.onerror = function () { ST.speaking = false; paintPlay(); };
    speechSynthesis.cancel(); speechSynthesis.speak(u); ST.speaking = true; paintPlay();
  }

  function make() {
    var p = P(), c = cfg(), o = opts(), name = (($('#tsn') || {}).value || '').trim().replace(/\.(mp3|m4a|wav)$/i, '') || 'cleanova-voice-' + stamp();
    if (!o.text) { CL.toast('پہلے کچھ لکھیں', 'Type something first'); return; }
    if (!p || !p.synth) { CL.toast('آڈیو فائل انسٹال شدہ ایپ میں بنتی ہے', 'Audio files are made in the installed app'); return; }
    if (ST.busy) return;
    ST.busy = true; ST.cancel = false; $('#tsg').disabled = true; prog(tt('شروع…', 'Starting…'), 2);
    var fmt = c.fmt, pre = fmt === 'mp3' ? loadLame() : Promise.resolve();
    pre.then(function () {
      return p.synth(Object.assign(o, { format: fmt === 'mp3' ? 'raw' : fmt, save: fmt !== 'mp3', name: name }));
    }).then(function (r) {
      if (fmt !== 'mp3') return { r: r, name: name + '.' + fmt, mime: r.mime, bytes: r.bytes };
      return fileBytes(r).then(function (buf) {
        if (ST.cancel) throw new Error('cancelled');
        prog(tt('MP3 بن رہی ہے…', 'Making MP3…'), 72);
        return toMp3(parseWav(buf), function (pc) { prog(tt('MP3 بن رہی ہے… ', 'Making MP3… ') + pc + '%', 70 + pc * 0.28); });
      }).then(function (blob) {
        return blobToB64(blob).then(function (b64) { return p.saveB64({ data: b64, name: name + '.mp3', mime: 'audio/mpeg' }); }).then(function (s) {
          return { r: { uri: s.uri, saved: s.path, ms: r.ms }, name: name + '.mp3', mime: 'audio/mpeg', bytes: blob.size, blob: blob };
        });
      });
    }).then(function (x) {
      var item = { n: x.name, f: fmt, ms: x.r.ms || 0, b: x.bytes || 0, uri: x.r.uri || '', path: x.r.saved || '', mime: x.mime, t: Date.now() };
      var hist = (lget('tts.hist', []) || []).filter(function (h) { return h.uri !== item.uri; }); hist.unshift(item); lset('tts.hist', hist.slice(0, 12));
      ST.last = Object.assign({}, item, { blob: x.blob || null, path0: x.r.path || '' });
      prog(null); CL.toast('محفوظ ہو گیا: ' + x.name, 'Saved: ' + x.name);
      if (S.view === 'tts') { showResult(ST.last); paintHist(); var n = $('#tsn'); if (n) n.value = 'cleanova-voice-' + stamp(); }
    }).catch(function (e) { prog(null); CL.toast.apply(null, errText(e)); }).then(function () { ST.busy = false; var g = $('#tsg'); if (g) g.disabled = false; });
  }

  function playSrc(it) {
    if (it.blob) return URL.createObjectURL(it.blob);
    var C = window.Capacitor; if (it.path0 && C && C.convertFileSrc) return C.convertFileSrc(it.path0);
    return '';
  }
  function showResult(it) {
    var el = $('#tso'); if (!el) return; var src = playSrc(it);
    el.innerHTML = '<div style="margin-top:10px;padding:10px;border-radius:14px;background:var(--bg)"><b dir="ltr" style="display:block;font-size:14px;word-break:break-all">✅ ' + esc(it.n) + '</b><div class="mut" style="font-size:12.5px;direction:ltr;text-align:start">' + mmss(it.ms) + ' · ' + kb(it.b) + (it.path ? ' · ' + esc(it.path) : '') + '</div>' + (src ? '<audio controls src="' + esc(src) + '" style="width:100%;margin-top:8px"></audio>' : '') + '<div class="chips">' + (it.uri ? '<button class="chip on" data-tso="' + esc(it.uri) + '" data-tsm="' + esc(it.mime) + '">▶ ' + tt('کھولیں', 'Open') + '</button><button class="chip" data-tss="' + esc(it.uri) + '" data-tsm="' + esc(it.mime) + '">📤 ' + tt('شیئر / واٹس ایپ', 'Share / WhatsApp') + '</button>' : '') + '</div></div>';
    wireFile(el);
  }
  function wireFile(el) {
    var f = FP();
    [].forEach.call(el.querySelectorAll('[data-tso]'), function (b) { b.onclick = function () { if (!f) return; f.open({ uri: b.dataset.tso, mime: b.dataset.tsm }).catch(function () { CL.toast('فائل نہیں کھلی (شاید حذف ہو گئی)', 'Cannot open (maybe deleted)'); }); }; });
    [].forEach.call(el.querySelectorAll('[data-tss]'), function (b) { b.onclick = function () { if (!f) return; f.share({ uri: b.dataset.tss, mime: b.dataset.tsm }).catch(function () { CL.toast('شیئر نہیں ہو سکا', 'Cannot share'); }); }; });
  }
  function paintHist() {
    var el = $('#tsh'); if (!el) return; var hist = lget('tts.hist', []) || [];
    if (!hist.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="sec">' + tt('محفوظ آڈیو', 'SAVED AUDIO') + '</div><div class="card">' + hist.map(function (it) {
      return '<div class="kv" style="align-items:center"><span style="flex:1;min-width:0"><b dir="ltr" style="display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.n) + '</b><small class="mut" style="direction:ltr">' + esc(String(it.f).toUpperCase()) + ' · ' + mmss(it.ms) + ' · ' + kb(it.b) + '</small></span><span style="white-space:nowrap"><button class="chip" data-tso="' + esc(it.uri) + '" data-tsm="' + esc(it.mime) + '">▶</button><button class="chip" data-tss="' + esc(it.uri) + '" data-tsm="' + esc(it.mime) + '">📤</button></span></div>';
    }).join('') + '<button class="btn o" id="tshc">' + tt('فہرست صاف کریں (فائلیں رہیں گی)', 'Clear list (files stay)') + '</button></div>';
    wireFile(el);
    $('#tshc').onclick = function () { lset('tts.hist', []); paintHist(); };
  }
  CL.ttsTest = { readTextFile: readTextFile, docxText: docxText, parseWav: parseWav, toMp3: toMp3, estMs: estMs };
};
