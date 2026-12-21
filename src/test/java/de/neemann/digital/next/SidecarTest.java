/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.integration.Resources;
import junit.framework.TestCase;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;

/**
 * Drives the sidecar through its JSON protocol, like the user interface does.
 */
public class SidecarTest extends TestCase {
    private ByteArrayOutputStream out;
    private Sidecar sidecar;
    private long id;

    @Override
    protected void setUp() {
        out = new ByteArrayOutputStream();
        sidecar = new Sidecar(new Protocol(new PrintStream(out, true)));
    }

    private JSONObject call(String method, JSONObject params) {
        out.reset();
        long reqId = ++id;
        sidecar.handle(new JSONObject().put("id", reqId).put("method", method).put("params", params).toString());
        for (String line : out.toString(StandardCharsets.UTF_8).split("\n")) {
            JSONObject o = new JSONObject(line);
            if (o.optLong("id", -1) == reqId) {
                if (o.has("error"))
                    fail(method + ": " + o.getJSONObject("error").getString("message") + "\n" + o.getJSONObject("error").getString("detail"));
                Object r = o.get("result");
                return r instanceof JSONObject ? (JSONObject) r : new JSONObject().put("value", r);
            }
        }
        fail("no response for " + method);
        return null;
    }

    private static JSONObject p(Object... kv) {
        JSONObject o = new JSONObject();
        for (int i = 0; i < kv.length; i += 2)
            o.put((String) kv[i], kv[i + 1]);
        return o;
    }

    /**
     * Auto save sends "ifUnchanged": a file changed or deleted by another program is not
     * overwritten. A manual save still overwrites it. No temporary file stays behind.
     */
    public void testAutoSaveKeepsExternalChanges() throws Exception {
        File dir = Files.createTempDirectory("dn-autosave").toFile();
        File file = new File(dir, "a.dig");
        int doc = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", doc, "name", "And", "x", 100, "y", 100));
        call("doc.save", p("docId", doc, "path", file.getPath()));

        call("doc.insertElement", p("docId", doc, "name", "Or", "x", 200, "y", 100));
        JSONObject s = call("doc.save", p("docId", doc, "path", file.getPath(), "ifUnchanged", true));
        assertFalse(s.getBoolean("modified"));

        Files.writeString(file.toPath(), "changed by another program");
        assertTrue(file.setLastModified(file.lastModified() + 5000));
        call("doc.insertElement", p("docId", doc, "name", "Not", "x", 300, "y", 100));
        s = call("doc.save", p("docId", doc, "path", file.getPath(), "ifUnchanged", true));
        assertTrue(s.optBoolean("conflict"));
        assertEquals("changed by another program", Files.readString(file.toPath()));

        assertTrue(file.delete());
        assertTrue(call("doc.save", p("docId", doc, "path", file.getPath(), "ifUnchanged", true)).optBoolean("conflict"));
        assertFalse(file.exists());

        s = call("doc.save", p("docId", doc, "path", file.getPath()));
        assertFalse(s.getBoolean("modified"));
        assertTrue(Files.readString(file.toPath()).contains("<circuit>"));
        assertEquals(1, dir.listFiles().length);
    }

    /** State machines follow the same rule as circuits. */
    public void testAutoSaveKeepsExternalChangesOfStateMachines() throws Exception {
        File file = new File(Files.createTempDirectory("dn-autosave").toFile(), "a.fsm");
        int fsm = call("fsm.new", p()).getInt("fsmId");
        call("fsm.edit", p("fsmId", fsm, "op", "addState", "x", 0, "y", 0));
        call("fsm.save", p("fsmId", fsm, "path", file.getPath()));

        Files.writeString(file.toPath(), "changed by another program");
        call("fsm.edit", p("fsmId", fsm, "op", "addState", "x", 100, "y", 0));
        assertTrue(call("fsm.save", p("fsmId", fsm, "path", file.getPath(), "ifUnchanged", true)).optBoolean("conflict"));
        assertEquals("changed by another program", Files.readString(file.toPath()));

        assertFalse(call("fsm.save", p("fsmId", fsm, "path", file.getPath())).getBoolean("modified"));
        assertTrue(Files.readString(file.toPath()).contains("<fsm>"));
    }

