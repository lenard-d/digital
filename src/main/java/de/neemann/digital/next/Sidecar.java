/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.core.SyncAccess;
import de.neemann.digital.core.element.ElementAttributes;
import de.neemann.digital.core.element.ElementTypeDescription;
import de.neemann.digital.core.element.Keys;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.Movable;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.elements.Wire;
import de.neemann.digital.draw.graphics.Vector;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.library.ElementTypeDescriptionCustom;
import de.neemann.digital.gui.Settings;
import de.neemann.digital.lang.Lang;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

/**
 * The Digital Next sidecar. Reads JSON requests from stdin, one per line,
 * and writes JSON responses and events to stdout.
 * All requests run on one thread in the order they arrive.
 */
public final class Sidecar {
    private static final String DOC_ID = "docId";
    private static final String SETTINGS_FILE = ".digitalnext.cfg";
    private static final String SVG_SETTINGS_FILE = ".digitalnext-svg.cfg";

    private final Protocol protocol;
    private final HashMap<String, Handler> handlers = new HashMap<>();
    private final HashMap<Integer, DocumentSession> docs = new HashMap<>();
    private final HashMap<Integer, SnapshotRenderer> renderers = new HashMap<>();
    private final HashMap<Integer, Simulation> simulations = new HashMap<>();
    private int nextDocId = 1;
    private DocumentSession defaultDoc;

    /**
     * Starts the sidecar
     *
     * @param args the arguments
     * @throws IOException IOException
     */
    public static void main(String[] args) throws IOException {
        PrintStream protocolOut = new PrintStream(new FileOutputStream(FileDescriptor.out), false, "UTF-8");
        System.setOut(System.err);
        System.setProperty("java.awt.headless", "true");
        prepareSettings();

        Sidecar sidecar = new Sidecar(new Protocol(protocolOut));
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        String line;
        while ((line = in.readLine()) != null) {
            if (!line.trim().isEmpty())
                sidecar.handle(line);
        }
        System.exit(0);
    }

    /**
     * Uses a separate settings file, so the original Digital keeps its own settings.
     * On the first start the settings of Digital are copied.
     */
    private static void prepareSettings() {
        File home = new File(System.getProperty("user.home"));
        if (System.getProperty("digital.svgSettingsFile") == null) {
            copyOnce(new File(home, ".svgStyle.cfg"), new File(home, SVG_SETTINGS_FILE));
            System.setProperty("digital.svgSettingsFile", SVG_SETTINGS_FILE);
        }
        if (System.getProperty("digital.settingsFile") != null)
            return;
        File next = new File(home, SETTINGS_FILE);
        File orig = new File(home, ".digital.cfg");
        if (!next.exists() && orig.isFile()) {
            try {
                Files.copy(orig.toPath(), next.toPath(), StandardCopyOption.COPY_ATTRIBUTES);
            } catch (IOException e) {
                e.printStackTrace();
            }
        }
        System.setProperty("digital.settingsFile", SETTINGS_FILE);
    }

    private static void copyOnce(File from, File to) {
        if (!to.exists() && from.isFile()) {
            try {
                Files.copy(from.toPath(), to.toPath(), StandardCopyOption.COPY_ATTRIBUTES);
            } catch (IOException e) {
                e.printStackTrace();
            }
        }
    }

    /**
     * Creates a new sidecar
     *
     * @param protocol the protocol to write to
     */
    public Sidecar(Protocol protocol) {
        this.protocol = protocol;
        registerHandlers();
    }

    /**
     * Handles a single request line
     *
     * @param line the JSON request
     */
    public void handle(String line) {
        long id = -1;
        try {
            JSONObject req = new JSONObject(line);
            id = req.optLong("id", -1);
            String method = req.getString("method");
            JSONObject params = req.optJSONObject("params");
            if (params == null)
                params = new JSONObject();
            Handler h = handlers.get(method);
            if (h == null)
                throw new IllegalArgumentException("unknown method: " + method);
            Object result = h.handle(params);
            protocol.result(id, result);
        } catch (Throwable e) {
            StringWriter sw = new StringWriter();
            e.printStackTrace(new PrintWriter(sw));
            protocol.error(id, ErrorText.of(e), sw.toString());
        }
    }

