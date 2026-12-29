package app.mixgrid.pads;

import android.media.midi.MidiDeviceService;
import android.media.midi.MidiReceiver;
import java.io.IOException;

/** Port virtual "MixGrid" yang bisa dipilih aplikasi lain di perangkat yang sama. */
public class MixGridMidiService extends MidiDeviceService {
    static volatile MixGridMidiService instance;
    static volatile MidiParser.Sink status;

    private final MidiParser parser = new MidiParser(new MidiParser.Sink() {
        @Override public void message(byte[] m, long ts) { MidiParser.Sink s = status; if (s != null) s.message(m, ts); }
    });

    @Override public void onCreate() { super.onCreate(); instance = this; }
    @Override public void onDestroy() { instance = null; super.onDestroy(); }
    @Override public MidiReceiver[] onGetInputPortReceivers() {
        return new MidiReceiver[] {new MidiReceiver() {
            @Override public void onSend(byte[] d, int off, int n, long ts) { parser.feed(d, off, n, ts); }
        }};
    }
    static void send(byte[] m) {
        MixGridMidiService s = instance;
        if (s == null) return;
        MidiReceiver[] r = s.getOutputPortReceivers();
        if (r != null && r.length > 0) try { r[0].send(m, 0, m.length); } catch (IOException ignored) { }
    }
}
