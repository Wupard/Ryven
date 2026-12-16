package xyz.wupard.ryven;

import java.io.*;
import java.util.Arrays;

public class UpdateTransferTest {
    public static void main(String[] args) throws Exception {
        assert !UpdateTransfer.canResume("permission", false);
        assert UpdateTransfer.canResume("permission", true);
        assert !UpdateTransfer.canResume("installing", true);
        assert !UpdateTransfer.canResume("cancelled", true);
        for (String state : new String[]{"downloading", "downloaded", "verifying"}) assert UpdateTransfer.active(state);
        for (String state : new String[]{"ready","failed","cancelled","idle"}) {
            assert !UpdateTransfer.active(state);
            assert !UpdateTransfer.completed(state,7000,7000,"0.7.0","0.7.0");
        }
        assert UpdateTransfer.completed("pending",7000,7000,"0.7.0","0.7.0");
        assert !UpdateTransfer.completed("pending",7000,6006,"0.7.0","0.6.6");
        assert !UpdateTransfer.completed("installing",7000,7000,"0.7.0","0.6.6");
        byte[] file = new byte[100000];
        Arrays.fill(file, (byte) 42);
        for (int expected : new int[]{1, file.length+1}) {
            try {
                UpdateTransfer.copy(new ByteArrayInputStream(file), new ByteArrayOutputStream(),
                        expected, () -> false, n -> {});
                throw new AssertionError("size mismatch accepted");
            } catch (IOException expectedFailure) {}
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            UpdateTransfer.copy(new ByteArrayInputStream(file), out, file.length, () -> out.size()>0, n -> {});
            throw new AssertionError("cancellation ignored");
        } catch (InterruptedIOException expected) {
            assert out.size() > 0 && out.size() < file.length;
        }
        out.reset();
        UpdateTransfer.copy(new ByteArrayInputStream(file), out, file.length, () -> false, n -> {
            assert n == out.size();
        });
        assert Arrays.equals(out.toByteArray(), file);
    }
}
