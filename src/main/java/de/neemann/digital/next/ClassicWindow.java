/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.analyse.TruthTable;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.fsm.gui.FSMFrame;
import de.neemann.digital.gui.Main;
import de.neemann.digital.gui.components.table.TableDialog;

import javax.swing.SwingUtilities;
import javax.swing.UIManager;
import java.io.File;

/**
 * Opens one of Digital's own editors in a separate process. Digital Next uses this as a
 * bridge for editors that are not rebuilt in the new interface yet: the state machine editor,
 * the truth table editor and the classic main window.
 */
public final class ClassicWindow {

    private ClassicWindow() {
    }

    /**
     * Starts the editor
     *
     * @param args mode ("fsm", "table" or "main") and an optional file
     * @throws Exception Exception
     */
    public static void main(String[] args) throws Exception {
        UIManager.setLookAndFeel("javax.swing.plaf.metal.MetalLookAndFeel");
        String mode = args.length > 0 ? args[0] : "main";
        File file = args.length > 1 ? new File(args[1]) : null;
        ElementLibrary library = new ElementLibrary();
        new ShapeFactory(library);
        switch (mode) {
            case "fsm":
                SwingUtilities.invokeLater(() -> new FSMFrame(null, library, file).setVisible(true));
                break;
            case "table":
                TruthTable tt;
                if (file != null)
                    tt = TruthTable.readFromFile(file);
                else
                    tt = new TruthTable(3).addResult();
                SwingUtilities.invokeLater(() -> new TableDialog(null, tt, library, file).setVisible(true));
                break;
            default:
                Main.main(file == null ? new String[0] : new String[]{file.getPath()});
                break;
        }
    }
}
