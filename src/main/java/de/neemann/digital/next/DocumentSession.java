/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import com.thoughtworks.xstream.XStream;
import com.thoughtworks.xstream.io.xml.PrettyPrintWriter;
import de.neemann.digital.core.element.ElementAttributes;
import de.neemann.digital.core.element.ElementTypeDescription;
import de.neemann.digital.core.element.Key;
import de.neemann.digital.core.element.Keys;
import de.neemann.digital.core.element.PinDescription;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.Movable;
import de.neemann.digital.draw.elements.Pin;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.elements.Wire;
import de.neemann.digital.draw.graphics.GraphicMinMax;
import de.neemann.digital.draw.graphics.TransformRotate;
import de.neemann.digital.draw.graphics.Vector;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.gui.Settings;
import de.neemann.digital.gui.components.CircuitComponent;
import de.neemann.digital.gui.components.CircuitTransferable;
import de.neemann.digital.gui.components.modification.ModifyAttributes;
import de.neemann.digital.gui.components.modification.ModifyCircuitAttributes;
import de.neemann.digital.gui.components.modification.ModifyInsertElement;
import de.neemann.digital.gui.components.modification.ModifyInsertWire;
import de.neemann.digital.gui.components.modification.ModifyInsertWires;
import de.neemann.digital.gui.components.modification.ModifyMoveSelected;
import de.neemann.digital.lang.Lang;
import de.neemann.digital.undo.Modification;
import de.neemann.digital.undo.Modifications;
import de.neemann.digital.undo.ModifyException;
import de.neemann.digital.undo.UndoManager;

import java.io.File;
import java.io.IOException;
import java.io.StringWriter;
import java.util.ArrayList;
import java.util.List;

import static de.neemann.digital.draw.shapes.GenericShape.SIZE;

/**
 * One open document. Owns the circuit, its undo history and its file.
 * All edits go through Digital's own modification classes.
 */
public final class DocumentSession {
    private final int id;
    private final ElementLibrary library;
    private final ShapeFactory shapeFactory;
    private final UndoManager<Circuit> undo;
    private File file;
    private int version;
    private long loadedStamp;
    private long loadedSize;
    private final ArrayList<File> savedDuringSimulation = new ArrayList<>();
    /** The circuit as it was on disk when it was opened; null for a new circuit. Never modified. */
    private Circuit opened;

    /**
     * Creates a new document session
     *
     * @param id   the document id
     * @param file the file to open, null for a new circuit
     * @throws IOException if the file can not be read
     */
    public DocumentSession(int id, File file) throws IOException {
        this.id = id;
        library = new ElementLibrary(Settings.getInstance().get(Keys.SETTINGS_JAR_PATH));
        shapeFactory = new ShapeFactory(library, Settings.getInstance().get(Keys.SETTINGS_IEEE_SHAPES));
        Circuit circuit;
        if (file != null) {
            library.setRootFilePath(file.getParentFile());
            circuit = Circuit.loadCircuit(file, shapeFactory);
            loadedStamp = file.lastModified();
            loadedSize = file.length();
            opened = circuit.createDeepCopy();
        } else
            circuit = new Circuit();
        this.file = file;
        undo = new UndoManager<>(circuit);
    }

    /**
     * Creates a document from a circuit that has no file yet, for example a synthesized circuit
     *
     * @param id      the document id
     * @param circuit the circuit
     * @param folder  folder used to find custom components, may be null
     * @throws IOException IOException
     */
    public DocumentSession(int id, Circuit circuit, File folder) throws IOException {
        this.id = id;
        library = new ElementLibrary(Settings.getInstance().get(Keys.SETTINGS_JAR_PATH));
        shapeFactory = new ShapeFactory(library, Settings.getInstance().get(Keys.SETTINGS_IEEE_SHAPES));
        if (folder != null)
            library.setRootFilePath(folder);
        for (VisualElement ve : circuit.getElements())
            ve.setShapeFactory(shapeFactory);
        file = null;
        undo = new UndoManager<>(circuit);
    }

    /**
     * @return the document id
     */
    public int getId() {
        return id;
    }

    /**
     * @return the circuit
     */
    public Circuit getCircuit() {
        return undo.getActual();
    }

    /**
     * @return the library used by this document
     */
    public ElementLibrary getLibrary() {
        return library;
    }

    /**
     * @return the shape factory
     */
    public ShapeFactory getShapeFactory() {
        return shapeFactory;
    }

