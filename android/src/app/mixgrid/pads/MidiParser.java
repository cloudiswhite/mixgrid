package app.mixgrid.pads;

/** Memecah aliran byte MIDI menjadi pesan utuh, termasuk running status. SysEx dan realtime dilewati. */
final class MidiParser {
    interface Sink { void message(byte[] m, long timestamp); }
    private final Sink sink;
    private int status, first = -1;

    MidiParser(Sink sink) { this.sink = sink; }

    synchronized void feed(byte[] d, int off, int len, long ts) {
        for (int i = off; i < off + len; i++) {
            int b = d[i] & 0xff;
            if (b >= 0xf8) continue;
            if (b >= 0xf0) { status = 0; first = -1; continue; }
            if (b >= 0x80) { status = b; first = -1; continue; }
            if (status == 0) continue;
            int hi = status & 0xf0;
            if (hi == 0xc0 || hi == 0xd0) sink.message(new byte[] {(byte) status, (byte) b}, ts);
            else if (first < 0) first = b;
            else { sink.message(new byte[] {(byte) status, (byte) first, (byte) b}, ts); first = -1; }
        }
    }
}