    /** Saving a subcircuit does not reset a running simulation in another tab; the tab updates after it stops. */
    public void testSaveKeepsOtherSimulationRunning() throws Exception {
        File dir = Files.createTempDirectory("dn-autosave").toFile();
        int a = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", a, "name", "In", "x", 0, "y", 0));
        call("doc.save", p("docId", a, "path", new File(dir, "a.dig").getPath()));
        call("sim.start", p("docId", a));
        int b = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", b, "name", "Out", "x", 0, "y", 0));

        call("doc.save", p("docId", b, "path", new File(dir, "b.dig").getPath()));
        assertFalse(out.toString(StandardCharsets.UTF_8).contains("\"doc.changed\""));
        assertTrue(call("sim.stop", p("docId", a)).has("elements"));
    }

    /** After auto save the opened version is still reachable, and undo brings the changes back. */
    public void testRevertToOpenedVersion() throws Exception {
        File file = new File(Files.createTempDirectory("dn-revert").toFile(), "a.dig");
        int a = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", a, "name", "And", "x", 100, "y", 100));
        call("doc.save", p("docId", a, "path", file.getPath()));
        call("doc.close", p("docId", a));

        JSONObject s = call("doc.open", p("path", file.getPath()));
        int doc = s.getInt("docId");
        assertFalse(s.getBoolean("canRevert"));
        call("doc.insertElement", p("docId", doc, "name", "Or", "x", 200, "y", 100));
        s = call("doc.save", p("docId", doc, "path", file.getPath(), "ifUnchanged", true));
        assertTrue(s.getBoolean("canRevert"));
        assertEquals(2, s.getJSONArray("elements").length());

        s = call("doc.revert", p("docId", doc, "label", "Zurück"));
        assertEquals(1, s.getJSONArray("elements").length());
        assertEquals("And", s.getJSONArray("elements").getJSONObject(0).getString("name"));
        assertTrue(s.getBoolean("modified"));
        assertEquals("Zurück", s.getString("undoLabel"));

        s = call("doc.undo", p("docId", doc));
        assertEquals(2, s.getJSONArray("elements").length());
        s = call("doc.redo", p("docId", doc));
        assertEquals(1, s.getJSONArray("elements").length());

        int fresh = call("doc.new", p()).getInt("docId");
        assertFalse(call("doc.insertElement", p("docId", fresh, "name", "And", "x", 0, "y", 0)).getBoolean("canRevert"));
    }

    public void testRevertStateMachineToOpenedVersion() throws Exception {
        File file = new File(Files.createTempDirectory("dn-revert").toFile(), "a.fsm");
        int m = call("fsm.new", p()).getInt("fsmId");
        call("fsm.edit", p("fsmId", m, "op", "addState", "x", 0, "y", 0));
        call("fsm.save", p("fsmId", m, "path", file.getPath()));

        JSONObject s = call("fsm.open", p("path", file.getPath()));
        int fsm = s.getInt("fsmId");
        assertFalse(s.getBoolean("canRevert"));
        call("fsm.edit", p("fsmId", fsm, "op", "addState", "x", 100, "y", 0));
        s = call("fsm.save", p("fsmId", fsm, "path", file.getPath(), "ifUnchanged", true));
        assertTrue(s.getBoolean("canRevert"));
        assertEquals(2, s.getJSONArray("states").length());

        s = call("fsm.revert", p("fsmId", fsm));
        assertEquals(1, s.getJSONArray("states").length());
        assertTrue(s.getBoolean("modified"));
        assertEquals(2, call("fsm.undo", p("fsmId", fsm)).getJSONArray("states").length());
    }

