/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.AccessDeniedException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFileAttributeView;
import java.util.UUID;

/**
 * Writes a file so that a crash or a full disk never leaves a half-written file:
 * the content goes to a temporary file in the same folder, is flushed to the disk and
 * then replaces the target in one step. Auto save writes often, so this matters more
 * than for a manual save. The bytes are the same as with a direct write.
 */
public final class SafeFile {
    /** On Windows a virus scanner, the search indexer or a sync client may hold the file for a moment. */
    private static final int MOVE_ATTEMPTS = 5;

    /**
     * Writes the content of a file to a stream.
     */
    public interface Content {
        /**
         * Writes the content
         *
         * @param out the stream; the content may close it
         * @throws IOException IOException
         */
        void writeTo(OutputStream out) throws IOException;
    }

    private SafeFile() {
    }

    /**
     * Writes the file. A symbolic link stays a link; its target gets the new content.
     * An existing file keeps its POSIX permissions. A read-only file is not replaced.
     *
     * @param target  the file to write
     * @param content the content
     * @throws IOException IOException
     */
    public static void write(File target, Content content) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        content.writeTo(bytes);

        Path path = target.toPath().toAbsolutePath();
        if (Files.isSymbolicLink(path))
            path = path.toRealPath();
        if (Files.exists(path) && !Files.isWritable(path))
            throw new AccessDeniedException(path.toString(), null, "read-only");
        Path tmp = path.resolveSibling("." + path.getFileName() + "." + UUID.randomUUID() + ".tmp");
        try {
            try (FileChannel ch = FileChannel.open(tmp, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
                ByteBuffer buf = ByteBuffer.wrap(bytes.toByteArray());
                while (buf.hasRemaining())
                    ch.write(buf);
                ch.force(true);
            }
            copyPermissions(path, tmp);
            replace(tmp, path);
        } finally {
            try {
                Files.deleteIfExists(tmp);
            } catch (IOException e) {
                // keep the original exception; a left-over hidden temporary file does no harm
            }
        }
    }

    private static void replace(Path tmp, Path path) throws IOException {
        for (int attempt = 1; ; attempt++) {
            try {
                try {
                    Files.move(tmp, path, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                } catch (AtomicMoveNotSupportedException e) {
                    Files.move(tmp, path, StandardCopyOption.REPLACE_EXISTING);
                }
                return;
            } catch (FileSystemException e) {
                if (attempt >= MOVE_ATTEMPTS)
                    throw e;
                try {
                    Thread.sleep(50L * attempt);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw e;
                }
            }
        }
    }

    private static void copyPermissions(Path from, Path to) throws IOException {
        if (!Files.exists(from))
            return;
        PosixFileAttributeView src = Files.getFileAttributeView(from, PosixFileAttributeView.class);
        PosixFileAttributeView dst = Files.getFileAttributeView(to, PosixFileAttributeView.class);
        if (src != null && dst != null)
            dst.setPermissions(src.readAttributes().permissions());
    }
}
