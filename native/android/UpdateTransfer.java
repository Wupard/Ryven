package xyz.wupard.ryven;

import java.io.*;
import java.util.function.BooleanSupplier;
import java.util.function.IntConsumer;

final class UpdateTransfer {
    static boolean active(String state) {
        return "downloading".equals(state) || "downloaded".equals(state) || "verifying".equals(state);
    }

    static boolean completed(String state, int target, int installed, String expected, String actual) {
        return ("installing".equals(state) || "pending".equals(state) || "completed".equals(state))
            && target > 0 && installed == target && expected.equals(actual);
    }

    static boolean canResume(String state, boolean allowed) {
        return "permission".equals(state) && allowed;
    }

    static void copy(InputStream source, OutputStream target, int size,
                     BooleanSupplier cancelled, IntConsumer progress) throws IOException {
        byte[] chunk = new byte[65536];
        int total = 0;
        while (!cancelled.getAsBoolean()) {
            int n = source.read(chunk);
            if (n < 0) {
                if (total != size) throw new EOFException();
                return;
            }
            if (n > size - total) throw new IOException("Unexpected APK size");
            target.write(chunk, 0, n);
            total += n;
            progress.accept(total);
        }
        throw new InterruptedIOException();
    }
}
