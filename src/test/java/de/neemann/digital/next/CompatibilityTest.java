/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.graphics.Vector;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.integration.FileScanner;
import de.neemann.digital.integration.Resources;
import de.neemann.digital.undo.UndoManager;
import junit.framework.TestCase;

import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;

/**
 * Checks that Digital Next writes exactly the bytes that Digital writes for the same circuit,
 * for every example and test circuit. An edit that is undone must not change the file either.
 */
public class CompatibilityTest extends TestCase {
    private int checked;

    public void testExamples() throws Exception {
        File examples = new File(Resources.getRoot().getParentFile().getParentFile(), "main/dig");
        new FileScanner(this::check).noOutput().scan(examples);
        new FileScanner(this::check).noOutput().scan(new File(Resources.getRoot(), "dig"));
        assertTrue("checked files: " + checked, checked > 500);
    }

    private void check(File f) throws Exception {
        Circuit reference;
        try {
            ElementLibrary lib = new ElementLibrary();
            lib.setRootFilePath(f.getParentFile());
            reference = Circuit.loadCircuit(f, new ShapeFactory(lib));
        } catch (Exception e) {
            return; // files that Digital itself can not read are not part of this check
        }
        File expected = File.createTempFile("digital", ".dig");
        File actual = File.createTempFile("next", ".dig");
        try {
            // 1. open and save without edits
            reference.save(expected);
            new DocumentSession(1, f).save(actual);
            assertSame(f, expected, actual);

            // 2. an edit that is undone. Digital's undo replays on a deep copy of the circuit,
            // so the reference takes the same path through Digital's UndoManager.
            DocumentSession doc = new DocumentSession(1, f);
            if (!doc.getCircuit().getElements().isEmpty()) {
                UndoManager<Circuit> um = new UndoManager<>(reference);
                um.apply(c -> c.getElements().get(0).move(new Vector(40, 20)));
                um.undo();
                um.getActual().save(expected);

                doc.moveSelection(new ItemSelection(new int[]{0}, new int[0]), new Vector(40, 20), 1);
                doc.undo();
                doc.save(actual);
                assertSame(f, expected, actual);
            }
            checked++;
        } finally {
            expected.delete();
            actual.delete();
        }
    }

    private static void assertSame(File f, File expected, File actual) throws Exception {
        byte[] a = Files.readAllBytes(expected.toPath());
        byte[] b = Files.readAllBytes(actual.toPath());
        assertTrue("file differs after save: " + f, Arrays.equals(a, b));
    }
}
