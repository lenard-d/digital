/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import com.thoughtworks.xstream.XStream;
import com.thoughtworks.xstream.io.xml.PrettyPrintWriter;
import de.neemann.digital.core.element.ElementAttributes;
import de.neemann.digital.core.element.Key;
import de.neemann.digital.core.element.Keys;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.gui.ExportZipAction;
import de.neemann.digital.gui.components.TransformHolder;
import de.neemann.digital.gui.components.modification.ModifyCircuitAttributes;
import de.neemann.digital.testing.FolderTestRunner;
import de.neemann.digital.core.io.In;
import de.neemann.digital.core.io.InValue;
import de.neemann.digital.core.io.Out;
import de.neemann.digital.core.wiring.Clock;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.Movable;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.elements.Wire;
import de.neemann.digital.draw.graphics.Vector;
import de.neemann.digital.gui.components.LabelGenerator;
import de.neemann.digital.gui.components.modification.ModifyAttribute;
import de.neemann.digital.gui.components.modification.ModifyMeasurementOrdering;
import de.neemann.digital.lang.Lang;
import de.neemann.digital.core.io.PowerSupply;
import de.neemann.digital.undo.Modification;
import de.neemann.digital.undo.Modifications;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.io.StringWriter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import static de.neemann.digital.draw.shapes.GenericShape.SIZE;

/**
 * Digital's special edit functions (Edit menu and "Special" submenu), ported from
 * Main and CircuitComponent so they work without Swing.
 */
public final class EditTools {
    private EditTools() {
    }