    public void testEditUndoSave() throws Exception {
        JSONObject s = call("doc.new", p());
        int doc = s.getInt("docId");
        assertEquals(0, s.getJSONArray("elements").length());

        s = call("doc.insertElement", p("docId", doc, "name", "And", "x", 100, "y", 100));
        assertEquals(1, s.getJSONArray("elements").length());
        assertTrue(s.getBoolean("canUndo"));
        JSONObject and = s.getJSONArray("elements").getJSONObject(0);
        assertEquals(100, and.getInt("x"));
        assertTrue(and.has("svg"));
        assertTrue(and.getString("svg").contains("var(--dig-main)"));

        s = call("doc.insertElement", p("docId", doc, "name", "In", "x", 0, "y", 100));
        s = call("doc.insertWires", p("docId", doc, "points", new JSONArray("[[0,100],[100,100]]")));
        assertEquals(1, s.getJSONArray("wires").length());

        // moving the And gate drags the connected wire end along
        s = call("doc.move", p("docId", doc, "elements", new JSONArray("[0]"), "dx", 40, "dy", 0));
        assertEquals(140, s.getJSONArray("elements").getJSONObject(0).getInt("x"));
        JSONObject w = s.getJSONArray("wires").getJSONObject(0);
        assertEquals(140, Math.max(w.getInt("x1"), w.getInt("x2")));

        s = call("doc.undo", p("docId", doc));
        assertEquals(100, s.getJSONArray("elements").getJSONObject(0).getInt("x"));
        s = call("doc.redo", p("docId", doc));
        assertEquals(140, s.getJSONArray("elements").getJSONObject(0).getInt("x"));

        s = call("doc.setAttrs", p("docId", doc, "element", 0, "values", p("Inputs", 3)));
        assertEquals(3, s.getJSONArray("elements").getJSONObject(0).getJSONArray("pins").length() - 1);

        JSONObject attrs = call("doc.attrs", p("docId", doc, "element", 0));
        assertTrue(attrs.getJSONArray("attrs").length() > 2);

        File f = File.createTempFile("next", ".dig");
        s = call("doc.save", p("docId", doc, "path", f.getPath()));
        assertFalse(s.getBoolean("modified"));
        Circuit c = Circuit.loadCircuit(f, new ShapeFactory(new ElementLibrary()));
        assertEquals(2, c.getElements().size());
        assertEquals(1, c.getWires().size());

        s = call("doc.delete", p("docId", doc, "elements", new JSONArray("[0,1]"), "wires", new JSONArray("[0]")));
        assertEquals(0, s.getJSONArray("elements").length());
        assertTrue(s.getBoolean("modified"));
        f.delete();
    }

    public void testCopyPasteUsesDigitalClipboardFormat() {
        int doc = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", doc, "name", "Or", "x", 0, "y", 0));
        String text = call("doc.copy", p("docId", doc, "elements", new JSONArray("[0]"))).getString("text");
        assertTrue(text.contains("<visualElement>"));
        JSONObject s = call("doc.paste", p("docId", doc, "text", text, "dx", 200, "dy", 0));
        assertEquals(2, s.getJSONArray("elements").length());
        assertEquals(200, s.getJSONArray("elements").getJSONObject(1).getInt("x"));
    }

    public void testSimulationAndTests() throws Exception {
        JSONObject s = call("doc.open", p("path", findAnyWithTests().getPath()));
        int doc = s.getInt("docId");
        JSONObject frame = call("sim.start", p("docId", doc));
        assertTrue(frame.has("running"));
        call("sim.stop", p("docId", doc));
        JSONObject tests = call("test.run", p("docId", doc));
        JSONArray cases = tests.getJSONArray("cases");
        assertTrue(cases.length() > 0);
        for (int i = 0; i < cases.length(); i++)
            assertTrue(cases.getJSONObject(i).getString("name"), cases.getJSONObject(i).getBoolean("passed"));
    }

    public void testAnalysis() throws Exception {
        int doc = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", doc, "name", "In", "x", 0, "y", 0, "attrs", p("Label", "A")));
        call("doc.insertElement", p("docId", doc, "name", "In", "x", 0, "y", 40, "attrs", p("Label", "B")));
        call("doc.insertElement", p("docId", doc, "name", "And", "x", 100, "y", 0));
        call("doc.insertElement", p("docId", doc, "name", "Out", "x", 200, "y", 20, "attrs", p("Label", "Y")));
        call("doc.insertWires", p("docId", doc, "points", new JSONArray("[[0,0],[100,0]]")));
        call("doc.insertWires", p("docId", doc, "points", new JSONArray("[[0,40],[100,40]]")));
        call("doc.insertWires", p("docId", doc, "points", new JSONArray("[[160,20],[200,20]]")));
        JSONObject a = call("analyse.run", p("docId", doc));
        assertEquals(4, a.getJSONArray("rows").length());
        assertEquals("Y", a.getJSONArray("outputs").getString(0));
        assertEquals(1, a.getJSONArray("expressions").length());
        assertEquals(1, a.getJSONArray("kmaps").length());
        JSONObject created = call("analyse.createCircuit", p("docId", doc, "mode", "nand"));
        assertTrue(created.getJSONArray("elements").length() > 0);
        assertTrue(created.getBoolean("modified"));
    }