    /**
     * @return the protocol
     */
    Protocol getProtocol() {
        return protocol;
    }

    private void registerHandlers() {
        handlers.put("app.hello", p -> new JSONObject()
                .put("language", Lang.currentLanguage().getName())
                .put("ieee", Settings.getInstance().get(Keys.SETTINGS_IEEE_SHAPES))
                .put("java", System.getProperty("java.version")));

        handlers.put("doc.new", p -> openDoc(null));
        handlers.put("doc.open", p -> openDoc(new File(p.getString("path"))));
        handlers.put("doc.close", p -> {
            int id = p.getInt(DOC_ID);
            stopSimulation(id);
            docs.remove(id);
            renderers.remove(id);
            return null;
        });
        handlers.put("doc.snapshot", p -> {
            DocumentSession d = doc(p);
            if (p.optBoolean("full"))
                renderer(d).reset();
            return snapshot(d);
        });
        handlers.put("doc.save", this::save);
        handlers.put("doc.refresh", p -> {
            DocumentSession d = doc(p);
            if (simulations.containsKey(d.getId()) || !d.reloadIfChanged())
                return JSONObject.NULL;
            return snapshot(d);
        });
        handlers.put("doc.revert", p -> {
            DocumentSession d = editable(p);
            d.revertToOpened(p.optString("label", "revert"));
            return snapshot(d);
        });
        handlers.put("doc.undo", p -> {
            DocumentSession d = editable(p);
            d.undo();
            return snapshot(d);
        });
        handlers.put("doc.redo", p -> {
            DocumentSession d = editable(p);
            d.redo();
            return snapshot(d);
        });
        handlers.put("doc.insertElement", p -> {
            DocumentSession d = editable(p);
            ElementAttributes attr = null;
            VisualElement ve = d.createElement(p.getString("name"), attr);
            JSONObject values = p.optJSONObject("attrs");
            if (values != null) {
                ElementTypeDescription t = d.getType(ve);
                AttributeCodec.apply(t.getAttributeList(), values, ve.getElementAttributes());
            }
            ve.setRotation(p.optInt("rot", 0));
            ve.setPos(new Vector(p.getInt("x"), p.getInt("y")));
            d.insertElement(ve);
            return snapshot(d);
        });
        handlers.put("doc.insertWires", p -> {
            DocumentSession d = editable(p);
            JSONArray pts = p.getJSONArray("points");
            List<Vector> list = new ArrayList<>();
            for (int i = 0; i < pts.length(); i++) {
                JSONArray pt = pts.getJSONArray(i);
                list.add(new Vector(pt.getInt(0), pt.getInt(1)));
            }
            d.insertWirePath(list);
            return snapshot(d);
        });
        handlers.put("doc.move", p -> {
            DocumentSession d = editable(p);
            d.moveSelection(selection(p), new Vector(p.optInt("dx"), p.optInt("dy")), p.optInt("rot"));
            return snapshot(d);
        });
        handlers.put("doc.delete", p -> {
            DocumentSession d = editable(p);
            d.deleteSelection(selection(p));
            return snapshot(d);
        });
        handlers.put("doc.copy", p -> {
            DocumentSession d = doc(p);
            return new JSONObject().put("text", d.copySelection(selection(p)));
        });
        handlers.put("doc.pastePreview", p -> {
            DocumentSession d = doc(p);
            ArrayList<Movable> items = d.parseClipboard(p.getString("text"));
            if (items == null)
                return JSONObject.NULL;
            return renderItems(items);
        });
        handlers.put("doc.paste", p -> {
            DocumentSession d = editable(p);
            ArrayList<Movable> items = d.parseClipboard(p.getString("text"));
            if (items == null)
                return snapshot(d);
            Vector delta = new Vector(p.optInt("dx"), p.optInt("dy"));
            for (Movable m : items) {
                if (m instanceof Wire) {
                    ((Wire) m).p1 = ((Wire) m).p1.add(delta);
                    ((Wire) m).p2 = ((Wire) m).p2.add(delta);
                } else
                    m.move(delta);
            }
            d.insertItems(items);
            return snapshot(d);
        });
        handlers.put("doc.attrs", p -> {
            DocumentSession d = doc(p);
            int index = p.optInt("element", -1);
            JSONObject o = new JSONObject();
            if (index < 0) {
                o.put("title", Lang.get("menu_editAttributes"));
                o.put("attrs", AttributeCodec.describe(DocumentSession.getCircuitKeys(), d.getCircuit().getAttributes(), null));
            } else {
                VisualElement ve = d.getCircuit().getElements().get(index);
                ElementTypeDescription t = d.getType(ve);
                o.put("title", t.getTranslatedName());
                o.put("name", ve.getElementName());
                o.put("help", t.getDescription(ve.getElementAttributes()));
                o.put("attrs", AttributeCodec.describe(t.getAttributeList(), ve.getElementAttributes(), t));
            }
            return o;
        });
        handlers.put("doc.setAttrs", p -> {
            DocumentSession d = editable(p);
            int index = p.optInt("element", -1);
            if (index < 0)
                d.setCircuitAttributes(p.getJSONObject("values"));
            else
                d.setElementAttributes(index, p.getJSONObject("values"));
            return snapshot(d);
        });
        handlers.put("doc.symbol", p -> {
            DocumentSession d = doc(p);
            File f = d.getFile() != null ? d.getFile() : new File(Lang.get("msg_actualCircuit") + ".dig");
            ElementTypeDescriptionCustom desc = ElementLibrary.createCustomDescription(f, d.getCircuit(), d.getLibrary());
            String name = f.getName();
            desc.setShortName(name.endsWith(".dig") ? name.substring(0, name.length() - 4) : name);
            return SnapshotRenderer.renderShape(d.getShapeFactory().createCustomShape(desc, new ElementAttributes()));
        });
        handlers.put("lib.tree", p -> {
            DocumentSession d = docs.get(p.optInt(DOC_ID, -1));
            if (d == null)
                d = defaultDoc();
            return LibraryCatalog.tree(d.getLibrary(), d.getShapeFactory());
        });
        handlers.put("lib.preview", p -> {
            DocumentSession d = doc(p);
            VisualElement ve = d.createElement(p.getString("name"), null);
            JSONObject values = p.optJSONObject("attrs");
            if (values != null)
                AttributeCodec.apply(d.getType(ve).getAttributeList(), values, ve.getElementAttributes());
            ve.setRotation(p.optInt("rot", 0));
            return SnapshotRenderer.renderStandalone(ve);
        });

        Simulation.register(this, handlers);
        Features.register(this, handlers);
        Tables tables = Tables.register(this, handlers);
        FsmSessions.register(this, handlers, tables);
        EditTools.register(this, handlers);
    }

