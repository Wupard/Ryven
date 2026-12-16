package xyz.wupard.ryven;

import java.io.*;
import java.util.Arrays;

public class UpdateTransferTest {
    public static void main(String[] args) throws Exception {
        assert !UpdateTransfer.canResume("permission", false);
        assert UpdateTransfer.canResume("permission", true);
        assert !UpdateTransfer.canResume("installing", true);
        assert !UpdateTransfer.canResume("cancelled", true);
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