    public void testClickTogglesInput() {
        int doc = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", doc, "name", "In", "x", 0, "y", 0));
        call("doc.insertElement", p("docId", doc, "name", "Out", "x", 100, "y", 0));
        call("doc.insertWires", p("docId", doc, "points", new JSONArray("[[0,0],[100,0]]")));
        JSONObject f = call("sim.start", p("docId", doc));
        JSONObject in = f.getJSONArray("elements").getJSONObject(0);
        assertTrue(in.optBoolean("interactive"));
        JSONArray box = in.getJSONArray("box");
        int x = (box.getInt(0) + box.getInt(2)) / 2;
        int y = (box.getInt(1) + box.getInt(3)) / 2;
        call("sim.mouse", p("docId", doc, "type", "press", "x", x, "y", y));
        call("sim.mouse", p("docId", doc, "type", "release", "x", x, "y", y));
        call("sim.mouse", p("docId", doc, "type", "click", "x", x, "y", y));
        JSONObject f2 = call("sim.step", p("docId", doc));
        String all = f2.toString();
        assertTrue(all, all.contains("wire-high"));
        call("sim.stop", p("docId", doc));
    }

    public void testTerminalOutputReachesInterface() {
        int doc = call("doc.new", p()).getInt("docId");
        JSONObject s = call("doc.insertElement", p("docId", doc, "name", "Terminal", "x", 400, "y", 0));
        JSONArray pins = s.getJSONArray("elements").getJSONObject(0).getJSONArray("pins");
        // one input per terminal pin: D (7 bit), C, en
        for (int i = 0; i < pins.length(); i++) {
            JSONArray pin = pins.getJSONArray(i);
            int x = pin.getInt(0) - 100;
            int y = pin.getInt(1);
            JSONObject attrs = p("Label", pin.getString(3));
            if (i == 0)
                attrs.put("Bits", 7);
            call("doc.insertElement", p("docId", doc, "name", "In", "x", x, "y", y, "attrs", attrs));
            call("doc.insertWires", p("docId", doc, "points", new JSONArray().put(new JSONArray().put(x).put(y)).put(new JSONArray().put(pin.getInt(0)).put(y))));
        }
        JSONObject f = call("sim.start", p("docId", doc));
        assertTrue(f.toString(), f.has("io"));
        call("sim.setValue", p("docId", doc, "element", 1, "value", "65"));
        call("sim.setValue", p("docId", doc, "element", 3, "value", "1"));
        call("sim.setValue", p("docId", doc, "element", 2, "value", "1"));
        JSONObject f2 = call("sim.step", p("docId", doc));
        String io = f2.getJSONArray("io").toString();
        assertTrue(io, io.contains("\"text\":\"A\""));
        call("sim.stop", p("docId", doc));
    }

    public void testTruthTableEditingAndExpressions() {
        JSONObject t = call("table.new", p("inputs", 2, "outputs", 1));
        int id = t.getInt("tableId");
        assertEquals(4, t.getJSONArray("rows").length());
        t = call("table.set", p("tableId", id, "row", 3, "output", 0, "value", "1"));
        assertEquals("1", t.getJSONArray("rows").getJSONArray(3).getString(2));
        assertTrue(t.getJSONArray("expressions").getJSONObject(0).getString("expr").contains("A"));
        t = call("table.addInput", p("tableId", id));
        assertEquals(8, t.getJSONArray("rows").length());
        t = call("table.rename", p("tableId", id, "column", 3, "name", "Q"));
        assertEquals("Q", t.getJSONArray("outputs").getString(0));
        JSONObject doc = call("table.createCircuit", p("tableId", id, "mode", "nand"));
        assertTrue(doc.getJSONArray("elements").length() > 0);

        JSONObject c = call("expr.createCircuit", p("text", "Y = A B + !C"));
        boolean hasY = false;
        for (int i = 0; i < c.getJSONArray("elements").length(); i++)
            hasY |= "Y".equals(c.getJSONArray("elements").getJSONObject(i).optString("label"));
        assertTrue(hasY);
    }

