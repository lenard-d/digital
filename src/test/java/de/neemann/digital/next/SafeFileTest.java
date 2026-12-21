/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import junit.framework.TestCase;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;

/**
 * Writing through a temporary file keeps links, permissions and read-only files.
 */
public class SafeFileTest extends TestCase {

    private static void write(Path p, String text) throws IOException {
        SafeFile.write(p.toFile(), out -> {
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.close();
        });
    }

    public void testReplacesAndLeavesNoTemporaryFile() throws Exception {
        Path dir = Files.createTempDirectory("dn-safe");
        Path f = dir.resolve("a.dig");
        write(f, "one");
        write(f, "two");
        assertEquals("two", Files.readString(f));
        assertEquals(1, dir.toFile().list().length);
    }

    public void testSymlinkStaysALink() throws Exception {
        Path dir = Files.createTempDirectory("dn-safe");
        Path real = dir.resolve("real.dig");
        Files.writeString(real, "old");
        Path link = dir.resolve("link.dig");
        try {
            Files.createSymbolicLink(link, real);
        } catch (UnsupportedOperationException | IOException e) {
            return; // Windows without the right to create links
        }
        write(link, "new");
        assertTrue(Files.isSymbolicLink(link));
        assertEquals("new", Files.readString(real));
    }

    public void testKeepsPermissionsAndRefusesReadOnlyFiles() throws Exception {
        Path dir = Files.createTempDirectory("dn-safe");
        Path f = dir.resolve("a.dig");
        Files.writeString(f, "old");
        File file = f.toFile();
        if (Files.getFileStore(f).supportsFileAttributeView("posix")) {
            Files.setPosixFilePermissions(f, PosixFilePermissions.fromString("rw-rw-r--"));
            write(f, "new");
            assertEquals("rw-rw-r--", PosixFilePermissions.toString(Files.getPosixFilePermissions(f)));
        }
        assertTrue(file.setWritable(false));
        try {
            write(f, "newer");
            fail("read-only file was replaced");
        } catch (IOException e) {
            assertFalse(Files.readString(f).equals("newer"));
        } finally {
            assertTrue(file.setWritable(true));
        }
    }
}
