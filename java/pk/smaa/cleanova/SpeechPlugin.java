package pk.smaa.cleanova;

import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Text to voice (Urdu first): reads text aloud with the phone's own speech engine and turns it into an audio file.
 * Long text is spoken in parts and the parts are joined into one recording. WAV comes straight from the engine,
 * M4A (AAC) is encoded with Android's built-in encoder; the web side makes MP3 from the WAV.
 * Files are saved to Music/Cleanova. Nothing is uploaded (unless the user picks an online voice of the engine).
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {
    private interface Ready { void run(TextToSpeech t); }
    private interface Fail { void run(String why); }

    private TextToSpeech tts;
    private String ttsEngine = "";
    private int state = 0; /* main thread only: 0 none, 1 starting, 2 ready */
    private final List<Object[]> pending = new ArrayList<>();
    private final Map<String, CountDownLatch> latches = new ConcurrentHashMap<>();
    private final Map<String, Integer> failed = new ConcurrentHashMap<>();
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean cancel = false;
    private volatile boolean busy = false;

    private final UtteranceProgressListener prog = new UtteranceProgressListener() {
        @Override public void onStart(String id) { /* unused */ }
        @Override public void onDone(String id) { done(id, 0); }
        @SuppressWarnings("deprecation")
        @Override public void onError(String id) { done(id, TextToSpeech.ERROR); }
        @Override public void onError(String id, int code) { done(id, code == 0 ? TextToSpeech.ERROR : code); }
        @Override public void onStop(String id, boolean interrupted) { done(id, STOPPED); }
    };

    private static final int STOPPED = -100;

    /** code 0 = finished; else the engine's error code (TextToSpeech.ERROR_*) or STOPPED. */
    private void done(String id, int code) {
        if (id == null) return;
        if (code != 0 && !id.startsWith("say")) failed.put(id, code);
        CountDownLatch l = latches.remove(id);
        if (l != null) l.countDown();
        if (!id.startsWith("say")) return;
        /* reading aloud: report the end, or the first error so the screen can say why it was silent */
        if (code != 0 && code != STOPPED) { JSObject o = new JSObject(); o.put("ok", false); o.put("code", code); notifyListeners("ttsDone", o); }
        else if (id.endsWith("_end")) { JSObject o = new JSObject(); o.put("ok", code == 0); o.put("code", code); notifyListeners("ttsDone", o); }
    }

    /** Starts (or reuses) the speech engine, then runs ok on the main thread. */
    private void withTts(final String engine, final Ready ok, final Fail bad) {
        main.post(new Runnable() { public void run() {
            final String want = engine == null ? "" : engine;
            if (tts != null && want.equals(ttsEngine)) {
                if (state == 2) { ok.run(tts); return; }
                if (state == 1) { pending.add(new Object[] { ok, bad }); return; }
            }
            if (tts != null) { try { tts.shutdown(); } catch (Throwable t) { /* ignore */ } tts = null; }
            for (Object[] p : pending) ((Fail) p[1]).run("engine changed");
            pending.clear();
            pending.add(new Object[] { ok, bad });
            state = 1; ttsEngine = want;
            TextToSpeech.OnInitListener l = new TextToSpeech.OnInitListener() {
                @Override public void onInit(final int st) {
                    main.post(new Runnable() { public void run() {
                        List<Object[]> run = new ArrayList<>(pending); pending.clear();
                        if (st == TextToSpeech.SUCCESS && tts != null) {
                            state = 2;
                            tts.setOnUtteranceProgressListener(prog);
                            for (Object[] p : run) ((Ready) p[0]).run(tts);
                        } else {
                            state = 0; tts = null;
                            for (Object[] p : run) ((Fail) p[1]).run("no speech engine (init " + st + ")");
                        }
                    }});
                }
            };
            try {
                tts = want.length() > 0 ? new TextToSpeech(getContext(), l, want) : new TextToSpeech(getContext(), l);
            } catch (Throwable t) {
                state = 0; tts = null;
                List<Object[]> run = new ArrayList<>(pending); pending.clear();
                for (Object[] p : run) ((Fail) p[1]).run("no speech engine: " + t);
            }
        }});
    }

    private static float clamp(double v, float lo, float hi) { return (float) Math.max(lo, Math.min(hi, v)); }

    /** Language, voice, speed and pitch from the call; returns null when fine, else missing-data / not-supported. */
    private String apply(TextToSpeech t, PluginCall call) {
        t.setSpeechRate(clamp(call.getData().optDouble("rate", 1.0), 0.3f, 3f));
        t.setPitch(clamp(call.getData().optDouble("pitch", 1.0), 0.3f, 2f));
        String voice = call.getString("voice", "");
        if (voice != null && voice.length() > 0) {
            try {
                Set<Voice> vs = t.getVoices();
                if (vs != null) for (Voice v : vs) if (v.getName().equals(voice) && t.setVoice(v) == TextToSpeech.SUCCESS) return null;
            } catch (Throwable x) { /* fall back to the language */ }
        }
        int r = t.setLanguage(Locale.forLanguageTag(call.getString("lang", "ur-PK")));
        if (r == TextToSpeech.LANG_MISSING_DATA) return "missing-data";
        if (r == TextToSpeech.LANG_NOT_SUPPORTED) return "not-supported";
        return null;
    }

    /** Splits text at sentence ends (Urdu ۔ ؟ and others), keeping each part under max characters. */
    static List<String> chunks(String text, int max) {
        List<String> out = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        for (String p : text.split("(?<=[۔؟!?.\n،,;])")) {
            while (p.length() > max) {
                int cut = p.lastIndexOf(' ', max);
                if (cut < max / 2) cut = max;
                if (cur.toString().trim().length() > 0) out.add(cur.toString());
                cur.setLength(0);
                out.add(p.substring(0, cut));
                p = p.substring(cut);
            }
            if (cur.length() + p.length() > max) { if (cur.toString().trim().length() > 0) out.add(cur.toString()); cur.setLength(0); }
            cur.append(p);
        }
        if (cur.toString().trim().length() > 0) out.add(cur.toString());
        return out;
    }

    private static int maxLen() { try { return Math.max(200, Math.min(2000, TextToSpeech.getMaxSpeechInputLength() - 20)); } catch (Throwable t) { return 2000; } }

    /* ---------- what this phone can do ---------- */
    @PluginMethod
    public void status(final PluginCall call) {
        withTts(call.getString("engine", ""), new Ready() { public void run(TextToSpeech t) {
            JSObject r = new JSObject();
            JSArray en = new JSArray();
            try { for (TextToSpeech.EngineInfo e : t.getEngines()) { JSObject o = new JSObject(); o.put("name", e.name); o.put("label", e.label); en.put(o); } } catch (Throwable x) { /* ignore */ }
            r.put("engines", en);
            String def = t.getDefaultEngine();
            r.put("engine", ttsEngine.length() > 0 ? ttsEngine : def);
            int ur = t.isLanguageAvailable(new Locale("ur", "PK"));
            r.put("urdu", ur >= TextToSpeech.LANG_AVAILABLE ? "yes" : ur == TextToSpeech.LANG_MISSING_DATA ? "missing-data" : "no");
            JSArray vs = new JSArray();
            try {
                Set<Voice> all = t.getVoices();
                if (all != null) for (Voice v : all) {
                    String l = v.getLocale().getLanguage();
                    if (!"ur".equals(l) && !"en".equals(l) && !"ar".equals(l) && !"hi".equals(l) && !"pa".equals(l)) continue;
                    if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    JSObject o = new JSObject();
                    o.put("name", v.getName()); o.put("lang", v.getLocale().toLanguageTag()); o.put("net", v.isNetworkConnectionRequired()); o.put("q", v.getQuality());
                    vs.put(o);
                }
            } catch (Throwable x) { /* some engines do not list voices */ }
            r.put("voices", vs);
            r.put("max", maxLen());
            call.resolve(r);
        }}, new Fail() { public void run(String w) { call.reject(w); } });
    }

    /* ---------- read aloud ---------- */
    @PluginMethod
    public void speak(final PluginCall call) {
        final String text = call.getString("text", "").trim();
        if (text.length() == 0) { call.reject("empty"); return; }
        withTts(call.getString("engine", ""), new Ready() { public void run(TextToSpeech t) {
            String err = apply(t, call);
            if (err != null) { call.reject(err); return; }
            t.stop();
            List<String> cs = chunks(text, maxLen());
            Bundle b = new Bundle();
            b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f);
            for (int i = 0; i < cs.size(); i++) {
                String id = "say" + i + (i == cs.size() - 1 ? "_end" : "");
                if (t.speak(cs.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, b, id) != TextToSpeech.SUCCESS) { call.reject("engine refused the text"); return; }
            }
            call.resolve();
        }}, new Fail() { public void run(String w) { call.reject(w); } });
    }

    @PluginMethod
    public void stop(final PluginCall call) {
        cancel = true;
        main.post(new Runnable() { public void run() { try { if (tts != null) tts.stop(); } catch (Throwable t) { /* ignore */ } call.resolve(); } });
    }

    /* ---------- make an audio file ---------- */
    @PluginMethod
    public void synth(final PluginCall call) {
        final String text = call.getString("text", "").trim();
        final String fmt = call.getString("format", "wav");
        final boolean save = call.getBoolean("save", true);
        final String name = safeName(call.getString("name", "cleanova-voice"));
        if (text.length() == 0) { call.reject("empty"); return; }
        if (busy) { call.reject("busy"); return; }
        withTts(call.getString("engine", ""), new Ready() { public void run(final TextToSpeech t) {
            final String err = apply(t, call);
            if (err != null) { call.reject(err); return; }
            busy = true; cancel = false;
            work.execute(new Runnable() { public void run() {
                try {
                    File dir = new File(getContext().getCacheDir(), "tts");
                    wipe(dir); dir.mkdirs();
                    List<String> cs = chunks(text, maxLen());
                    List<File> parts = new ArrayList<>();
                    for (int i = 0; i < cs.size(); i++) {
                        if (cancel) throw new Exception("cancelled");
                        File f = new File(dir, "part" + i + ".wav");
                        String id = "syn" + System.nanoTime() + "_" + i;
                        CountDownLatch l = new CountDownLatch(1);
                        latches.put(id, l);
                        if (t.synthesizeToFile(cs.get(i), new Bundle(), f, id) != TextToSpeech.SUCCESS) throw new Exception("engine refused the text");
                        if (!l.await(180, TimeUnit.SECONDS)) throw new Exception("timeout");
                        Integer bad = failed.remove(id);
                        if (bad != null) throw new Exception(cancel || bad == STOPPED ? "cancelled" : "engine error " + bad);
                        if (!f.exists() || f.length() < 64) throw new Exception("empty audio");
                        parts.add(f);
                        JSObject o = new JSObject(); o.put("done", i + 1); o.put("total", cs.size());
                        notifyListeners("ttsProgress", o);
                    }
                    Pcm pcm = merge(parts, new File(dir, "all.pcm"));
                    for (File f : parts) f.delete();
                    File out; String mime, ext;
                    if ("m4a".equals(fmt)) { out = new File(dir, "out.m4a"); aac(pcm, out); mime = "audio/mp4"; ext = ".m4a"; }
                    else { out = new File(dir, "out.wav"); wav(pcm, out); mime = "audio/wav"; ext = ".wav"; }
                    pcm.data.delete();
                    JSObject r = new JSObject();
                    r.put("path", out.getAbsolutePath()); r.put("mime", mime); r.put("bytes", out.length());
                    r.put("ms", pcm.ms()); r.put("rate", pcm.rate); r.put("ch", pcm.ch);
                    if (save && !"raw".equals(fmt)) { JSObject s = saveMusic(out, name + ext, mime); r.put("uri", s.getString("uri")); r.put("saved", s.getString("path")); }
                    call.resolve(r);
                } catch (Throwable x) {
                    call.reject("tts: " + (x.getMessage() == null ? x.toString() : x.getMessage()));
                } finally { busy = false; }
            }});
        }}, new Fail() { public void run(String w) { call.reject(w); } });
    }

    /** Saves bytes made on the web side (MP3) to Music/Cleanova. */
    @PluginMethod
    public void saveB64(final PluginCall call) {
        work.execute(new Runnable() { public void run() {
            try {
                String name = safeName(call.getString("name", "cleanova-voice.mp3"));
                File tmp = new File(getContext().getCacheDir(), "tts-save.bin");
                OutputStream os = new FileOutputStream(tmp);
                try { os.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT)); } finally { os.close(); }
                JSObject s = saveMusic(tmp, name, call.getString("mime", "audio/mpeg"));
                tmp.delete();
                call.resolve(s);
            } catch (Throwable x) { call.reject("save failed: " + x); }
        }});
    }

    @PluginMethod
    public void installVoice(PluginCall call) {
        try {
            Intent i = new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA);
            if (ttsEngine.length() > 0) i.setPackage(ttsEngine);
            else if (tts != null && tts.getDefaultEngine() != null) i.setPackage(tts.getDefaultEngine());
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Throwable t) { settings(call); }
    }

    @PluginMethod
    public void settings(PluginCall call) {
        try {
            Intent i = new Intent("com.android.settings.TTS_SETTINGS");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Throwable t) { call.reject("cannot open settings: " + t); }
    }

    @Override
    protected void handleOnDestroy() {
        cancel = true;
        try { if (tts != null) tts.shutdown(); } catch (Throwable t) { /* ignore */ }
        tts = null; state = 0;
        work.shutdownNow();
    }

    /* ---------- audio helpers ---------- */
    static class Pcm {
        int rate, ch, bits; long len; File data;
        long ms() { int bps = rate * ch * (bits / 8); return bps > 0 ? len * 1000L / bps : 0; }
    }

    private static int le16(byte[] b, int o) { return (b[o] & 0xff) | ((b[o + 1] & 0xff) << 8); }
    private static int le32(byte[] b, int o) { return (b[o] & 0xff) | ((b[o + 1] & 0xff) << 8) | ((b[o + 2] & 0xff) << 16) | ((b[o + 3] & 0xff) << 24); }

    private static byte[] readAll(File f) throws Exception {
        byte[] b = new byte[(int) f.length()];
        RandomAccessFile r = new RandomAccessFile(f, "r");
        try { r.readFully(b); } finally { r.close(); }
        return b;
    }

    /** Joins the WAV parts (same format) into one PCM stream with a short pause between parts. */
    private static Pcm merge(List<File> parts, File out) throws Exception {
        Pcm p = new Pcm(); p.data = out;
        OutputStream os = new BufferedOutputStream(new FileOutputStream(out));
        try {
            for (int k = 0; k < parts.size(); k++) {
                byte[] b = readAll(parts.get(k));
                if (b.length < 12 || b[0] != 'R' || b[1] != 'I' || b[2] != 'F' || b[3] != 'F') throw new Exception("engine did not write WAV");
                int pos = 12, rate = 0, ch = 0, bits = 0, start = -1, size = 0;
                while (pos + 8 <= b.length) {
                    String id = new String(b, pos, 4, "US-ASCII");
                    int sz = le32(b, pos + 4), body = pos + 8;
                    if ("fmt ".equals(id) && body + 16 <= b.length) { ch = le16(b, body + 2); rate = le32(b, body + 4); bits = le16(b, body + 14); }
                    if ("data".equals(id)) { start = body; size = (sz <= 0 || body + (long) sz > b.length) ? b.length - body : sz; break; }
                    if (sz < 0) break;
                    pos = body + sz + (sz & 1);
                }
                if (start < 0 || rate <= 0 || ch <= 0 || bits <= 0) throw new Exception("unreadable audio part");
                if (p.rate == 0) { p.rate = rate; p.ch = ch; p.bits = bits; }
                else if (p.rate != rate || p.ch != ch || p.bits != bits) throw new Exception("voice changed format between parts");
                int block = ch * (bits / 8);
                size -= size % block;
                if (k > 0) { int gap = (rate / 5) * block; os.write(new byte[gap]); p.len += gap; }
                os.write(b, start, size); p.len += size;
            }
        } finally { os.close(); }
        if (p.rate == 0) throw new Exception("no audio");
        return p;
    }

    private static void put32(byte[] h, int o, long v) { h[o] = (byte) v; h[o + 1] = (byte) (v >> 8); h[o + 2] = (byte) (v >> 16); h[o + 3] = (byte) (v >> 24); }

    private static void wav(Pcm p, File out) throws Exception {
        byte[] h = new byte[44];
        h[0] = 'R'; h[1] = 'I'; h[2] = 'F'; h[3] = 'F'; put32(h, 4, 36 + p.len);
        h[8] = 'W'; h[9] = 'A'; h[10] = 'V'; h[11] = 'E'; h[12] = 'f'; h[13] = 'm'; h[14] = 't'; h[15] = ' ';
        put32(h, 16, 16); h[20] = 1; h[22] = (byte) p.ch; put32(h, 24, p.rate);
        put32(h, 28, (long) p.rate * p.ch * (p.bits / 8)); h[32] = (byte) (p.ch * (p.bits / 8)); h[34] = (byte) p.bits;
        h[36] = 'd'; h[37] = 'a'; h[38] = 't'; h[39] = 'a'; put32(h, 40, p.len);
        OutputStream os = new BufferedOutputStream(new FileOutputStream(out));
        InputStream in = new BufferedInputStream(new FileInputStream(p.data));
        try { os.write(h); byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) os.write(b, 0, n); }
        finally { in.close(); os.close(); }
    }

    private static int readFully(InputStream in, byte[] b, int want) throws Exception {
        int got = 0;
        while (got < want) { int n = in.read(b, got, want - got); if (n < 0) break; got += n; }
        return got;
    }

    /** PCM 16-bit to AAC-LC in an .m4a container, with Android's own encoder. */
    private static void aac(Pcm p, File out) throws Exception {
        if (p.bits != 16) throw new Exception("M4A needs 16-bit audio; choose WAV");
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, p.rate, p.ch);
        f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 64000 * p.ch);
        f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        MediaCodec c = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        MediaMuxer m = null;
        boolean muxing = false;
        InputStream in = new BufferedInputStream(new FileInputStream(p.data));
        try {
            c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            c.start();
            m = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int track = -1, frame = p.ch * 2;
            boolean inEos = false, outEos = false;
            long fed = 0;
            byte[] buf = new byte[16384];
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            while (!outEos) {
                if (!inEos) {
                    int ii = c.dequeueInputBuffer(10000);
                    if (ii >= 0) {
                        ByteBuffer ib = c.getInputBuffer(ii);
                        ib.clear();
                        int want = Math.min(ib.remaining(), buf.length);
                        want -= want % frame;
                        int n = readFully(in, buf, want);
                        n -= n % frame;
                        long pts = (fed / frame) * 1000000L / p.rate;
                        if (n <= 0) { c.queueInputBuffer(ii, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inEos = true; }
                        else { ib.put(buf, 0, n); c.queueInputBuffer(ii, 0, n, pts, 0); fed += n; }
                    }
                }
                int oi = c.dequeueOutputBuffer(info, 10000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    track = m.addTrack(c.getOutputFormat()); m.start(); muxing = true;
                } else if (oi >= 0) {
                    ByteBuffer ob = c.getOutputBuffer(oi);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
                    if (info.size > 0 && muxing && ob != null) { ob.position(info.offset); ob.limit(info.offset + info.size); m.writeSampleData(track, ob, info); }
                    c.releaseOutputBuffer(oi, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outEos = true;
                }
            }
        } finally {
            try { in.close(); } catch (Throwable t) { /* ignore */ }
            try { c.stop(); } catch (Throwable t) { /* ignore */ }
            c.release();
            if (m != null) { try { if (muxing) m.stop(); } catch (Throwable t) { /* ignore */ } m.release(); }
        }
    }

    private static String safeName(String n) {
        n = n == null ? "" : n.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_").trim();
        return n.length() == 0 ? "cleanova-voice" : (n.length() > 80 ? n.substring(0, 80) : n);
    }

    private static void wipe(File f) {
        if (f == null || !f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File x : k) wipe(x);
        f.delete();
    }

    /** Copies a finished file into Music/Cleanova, where music players and WhatsApp find it. */
    private JSObject saveMusic(File src, String name, String mime) throws Exception {
        Context c = getContext();
        JSObject r = new JSObject();
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/Cleanova");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = c.getContentResolver().insert(MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
            if (u == null) throw new Exception("cannot create file");
            OutputStream os = c.getContentResolver().openOutputStream(u);
            InputStream in = new FileInputStream(src);
            try { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) os.write(b, 0, n); } finally { in.close(); os.close(); }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            c.getContentResolver().update(u, done, null, null);
            r.put("uri", u.toString());
            r.put("path", "Music/Cleanova/" + name);
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC), "Cleanova");
            dir.mkdirs();
            File f = new File(dir, name);
            InputStream in = new FileInputStream(src);
            OutputStream os = new FileOutputStream(f);
            try { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) os.write(b, 0, n); } finally { in.close(); os.close(); }
            /* a content:// address so Open and Share work on Android 7-9 too */
            Uri u;
            try { u = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", f); } catch (Throwable t) { u = Uri.fromFile(f); }
            r.put("uri", u.toString());
            r.put("path", f.getAbsolutePath());
        }
        return r;
    }
}