    public void testSpecialEditFunctions() {
        int doc = call("doc.new", p()).getInt("docId");
        call("doc.insertElement", p("docId", doc, "name", "In", "x", 0, "y", 0));
        call("doc.insertElement", p("docId", doc, "name", "In", "x", 0, "y", 100));
        call("doc.insertElement", p("docId", doc, "name", "Out", "x", 200, "y", 0));
        JSONObject s = call("edit.labelPins", p("docId", doc));
        assertEquals("A", s.getJSONArray("elements").getJSONObject(0).getString("label"));
        assertEquals("Y", s.getJSONArray("elements").getJSONObject(2).getString("label"));
        s = call("edit.prefix", p("docId", doc, "prefix", "x_", "add", true));
        assertEquals("x_B", s.getJSONArray("elements").getJSONObject(1).getString("label"));
        call("edit.prefix", p("docId", doc, "add", false));
        JSONArray names = call("edit.order", p("docId", doc, "kind", "inputs")).getJSONArray("names");
        assertEquals("_A", names.getString(0));
        s = call("edit.setOrder", p("docId", doc, "kind", "inputs", "names", new JSONArray("[\"_B\",\"_A\"]")));
        assertEquals("_B", s.getJSONArray("elements").getJSONObject(0).getString("label"));
        String supply = call("edit.powerSupply", p("docId", doc)).getString("text");
        assertTrue(supply.contains("PowerSupply"));
        call("edit.setPinNumber", p("docId", doc, "element", 0, "pin", "3"));
        s = call("edit.removePinNumbers", p("docId", doc));
        assertTrue(s.getBoolean("canUndo"));
    }

    public void testLedMatrixReachesDisplayPanel() {
        int doc = call("doc.new", p()).getInt("docId");
        JSONObject s = call("doc.insertElement", p("docId", doc, "name", "LedMatrix", "x", 400, "y", 0));
        JSONArray pins = s.getJSONArray("elements").getJSONObject(0).getJSONArray("pins");
        for (int i = 0; i < pins.length(); i++) {
            JSONArray pin = pins.getJSONArray(i);
            int x = pin.getInt(0) - 100;
            int y = pin.getInt(1);
            call("doc.insertElement", p("docId", doc, "name", "In", "x", x, "y", y, "attrs", p("Bits", i == 0 ? 8 : 3)));
            call("doc.insertWires", p("docId", doc, "points", new JSONArray().put(new JSONArray().put(x).put(y)).put(new JSONArray().put(pin.getInt(0)).put(y))));
        }
        JSONObject f = call("sim.start", p("docId", doc));
        assertTrue(f.toString(), f.has("displays"));
        call("sim.setValue", p("docId", doc, "element", 1, "value", "255"));
        JSONObject f2 = call("sim.step", p("docId", doc));
        assertTrue(f2.toString(), f2.has("displays"));
        String d = f2.getJSONArray("displays").toString();
        assertTrue(d, d.contains("\"ff\""));
        call("sim.stop", p("docId", doc));
    }

    public void testZipViewsAndFolderTests() throws Exception {
        File f = findAnyWithTests();
        int doc = call("doc.open", p("path", f.getPath())).getInt("docId");
        File zip = File.createTempFile("next", ".zip");
        call("export.zip", p("docId", doc, "path", zip.getPath()));
        assertTrue(zip.length() > 100);
        zip.delete();

        call("view.set", p("docId", doc, "index", 3, "scale", 2.0, "x", 10, "y", 20));
        JSONArray views = call("view.get", p("docId", doc)).getJSONArray("views");
        assertEquals(2.0, views.getJSONObject(3).getDouble("scale"), 1e-9);
        assertTrue(views.isNull(4));

        File dir = new File(Resources.getRoot(), "dig/test/vhdl");
        JSONArray files = call("test.folder", p("folder", dir.getPath())).getJSONArray("files");
        assertTrue(files.length() > 0);
    }