    private JSONObject renderItems(List<Movable> items) {
        JSONArray els = new JSONArray();
        JSONArray wires = new JSONArray();
        for (Movable m : items) {
            if (m instanceof VisualElement)
                els.put(SnapshotRenderer.renderStandalone((VisualElement) m));
            else if (m instanceof Wire) {
                Wire w = (Wire) m;
                wires.put(new JSONObject().put("x1", w.p1.x).put("y1", w.p1.y).put("x2", w.p2.x).put("y2", w.p2.y));
            }
        }
        return new JSONObject().put("elements", els).put("wires", wires);
    }

    /**
     * Adds a document for a circuit that was created in memory
     *
     * @param circuit the circuit
     * @param folder  folder for custom components, may be null
     * @return the snapshot
     * @throws IOException IOException
     */
    JSONObject addDocument(Circuit circuit, File folder) throws IOException {
        int id = nextDocId++;
        DocumentSession d = new DocumentSession(id, circuit, folder);
        docs.put(id, d);
        renderers.put(id, new SnapshotRenderer());
        return snapshot(d);
    }

    private DocumentSession defaultDoc() throws IOException {
        if (defaultDoc == null)
            defaultDoc = new DocumentSession(0, null);
        return defaultDoc;
    }

    /**
     * Returns the library of the given document, or a default library
     *
     * @param p the request parameters
     * @return the library
     * @throws IOException IOException
     */
    ElementLibrary library(JSONObject p) throws IOException {
        DocumentSession d = docs.get(p.optInt(DOC_ID, -1));
        if (d == null)
            d = defaultDoc();
        return d.getLibrary();
    }