    /**
     * @return the file or null
     */
    public File getFile() {
        return file;
    }

    /**
     * @return the document version, increased with every change
     */
    public int getVersion() {
        return version;
    }

    /**
     * @return true if the document has unsaved changes. A circuit that was never saved
     * counts as modified as soon as it has content, so closing it asks to save.
     */
    public boolean isModified() {
        if (undo.isModified())
            return true;
        Circuit c = getCircuit();
        return file == null && (!c.getElements().isEmpty() || !c.getWires().isEmpty());
    }

    /**
     * @return the undo manager
     */
    public UndoManager<Circuit> getUndo() {
        return undo;
    }

    /**
     * Applies a modification and records it for undo
     *
     * @param m the modification
     * @throws ModifyException ModifyException
     */
    public void modify(Modification<Circuit> m) throws ModifyException {
        if (m == null)
            return;
        undo.apply(m);
        version++;
    }

    /**
     * @return true if the circuit was opened from a file and has changed since.
     * Auto save writes changes at once, so this is the way back to the opened version.
     */
    public boolean canRevertToOpened() {
        return opened != null && undo.undoAvailable();
    }

    /**
     * Replaces the circuit with the version that was on disk when it was opened.
     * It is a normal edit: undo brings the changes back.
     *
     * @param label the name of the step shown next to undo
     * @throws ModifyException ModifyException
     */
    public void revertToOpened(String label) throws ModifyException {
        if (opened == null)
            return;
        Circuit source = opened;
        modify(new Modification<Circuit>() {
            @Override
            public void modify(Circuit c) {
                Circuit copy = source.createDeepCopy();
                c.getAttributes().getValuesFrom(copy.getAttributes());
                c.getElements().clear();
                for (VisualElement ve : copy.getElements())
                    c.add(ve.setShapeFactory(shapeFactory));
                c.getWires().clear();
                c.add(copy.getWires());
                c.setMeasurementOrdering(copy.getMeasurementOrdering());
            }

            @Override
            public String toString() {
                return label;
            }
        });
    }

    /**
     * Undo the last modification
     *
     * @throws ModifyException ModifyException
     */
    public void undo() throws ModifyException {
        if (undo.undoAvailable()) {
            undo.undo();
            version++;
        }
    }

    /**
     * Redo the last undone modification
     *
     * @throws ModifyException ModifyException
     */
    public void redo() throws ModifyException {
        if (undo.redoAvailable()) {
            undo.redo();
            version++;
        }
    }

    /**
     * Saves the circuit
     *
     * @param target the file to write
     * @throws IOException     IOException
     * @throws ModifyException ModifyException
     */
    public void save(File target) throws IOException, ModifyException {
        SafeFile.write(target, getCircuit()::save);
        loadedStamp = target.lastModified();
        loadedSize = target.length();
        undo.applyWithoutHistory(circuit -> circuit.setOrigin(target));
        undo.saved();
        boolean newRoot = library.getRootFilePath() == null || file == null || !target.getParentFile().equals(file.getParentFile());
        file = target;
        library.invalidateElement(target);
        if (newRoot)
            library.setRootFilePath(target.getParentFile());
        version++;
    }

    /**
     * True if another program changed, moved or deleted the file since it was loaded or saved.
     * Auto save does not overwrite such a file.
     *
     * @return true if the file on disk is not the one this document knows
     */
    public boolean changedOnDisk() {
        return file != null && (!file.exists() || file.lastModified() != loadedStamp || file.length() != loadedSize);
    }

    /**
     * Loads the file again if another program changed it and this document has no unsaved changes.
     *
     * @return true if the circuit was reloaded
     * @throws IOException IOException
     */
    public boolean reloadIfChanged() throws IOException {
        if (file == null || !file.exists() || file.lastModified() == loadedStamp || undo.isModified())
            return false;
        library.invalidateElement(file);
        Circuit c = Circuit.loadCircuit(file, shapeFactory);
        loadedStamp = file.lastModified();
        loadedSize = file.length();
        opened = c.createDeepCopy();
        undo.setInitial(c);
        version++;
        return true;
    }

    /**
     * Called when another document saved a file. If this circuit uses it as a subcircuit,
     * the next render shows the new version.
     *
     * @param saved the saved file
     * @throws IOException IOException
     */
    public void fileSaved(File saved) throws IOException {
        library.invalidateElement(saved);
        getCircuit().clearState();
        version++;
    }