    /**
     * A net without wires: the pins of a tunnel and an output touch directly.
     * Nets inside embedded circuits keep no wires either.
     */
    public void testSimErrorOnNetWithoutWires() throws Exception {
        File f = File.createTempFile("next", ".dig");
        Files.writeString(f.toPath(), "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<circuit><version>2</version><attributes/><visualElements>"
                + "<visualElement><elementName>Tunnel</elementName><elementAttributes><entry><string>NetName</string><string>x</string></entry></elementAttributes><pos x=\"0\" y=\"0\"/></visualElement>"
                + "<visualElement><elementName>Out</elementName><elementAttributes><entry><string>Label</string><string>Y</string></entry></elementAttributes><pos x=\"0\" y=\"0\"/></visualElement>"
                + "</visualElements><wires/><measurementOrdering/></circuit>");
        int doc = call("doc.open", p("path", f.getPath())).getInt("docId");
        JSONObject r = call("sim.start", p("docId", doc));
        assertTrue(r.toString(), r.getString("error").contains("x"));
        assertEquals(0, r.getJSONArray("errorWires").length());
        f.delete();
    }

    public void testStateMachine() throws Exception {
        JSONObject f = call("fsm.new", p());
        int id = f.getInt("fsmId");
        call("fsm.edit", p("fsmId", id, "op", "addState", "x", 0, "y", 0));
        f = call("fsm.edit", p("fsmId", id, "op", "addState", "x", 300, "y", 0));
        assertEquals(2, f.getJSONArray("states").length());
        assertTrue(f.getJSONArray("states").getJSONObject(0).getBoolean("initial"));
        call("fsm.edit", p("fsmId", id, "op", "addTransition", "from", 0, "to", 1, "condition", "A"));
        f = call("fsm.edit", p("fsmId", id, "op", "addTransition", "from", 1, "to", 0, "condition", "!A"));
        assertEquals(2, f.getJSONArray("transitions").length());
        f = call("fsm.edit", p("fsmId", id, "op", "updateState", "index", 1, "values", "Y=1"));
        assertEquals("Y=1", f.getJSONArray("states").getJSONObject(1).getString("values"));
        f = call("fsm.undo", p("fsmId", id));
        assertEquals("", f.getJSONArray("states").getJSONObject(1).getString("values"));
        call("fsm.redo", p("fsmId", id));
        JSONObject table = call("fsm.table", p("fsmId", id));
        assertTrue(table.getJSONArray("outputs").toString().contains("Y"));
        File file = File.createTempFile("next", ".fsm");
        f = call("fsm.save", p("fsmId", id, "path", file.getPath()));
        assertFalse(f.getBoolean("modified"));
        // an edit marks the machine as changed; undo back to the saved state makes it clean again
        f = call("fsm.edit", p("fsmId", id, "op", "updateState", "index", 1, "values", "Y=0"));
        assertTrue(f.getBoolean("modified"));
        f = call("fsm.undo", p("fsmId", id));
        assertFalse(f.getBoolean("modified"));
        f = call("fsm.redo", p("fsmId", id));
        assertTrue(f.getBoolean("modified"));
        JSONObject again = call("fsm.open", p("path", file.getPath()));
        assertFalse(again.getBoolean("modified"));
        assertEquals(2, again.getJSONArray("transitions").length());
        file.delete();
    }

    private static File findAnyWithTests() throws Exception {
        File dir = new File(Resources.getRoot(), "dig/test");
        File[] files = dir.listFiles((d, n) -> n.endsWith(".dig"));
        assertNotNull(files);
        // The directory order differs between systems; sort it so every run uses the same file.
        Arrays.sort(files);
        for (File f : files) {
            String text = new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
            // A file with a data file path from another computer cannot be exported as a zip.
            if (text.contains("<elementName>Testcase</elementName>") && !text.contains("<elementName>" + "Clock")
                    && !text.contains("lastDataFile"))
                return f;
        }
        fail("no test file found");
        return null;
    }
}