    private JSONObject openDoc(File file) throws IOException {
        int id = nextDocId++;
        DocumentSession d = new DocumentSession(id, file);
        docs.put(id, d);
        renderers.put(id, new SnapshotRenderer());
        return snapshot(d);
    }

    DocumentSession doc(JSONObject p) {
        DocumentSession d = docs.get(p.getInt(DOC_ID));
        if (d == null)
            throw new IllegalArgumentException("unknown document " + p.opt(DOC_ID));
        return d;
    }

    DocumentSession editable(JSONObject p) {
        DocumentSession d = doc(p);
        Simulation s = simulations.get(d.getId());
        if (s != null)
            throw new IllegalStateException(Lang.get("msg_errorCreatingModel"));
        return d;
    }

    SnapshotRenderer renderer(DocumentSession d) {
        return renderers.get(d.getId());
    }

    HashMap<Integer, Simulation> getSimulations() {
        return simulations;
    }

    Simulation stopSimulation(int docId) throws IOException {
        Simulation s = simulations.remove(docId);
        if (s != null)
            s.stop();
        DocumentSession d = docs.get(docId);
        if (d != null)
            d.applyFilesSavedLater();
        return s;
    }

    /**
     * Saves a document. With "ifUnchanged" (auto save) a file that another program changed
     * or deleted is not overwritten; the result is then {"conflict": true}.
     * Other open documents get the new version of the file as a subcircuit.
     *
     * @param p the parameters: docId, path (optional), ifUnchanged (optional)
     * @return the snapshot or the conflict
     * @throws Exception Exception
     */
    private JSONObject save(JSONObject p) throws Exception {
        DocumentSession d = doc(p);
        String path = p.optString("path", null);
        File target = path != null ? new File(path) : d.getFile();
        if (target == null)
            throw new IOException("no file name");
        if (p.optBoolean("ifUnchanged") && target.equals(d.getFile()) && d.changedOnDisk())
            return new JSONObject().put("conflict", true);
        d.save(target);
        for (DocumentSession other : docs.values()) {
            if (other == d)
                continue;
            if (simulations.containsKey(other.getId()))
                other.fileSavedLater(target);
            else {
                other.fileSaved(target);
                protocol.event("doc.changed", snapshot(other));
            }
        }
        return snapshot(d);
    }

    /**
     * Creates the snapshot of a document
     *
     * @param d the document
     * @return the snapshot
     */
    JSONObject snapshot(DocumentSession d) {
        JSONObject o = renderer(d).render(d, d.getCircuit(), SyncAccess.NOSYNC, null);
        o.put(DOC_ID, d.getId());
        o.put("version", d.getVersion());
        o.put("file", d.getFile() == null ? JSONObject.NULL : d.getFile().getPath());
        o.put("modified", d.isModified());
        o.put("canUndo", d.getUndo().undoAvailable());
        o.put("canRedo", d.getUndo().redoAvailable());
        o.put("canRevert", d.canRevertToOpened());
        if (d.getUndo().undoAvailable())
            o.put("undoLabel", d.getUndo().getUndoModification().toString());
        if (d.getUndo().redoAvailable())
            o.put("redoLabel", d.getUndo().getRedoModification().toString());
        o.put("locked", d.getCircuit().getAttributes().get(Keys.LOCKED_MODE));
        return o;
    }

    private static ItemSelection selection(JSONObject p) {
        return ItemSelection.fromJson(p.optJSONArray("elements"), p.optJSONArray("wires"));
    }

    /**
     * Handles one request method
     */
    interface Handler {
        /**
         * Handles the request
         *
         * @param params the parameters
         * @return the result
         * @throws Exception Exception
         */
        Object handle(JSONObject params) throws Exception;
    }
}