    /**
     * Like {@link #fileSaved(File)}, but for a document that simulates: clearing its state
     * now would break the running simulation, so the update waits until it stops.
     *
     * @param saved the saved file
     */
    public void fileSavedLater(File saved) {
        savedDuringSimulation.add(saved);
    }

    /**
     * Applies the saves that happened while this document simulated.
     *
     * @throws IOException IOException
     */
    public void applyFilesSavedLater() throws IOException {
        for (File f : savedDuringSimulation)
            fileSaved(f);
        savedDuringSimulation.clear();
    }

    /**
     * Creates a new element with default attributes
     *
     * @param name the element name
     * @param attr the attributes to set, may be null
     * @return the element
     */
    public VisualElement createElement(String name, ElementAttributes attr) {
        VisualElement ve = new VisualElement(name).setShapeFactory(shapeFactory);
        if (attr != null)
            ve.getElementAttributes().getValuesFrom(attr);
        return ve;
    }

    /**
     * Inserts an element and connects pins that touch an existing pin one grid step away,
     * as Digital does.
     *
     * @param ve the element to insert
     * @throws ModifyException ModifyException
     */
    public void insertElement(VisualElement ve) throws ModifyException {
        Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get("mod_insertedElement_N", ve.getElementName()));
        b.add(new ModifyInsertElement(ve));
        for (Pin p : ve.getPins())
            insertWirePin(p, ve, b);
        modify(b.build());
    }

    private void insertWirePin(Pin p, VisualElement element, Modifications.Builder<Circuit> wires) {
        TransformRotate tr = new TransformRotate(new Vector(0, 0), element.getRotate());
        Vector pos = new Vector(-SIZE, 0);
        if (p.getDirection() != PinDescription.Direction.input)
            pos = new Vector(SIZE, 0);
        pos = tr.transform(pos).add(p.getPos());
        Pin found = null;
        for (VisualElement ve : getCircuit().getElementListAt(pos, false)) {
            Pin pinAt = ve.getPinAt(pos);
            if (pinAt != null) {
                if (found != null)
                    return;
                found = pinAt;
            }
            if (ve.isPinPos(p.getPos()))
                return;
        }
        if (found != null && PinDescription.Direction.isInOut(p.getDirection(), found.getDirection())) {
            Wire newWire = new Wire(found.getPos(), p.getPos());
            for (Wire w : getCircuit().getWires())
                if (w.equalsContent(newWire))
                    return;
            wires.add(new ModifyInsertWire(newWire));
        }
    }

    /**
     * Inserts a path of wires
     *
     * @param points the corner points of the path
     * @throws ModifyException ModifyException
     */
    public void insertWirePath(List<Vector> points) throws ModifyException {
        ArrayList<Wire> wires = new ArrayList<>();
        for (int i = 1; i < points.size(); i++) {
            Vector a = points.get(i - 1);
            Vector b = points.get(i);
            if (!a.equals(b))
                wires.add(new Wire(a, b));
        }
        if (wires.isEmpty())
            return;
        if (wires.size() == 1)
            modify(new ModifyInsertWire(wires.get(0)));
        else {
            Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get("mod_insertWire"));
            for (Wire w : wires)
                b.add(new ModifyInsertWire(w));
            modify(b.build());
        }
    }

    /**
     * Moves and rotates the selected items
     *
     * @param sel    the selection
     * @param delta  the movement
     * @param rotate number of 90 degree rotations
     * @throws ModifyException ModifyException
     */
    public void moveSelection(ItemSelection sel, Vector delta, int rotate) throws ModifyException {
        if (sel.isEmpty() || (delta.x == 0 && delta.y == 0 && rotate == 0))
            return;
        modify(new LabeledModification(Lang.get("mod_movedSelected"), circuit -> {
            ArrayList<Movable> list = sel.getMovables(circuit);
            for (Movable m : list)
                m.move(delta);
            if (rotate > 0) {
                Vector center = rasterCenter(sel, circuit);
                for (int i = 0; i < rotate; i++)
                    ModifyMoveSelected.rotateElements(list, center);
            }
            circuit.elementsMoved();
        }));
    }

    private static Vector rasterCenter(ItemSelection sel, Circuit circuit) {
        GraphicMinMax mm = new GraphicMinMax();
        for (VisualElement ve : sel.getElements(circuit)) {
            GraphicMinMax e = ve.getMinMax(false);
            mm.check(e.getMin());
            mm.check(e.getMax());
        }
        for (Wire w : sel.getWires(circuit)) {
            mm.check(w.p1);
            mm.check(w.p2);
        }
        if (mm.getMin() == null)
            return new Vector(0, 0);
        return CircuitComponent.raster(mm.getMin().add(mm.getMax()).div(2));
    }

    /**
     * Deletes the selected items
     *
     * @param sel the selection
     * @throws ModifyException ModifyException
     */
    public void deleteSelection(ItemSelection sel) throws ModifyException {
        if (sel.isEmpty())
            return;
        modify(new LabeledModification(Lang.get("mod_deletedSelection"), sel::delete));
    }

    /**
     * Creates the clipboard text for the selection, in the same format as Digital uses
     *
     * @param sel the selection
     * @return the clipboard text or null
     * @throws IOException IOException
     */
    public String copySelection(ItemSelection sel) throws IOException {
        ArrayList<Movable> list = new ArrayList<>();
        Circuit circuit = getCircuit();
        for (VisualElement ve : sel.getElements(circuit))
            list.add(new VisualElement(ve).setShapeFactory(shapeFactory));
        for (Wire w : sel.getWires(circuit))
            list.add(new Wire(w));
        if (list.isEmpty())
            return null;
        XStream xStream = Circuit.getxStream();
        try (StringWriter out = new StringWriter()) {
            out.write("<?xml version=\"1.0\" encoding=\"utf-8\"?>\n");
            xStream.marshal(list, new PrettyPrintWriter(out));
            return out.toString();
        }
    }

    /**
     * Parses clipboard text
     *
     * @param text the text
     * @return the items or null if the text is not a Digital clipboard
     */
    public ArrayList<Movable> parseClipboard(String text) {
        try {
            return CircuitTransferable.createList(text, shapeFactory);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Inserts pasted items
     *
     * @param items the items, already moved to the target position
     * @throws ModifyException ModifyException
     */
    public void insertItems(List<Movable> items) throws ModifyException {
        Modifications.Builder<Circuit> builder = new Modifications.Builder<>(Lang.get("mod_insertCopied"));
        ArrayList<Wire> wires = new ArrayList<>();
        for (Movable m : items) {
            if (m instanceof Wire)
                wires.add((Wire) m);
            if (m instanceof VisualElement)
                builder.add(new ModifyInsertElement((VisualElement) m));
        }
        builder.add(ModifyInsertWires.create(wires));
        modify(builder.build());
    }

    /**
     * Returns the element type of the given element
     *
     * @param ve the element
     * @return the type description
     * @throws Exception if the type is unknown
     */
    public ElementTypeDescription getType(VisualElement ve) throws Exception {
        return library.getElementType(ve.getElementName(), ve.getElementAttributes());
    }

    /**
     * Sets attributes of an element
     *
     * @param index  the element index
     * @param values the new values
     * @throws Exception Exception
     */
    public void setElementAttributes(int index, org.json.JSONObject values) throws Exception {
        VisualElement ve = getCircuit().getElements().get(index);
        ElementTypeDescription d = getType(ve);
        ElementAttributes modified = new ElementAttributes(ve.getElementAttributes());
        AttributeCodec.apply(d.getAttributeList(), values, modified);
        if (!modified.equals(ve.getElementAttributes()))
            modify(new ModifyAttributes(ve, modified));
    }

    /**
     * Sets attributes of the circuit
     *
     * @param values the new values
     * @throws Exception Exception
     */
    public void setCircuitAttributes(org.json.JSONObject values) throws Exception {
        ElementAttributes modified = new ElementAttributes(getCircuit().getAttributes());
        AttributeCodec.apply(getCircuitKeys(), values, modified);
        if (!modified.equals(getCircuit().getAttributes()))
            modify(new ModifyCircuitAttributes(modified));
    }

    /**
     * @return the keys that describe the circuit itself
     */
    public static List<Key> getCircuitKeys() {
        return CircuitComponent.getAttrList();
    }

    /**
     * A modification with a label for the undo menu
     */
    private static final class LabeledModification implements Modification<Circuit> {
        private final String label;
        private final Modification<Circuit> m;

        private LabeledModification(String label, Modification<Circuit> m) {
            this.label = label;
            this.m = m;
        }

        @Override
        public void modify(Circuit circuit) throws ModifyException {
            m.modify(circuit);
        }

        @Override
        public String toString() {
            return label;
        }
    }
}
