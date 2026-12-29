package app.mixgrid.pads;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiInputPort;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int PICK = 1, SAVE = 2;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Map<Integer, MidiDevice> devices = new ConcurrentHashMap<>();
    private final Map<String, MidiInputPort> targets = new ConcurrentHashMap<>();
    private final Map<String, MidiOutputPort> sources = new ConcurrentHashMap<>();
    private WebView web;
    private MidiManager midi;
    private MidiManager.DeviceCallback callback;
    private ValueCallback<Uri[]> chooser;
    private byte[] pending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff000000);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "MixGridAndroid");
        web.setWebViewClient(new WebViewClient() {
            // Hanya halaman bawaan yang dimuat di sini; tautan luar dibuka di browser.
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("https://")) try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (RuntimeException ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, PICK); } catch (RuntimeException e) { chooser = null; cb.onReceiveValue(null); }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        Uri uri = res == RESULT_OK && data != null ? data.getData() : null;
        if (req == PICK && chooser != null) { chooser.onReceiveValue(uri == null ? null : new Uri[] {uri}); chooser = null; }
        if (req == SAVE && pending != null) {
            if (uri != null) try {
                OutputStream o = getContentResolver().openOutputStream(uri);
                try { o.write(pending); } finally { o.close(); }
                Toast.makeText(this, "Tersimpan", Toast.LENGTH_SHORT).show();
            } catch (IOException | RuntimeException e) { Toast.makeText(this, "Gagal menyimpan", Toast.LENGTH_SHORT).show(); }
            pending = null;
        }
    }

    private static boolean own(MidiDeviceInfo i) { return "MixGrid".equals(i.getProperties().getString(MidiDeviceInfo.PROPERTY_MANUFACTURER)); }

    private void startMidi() {
        if (callback != null) { publish(); return; }
        if (getPackageManager().hasSystemFeature(PackageManager.FEATURE_MIDI)) midi = (MidiManager) getSystemService(Context.MIDI_SERVICE);
        callback = new MidiManager.DeviceCallback() {
            @Override public void onDeviceAdded(MidiDeviceInfo i) { open(i); }
            @Override public void onDeviceRemoved(MidiDeviceInfo i) { drop(i.getId()); publish(); }
        };
        MixGridMidiService.status = new MidiParser.Sink() {
            @Override public void message(byte[] m, long ts) { receive("v:in", m, ts); }
        };
        if (midi != null) {
            midi.registerDeviceCallback(callback, ui);
            for (MidiDeviceInfo i : midi.getDevices()) open(i);
        }
        publish();
    }

    private void open(final MidiDeviceInfo info) {
        if (own(info) || devices.containsKey(info.getId())) return;
        midi.openDevice(info, new MidiManager.OnDeviceOpenedListener() {
            @Override public void onDeviceOpened(MidiDevice d) {
                if (d == null) return;
                if (callback == null || devices.containsKey(info.getId())) { try { d.close(); } catch (IOException ignored) { } return; }
                devices.put(info.getId(), d);
                for (int p = 0; p < info.getInputPortCount(); p++) {
                    MidiInputPort in = d.openInputPort(p);
                    if (in != null) targets.put("o:" + info.getId() + ":" + p, in);
                }
                for (int p = 0; p < info.getOutputPortCount(); p++) {
                    MidiOutputPort out = d.openOutputPort(p);
                    if (out == null) continue;
                    final String id = "i:" + info.getId() + ":" + p;
                    final MidiParser parser = new MidiParser(new MidiParser.Sink() {
                        @Override public void message(byte[] m, long ts) { receive(id, m, ts); }
                    });
                    out.connect(new MidiReceiver() {
                        @Override public void onSend(byte[] b, int off, int n, long ts) { parser.feed(b, off, n, ts); }
                    });
                    sources.put(id, out);
                }
                publish();
            }
        }, ui);
    }

    private void drop(int dev) {
        String mark = ":" + dev + ":";
        for (String k : new ArrayList<>(targets.keySet())) if (k.contains(mark)) try { targets.remove(k).close(); } catch (IOException ignored) { }
        for (String k : new ArrayList<>(sources.keySet())) if (k.contains(mark)) try { sources.remove(k).close(); } catch (IOException ignored) { }
        MidiDevice d = devices.remove(dev);
        if (d != null) try { d.close(); } catch (IOException ignored) { }
    }

    private void receive(final String id, final byte[] m, final long ts) {
        ui.post(new Runnable() {
            @Override public void run() {
                if (web == null) return;
                StringBuilder s = new StringBuilder("__mixgridMidi('").append(id).append("',[");
                for (int i = 0; i < m.length; i++) s.append(i > 0 ? "," : "").append(m[i] & 0xff);
                double age = ts > 0 ? Math.max(0, (System.nanoTime() - ts) / 1e6) : 0;
                web.evaluateJavascript(s.append("],").append(age).append(")").toString(), null);
            }
        });
    }

    private void publish() {
        JSONArray a = new JSONArray();
        try {
            a.put(port("v:in", "MixGrid (port virtual)", "in").put("role", "feedback"));
            a.put(port("v:out", "MixGrid (port virtual)", "out").put("role", "app"));
            for (MidiDevice d : devices.values()) {
                MidiDeviceInfo i = d.getInfo();
                String name = i.getProperties().getString(MidiDeviceInfo.PROPERTY_NAME, "MIDI");
                for (int p = 0; p < i.getOutputPortCount(); p++) if (sources.containsKey("i:" + i.getId() + ":" + p)) a.put(port("i:" + i.getId() + ":" + p, label(name, p, i.getOutputPortCount()), "in"));
                for (int p = 0; p < i.getInputPortCount(); p++) if (targets.containsKey("o:" + i.getId() + ":" + p)) a.put(port("o:" + i.getId() + ":" + p, label(name, p, i.getInputPortCount()), "out"));
            }
        } catch (JSONException ignored) { }
        if (web != null) web.evaluateJavascript("__mixgridPorts(" + JSONObject.quote(a.toString()) + ")", null);
    }
    private static JSONObject port(String id, String name, String dir) throws JSONException { return new JSONObject().put("id", id).put("name", name).put("dir", dir); }
    private static String label(String n, int p, int count) { return count > 1 ? n + " " + (p + 1) : n; }

    private final class Bridge {
        @JavascriptInterface public void ready() { ui.post(new Runnable() { @Override public void run() { startMidi(); } }); }
        // Dipanggil langsung dari JavaScript tanpa lewat antrean UI, supaya jedanya sekecil mungkin.
        @JavascriptInterface public void send(String id, String hex) {
            byte[] m = new byte[hex.length() / 2];
            for (int i = 0; i < m.length; i++) m[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
            if ("v:out".equals(id)) { MixGridMidiService.send(m); return; }
            MidiInputPort p = targets.get(id);
            if (p != null) try { p.send(m, 0, m.length); } catch (IOException ignored) { }
        }
        @JavascriptInterface public void save(String name, String text) { store(name, text.getBytes(java.nio.charset.StandardCharsets.UTF_8)); }
        @JavascriptInterface public void saveBase64(String name, String text) { store(name, android.util.Base64.decode(text, android.util.Base64.DEFAULT)); }
        private void store(final String name, final byte[] data) {
            ui.post(new Runnable() { @Override public void run() {
                pending = data;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); } catch (RuntimeException e) { pending = null; }
            } });
        }
    }

    @Override protected void onDestroy() {
        if (midi != null && callback != null) midi.unregisterDeviceCallback(callback);
        callback = null; MixGridMidiService.status = null;
        List<Integer> ids = new ArrayList<>(devices.keySet());
        for (int id : ids) drop(id);
        WebView w = web; web = null;
        if (w != null) w.destroy();
        super.onDestroy();
    }
}