    /**
     * Registers the request handlers
     *
     * @param sidecar  the sidecar
     * @param handlers the handler map
     */
    static void register(Sidecar sidecar, Map<String, Sidecar.Handler> handlers) {
        handlers.put("edit.labelPins", p -> {
            DocumentSession d = sidecar.editable(p);
            LabelGenerator in = new LabelGenerator('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H');
            LabelGenerator out = new LabelGenerator('Y', 'X', 'Z', 'U', 'V');
            Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get("menu_labelPins"));
            for (VisualElement ve : d.getCircuit().getElements()) {
                if (ve.equalsDescription(In.DESCRIPTION) && ve.getElementAttributes().getLabel().isEmpty())
                    b.add(new ModifyAttribute<>(ve, Keys.LABEL, in.createLabel()));
                else if (ve.equalsDescription(Out.DESCRIPTION) && ve.getElementAttributes().getLabel().isEmpty())
                    b.add(new ModifyAttribute<>(ve, Keys.LABEL, out.createLabel()));
            }
            d.modify(b.build());
            return sidecar.snapshot(d);
        });
        handlers.put("edit.prefix", p -> {
            DocumentSession d = sidecar.editable(p);
            String prefix = p.optString("prefix", "");
            boolean add = p.optBoolean("add", true);
            ItemSelection sel = ItemSelection.fromJson(p.optJSONArray("elements"), null);
            List<VisualElement> targets = sel.isEmpty() ? d.getCircuit().getElements() : sel.getElements(d.getCircuit());
            Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get(add ? "menu_addPrefix" : "menu_removePrefix"));
            for (VisualElement v : targets) {
                if (!v.equalsDescription(In.DESCRIPTION) && !v.equalsDescription(Out.DESCRIPTION))
                    continue;
                String l = v.getElementAttributes().getLabel();
                if (add && !prefix.isEmpty())
                    b.add(new ModifyAttribute<>(v, Keys.LABEL, prefix + l));
                else if (!add && l.length() > 1)
                    b.add(new ModifyAttribute<>(v, Keys.LABEL, l.substring(1)));
            }
            d.modify(b.build());
            return sidecar.snapshot(d);
        });
        handlers.put("edit.removePinNumbers", p -> {
            DocumentSession d = sidecar.editable(p);
            Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get("menu_removePinNumbers"));
            for (VisualElement v : d.getCircuit().getElements())
                if (isIo(v) && !v.getElementAttributes().get(Keys.PINNUMBER).isEmpty())
                    b.add(new ModifyAttribute<>(v, Keys.PINNUMBER, ""));
            d.modify(b.build());
            return sidecar.snapshot(d);
        });
        handlers.put("edit.setPinNumber", p -> {
            DocumentSession d = sidecar.editable(p);
            VisualElement v = d.getCircuit().getElements().get(p.getInt("element"));
            d.modify(new ModifyAttribute<>(v, Keys.PINNUMBER, p.getString("pin")));
            return sidecar.snapshot(d);
        });
        handlers.put("edit.restoreFuses", p -> {
            DocumentSession d = sidecar.editable(p);
            Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get("menu_restoreAllFuses"));
            for (VisualElement ve : d.getCircuit().getElements())
                if (d.getLibrary().isProgrammable(ve.getElementName()) && ve.getElementAttributes().get(Keys.BLOWN))
                    b.add(new ModifyAttribute<>(ve, Keys.BLOWN, false));
            d.modify(b.build());
            return sidecar.snapshot(d);
        });
        handlers.put("edit.powerSupply", p -> new JSONObject().put("text", powerSupply(sidecar.doc(p))));
        handlers.put("view.get", p -> {
            DocumentSession d = sidecar.doc(p);
            JSONArray views = new JSONArray();
            for (int i = 0; i <= 9; i++) {
                TransformHolder h = d.getCircuit().getAttributes().get(viewKey(i));
                java.awt.geom.AffineTransform t = h.createAffineTransform();
                views.put(h.isIdentity() ? JSONObject.NULL
                        : new JSONObject().put("scale", t.getScaleX()).put("x", t.getTranslateX()).put("y", t.getTranslateY()));
            }
            return new JSONObject().put("views", views);
        });
        handlers.put("view.set", p -> {
            DocumentSession d = sidecar.editable(p);
            java.awt.geom.AffineTransform t = new java.awt.geom.AffineTransform(p.getDouble("scale"), 0, 0, p.getDouble("scale"), p.getDouble("x"), p.getDouble("y"));
            ElementAttributes attr = new ElementAttributes(d.getCircuit().getAttributes());
            attr.set(viewKey(p.getInt("index")), new TransformHolder(t));
            d.modify(new ModifyCircuitAttributes(attr));
            return sidecar.snapshot(d);
        });
        handlers.put("export.zip", p -> {
            DocumentSession d = sidecar.doc(p);
            new ExportZipAction(null).export(new java.io.File(p.getString("path")), d.getCircuit(), d.getLibrary());
            return null;
        });
        handlers.put("test.folder", p -> {
            FolderTestRunner r = new FolderTestRunner(new java.io.File(p.getString("folder")));
            ElementLibrary lib = new ElementLibrary();
            r.startTests((f, row) -> { }, new ShapeFactory(lib), lib);
            r.waitUntilFinished();
            JSONArray files = new JSONArray();
            for (FolderTestRunner.FileToTest f : r.getFiles())
                files.put(new JSONObject().put("name", f.getName()).put("path", f.getFile().getPath())
                        .put("status", f.getStatus().name()).put("message", f.getMessage() == null ? "" : f.getMessage()));
            return new JSONObject().put("files", files);
        });
        handlers.put("edit.order", p -> {
            DocumentSession d = sidecar.doc(p);
            String kind = p.getString("kind");
            JSONArray names = new JSONArray();
            if (kind.equals("measurements")) {
                for (String n : measurementNames(d))
                    names.put(n);
            } else
                for (VisualElement v : d.getCircuit().getElements())
                    if (accepts(kind, v) && !v.getElementAttributes().getLabel().isEmpty())
                        names.put(v.getElementAttributes().getLabel());
            return new JSONObject().put("names", names);
        });
        handlers.put("edit.setOrder", p -> {
            DocumentSession d = sidecar.editable(p);
            String kind = p.getString("kind");
            JSONArray arr = p.getJSONArray("names");
            ArrayList<String> names = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++)
                names.add(arr.getString(i));
            if (kind.equals("measurements"))
                d.modify(new ModifyMeasurementOrdering(names));
            else
                d.modify(new Reorder(kind, names, Lang.get(kind.equals("inputs") ? "menu_orderInputs" : "menu_orderOutputs")));
            return sidecar.snapshot(d);
        });
    }

    /** Digital stores up to ten views of a circuit in the attributes "view0" … "view9". */
    private static Key<TransformHolder> viewKey(int i) {
        return new Key<>("view" + i, TransformHolder::new);
    }

    private static boolean isIo(VisualElement v) {
        return v.equalsDescription(In.DESCRIPTION) || v.equalsDescription(Clock.DESCRIPTION) || v.equalsDescription(Out.DESCRIPTION);
    }

    private static boolean accepts(String kind, VisualElement v) {
        if (kind.equals("inputs"))
            return v.equalsDescription(In.DESCRIPTION) || v.equalsDescription(Clock.DESCRIPTION);
        return v.equalsDescription(Out.DESCRIPTION);
    }

    /**
     * Names of all measured signals in their current order: the stored ordering first,
     * then all other labeled inputs, outputs and probes.
     */
    private static List<String> measurementNames(DocumentSession d) {
        ArrayList<String> names = new ArrayList<>(d.getCircuit().getMeasurementOrdering());
        for (VisualElement v : d.getCircuit().getElements()) {
            String l = v.getElementAttributes().getLabel();
            if (!l.isEmpty() && (isIo(v) || v.getElementName().equals("Probe")) && !names.contains(l))
                names.add(l);
        }
        return names;
    }

    /**
     * Puts the labeled inputs (or outputs) into the given order. The elements keep
     * the list slots they occupy now; only their order within these slots changes.
     * The order of the elements in the file defines the order of the pins of the circuit
     * when it is used as a part.
     */
    private static final class Reorder implements Modification<Circuit> {
        private final String kind;
        private final List<String> names;
        private final String label;

        private Reorder(String kind, List<String> names, String label) {
            this.kind = kind;
            this.names = names;
            this.label = label;
        }

        @Override
        public void modify(Circuit circuit) {
            ArrayList<VisualElement> elements = circuit.getElements();
            ArrayList<Integer> slots = new ArrayList<>();
            ArrayList<VisualElement> found = new ArrayList<>();
            for (int i = 0; i < elements.size(); i++) {
                VisualElement v = elements.get(i);
                if (accepts(kind, v) && !v.getElementAttributes().getLabel().isEmpty()) {
                    slots.add(i);
                    found.add(v);
                }
            }
            ArrayList<VisualElement> ordered = new ArrayList<>();
            for (String n : names)
                for (VisualElement v : found)
                    if (v.getElementAttributes().getLabel().equals(n) && !ordered.contains(v))
                        ordered.add(v);
            for (VisualElement v : found)
                if (!ordered.contains(v))
                    ordered.add(v);
            for (int i = 0; i < slots.size(); i++)
                elements.set(slots.get(i), ordered.get(i));
        }

        @Override
        public String toString() {
            return label;
        }
    }

    /**
     * Creates the power supply parts as clipboard text, like Digital's "Add power supply".
     */
    private static String powerSupply(DocumentSession d) throws IOException {
        int maxNum = 0;
        HashSet<Integer> pinsUsed = new HashSet<>();
        for (VisualElement v : d.getCircuit().getElements())
            if (v.equalsDescription(In.DESCRIPTION) || v.equalsDescription(Out.DESCRIPTION)) {
                int pin = v.getElementAttributes().getIntPinNumber();
                maxNum = Math.max(maxNum, pin);
                pinsUsed.add(pin);
            }
        int vccPin = 0;
        int gndPin = 0;
        if ((maxNum & 1) != 0) {
            maxNum++;
            vccPin = maxNum;
            gndPin = maxNum / 2;
        }
        if (pinsUsed.contains(gndPin) || pinsUsed.contains(vccPin)) {
            gndPin = 0;
            vccPin = 0;
        }
        ArrayList<Movable> list = new ArrayList<>();
        list.add(new VisualElement(PowerSupply.DESCRIPTION.getName()).setShapeFactory(d.getShapeFactory()).setPos(new Vector(SIZE * 2, 0)));
        VisualElement vcc = new VisualElement(In.DESCRIPTION.getName()).setShapeFactory(d.getShapeFactory())
                .setAttribute(Keys.LABEL, "VCC").setAttribute(Keys.INPUT_DEFAULT, new InValue(1)).setPos(new Vector(0, 0));
        if (vccPin > 0)
            vcc.setAttribute(Keys.PINNUMBER, Integer.toString(vccPin));
        list.add(vcc);
        VisualElement gnd = new VisualElement(In.DESCRIPTION.getName()).setShapeFactory(d.getShapeFactory())
                .setAttribute(Keys.LABEL, "GND").setPos(new Vector(0, SIZE * 2));
        if (gndPin > 0)
            gnd.setAttribute(Keys.PINNUMBER, Integer.toString(gndPin));
        list.add(gnd);
        list.add(new Wire(new Vector(0, 0), new Vector(SIZE * 2, 0)));
        list.add(new Wire(new Vector(0, SIZE * 2), new Vector(SIZE, SIZE * 2)));
        list.add(new Wire(new Vector(SIZE, SIZE * 2), new Vector(SIZE, SIZE)));
        list.add(new Wire(new Vector(SIZE, SIZE), new Vector(SIZE * 2, SIZE)));
        return toClipboard(list);
    }

    /**
     * Writes items in Digital's clipboard format
     *
     * @param list the items
     * @return the text
     * @throws IOException IOException
     */
    static String toClipboard(List<Movable> list) throws IOException {
        XStream xStream = Circuit.getxStream();
        try (StringWriter out = new StringWriter()) {
            out.write("<?xml version=\"1.0\" encoding=\"utf-8\"?>\n");
            xStream.marshal(new ArrayList<>(list), new PrettyPrintWriter(out));
            return out.toString();
        }
    }
}
