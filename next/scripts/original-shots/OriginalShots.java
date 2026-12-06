/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */

import de.neemann.digital.analyse.ModelAnalyser;
import de.neemann.digital.analyse.SubstituteLibrary;
import de.neemann.digital.analyse.TruthTable;
import de.neemann.digital.core.Model;
import de.neemann.digital.core.SyncAccess;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.model.ModelCreator;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.gui.Main;
import de.neemann.digital.gui.components.CircuitComponent;
import de.neemann.digital.gui.components.table.TableDialog;
import de.neemann.digital.gui.components.testing.ValueTableDialog;

import javax.imageio.ImageIO;
import javax.swing.*;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.lang.reflect.Field;

/**
 * Screenshots of the original Digital (v0.31 jar) for the before/after comparison.
 * Windows are rendered off screen and never shown, so no window takes the focus.
 * Run with -Dapple.awt.UIElement=true and the original Digital.jar on the class path.
 */
public class OriginalShots {
    public static void main(String[] args) {
        try {
            run(args);
        } catch (Throwable e) {
            e.printStackTrace();
        }
        System.exit(0);
    }

    private static void run(String[] args) throws Exception {
        File file = new File(args[0]);
        File out = new File(args[1]);
        out.mkdirs();
        UIManager.setLookAndFeel("javax.swing.plaf.metal.MetalLookAndFeel");

        Main[] holder = new Main[1];
        SwingUtilities.invokeAndWait(() -> {
            try {
                ElementLibrary lib = new ElementLibrary();
                lib.setRootFilePath(file.getAbsoluteFile().getParentFile());
                Circuit c = Circuit.loadCircuit(file, new ShapeFactory(lib));
                Main main = new Main.MainBuilder().setLibrary(lib).setCircuit(c).build();
                main.setSize(1300, 820);
                main.addNotify();
                main.validate();
                holder[0] = main;
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        });
        Main main = holder[0];
        Thread.sleep(800);
        CircuitComponent cc = main.getCircuitComponent();
        SwingUtilities.invokeAndWait(() -> {
            cc.fitCircuit();
        });
        shot(main, new File(out, "1-build.png"));

        // simulate, then switch the inputs A and B on
        SwingUtilities.invokeAndWait(() -> clickMenu(main.getJMenuBar(), "Start der Simulation", "Start of Simulation"));
        Thread.sleep(500);
        SwingUtilities.invokeAndWait(() -> {
            try {
                Field f = CircuitComponent.class.getDeclaredField("modelSync");
                f.setAccessible(true);
                SyncAccess sync = (SyncAccess) f.get(cc);
                for (VisualElement ve : cc.getCircuit().getElements()) {
                    String label = ve.getElementAttributes().getLabel();
                    if (ve.getElementName().equals("In") && (label.equals("A") || label.equals("B")))
                        ve.elementClicked(cc, new Point(0, 0), ve.getPos(), sync);
                }
                cc.graphicHasChanged();
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        });
        Thread.sleep(500);
        shot(main, new File(out, "2-simulate.png"));
        SwingUtilities.invokeAndWait(() -> clickMenu(main.getJMenuBar(), "Stoppen der Simulation", "Stop Simulation"));

        // tests: the same dialog the menu opens, rendered off screen
        SwingUtilities.invokeAndWait(() -> {
            try {
                Circuit c = cc.getCircuit();
                ValueTableDialog d = new ValueTableDialog(main, "Testergebnis")
                        .addTestResult(c.getTestCases(), c, main.getLibrary());
                shotWindow(d, new File(out, "3-test.png"));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        });

        // truth table; the expression appears after the optimizer finished
        TableDialog[] table = new TableDialog[1];
        SwingUtilities.invokeAndWait(() -> {
            try {
                Model model = new ModelCreator(cc.getCircuit(), new SubstituteLibrary(main.getLibrary())).createModel(false);
                TruthTable tt = new ModelAnalyser(model).analyse();
                model.close();
                table[0] = new TableDialog(main, tt, main.getLibrary(), null);
                prepare(table[0]);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        });
        Thread.sleep(800);
        SwingUtilities.invokeAndWait(() -> shotWindow(table[0], new File(out, "4-truthtable.png")));

        // export: the File menu with the export entries, drawn as an open menu
        SwingUtilities.invokeAndWait(() -> {
            JMenu fileMenu = main.getJMenuBar().getMenu(0);
            for (Component c : fileMenu.getMenuComponents())
                if (c instanceof JMenu && ((JMenu) c).getText().startsWith("Export")) {
                    JPopupMenu p = ((JMenu) c).getPopupMenu();
                    p.setSize(p.getPreferredSize());
                    shotComponent(p, new File(out, "5-export.png"));
                }
        });
    }

    private static void clickMenu(MenuElement m, String... names) {
        for (MenuElement e : m.getSubElements()) {
            if (e instanceof JMenuItem && !(e instanceof JMenu)) {
                String t = ((JMenuItem) e).getText();
                for (String n : names)
                    if (n.equals(t)) {
                        ((JMenuItem) e).doClick(0);
                        return;
                    }
            }
            clickMenu(e, names);
        }
    }

    private static void shot(JFrame f, File file) throws Exception {
        SwingUtilities.invokeAndWait(() -> shotComponent(f.getRootPane(), file));
    }

    private static void prepare(Window w) {
        w.pack();
        w.addNotify();
        w.validate();
    }

    private static void shotWindow(Window w, File file) {
        prepare(w);
        Component c = w instanceof JDialog ? ((JDialog) w).getRootPane() : w;
        shotComponent(c, file);
    }

    private static void shotComponent(Component c, File file) {
        layout(c);
        int s = 2;
        BufferedImage img = new BufferedImage(c.getWidth() * s, c.getHeight() * s, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.scale(s, s);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        c.printAll(g);
        g.dispose();
        try {
            ImageIO.write(img, "png", file);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    private static void layout(Component c) {
        c.doLayout();
        if (c instanceof Container)
            for (Component ch : ((Container) c).getComponents())
                layout(ch);
    }
}
