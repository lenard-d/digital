/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.core.SyncAccess;
import de.neemann.digital.core.element.Keys;
import de.neemann.digital.core.element.PinDescription;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.Pin;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.elements.Wire;
import de.neemann.digital.draw.graphics.GraphicMinMax;
import de.neemann.digital.draw.graphics.GraphicSVGFragment;
import de.neemann.digital.draw.graphics.Style;
import de.neemann.digital.draw.library.ElementTypeDescriptionCustom;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;

/**
 * Renders a circuit into a JSON snapshot for the user interface.
 * Element and wire graphics are SVG fragments. Each fragment has a content key.
 * A fragment is sent only once per key; the user interface caches it.
 */
public final class SnapshotRenderer {
    /** Radius of the pin markers, as in VisualElement. */
    private static final int PIN_MARK = 2;
    private final HashSet<String> sentKeys = new HashSet<>();
    private final GraphicSVGFragment gr = new GraphicSVGFragment();

    /**
     * Forget which fragments were sent. The next snapshot contains all fragments.
     */
    public void reset() {
        sentKeys.clear();
    }

    /**
     * Renders the elements and wires
     *
     * @param doc         the document
     * @param circuit     the circuit to render, may differ from the document circuit while a generic circuit runs
     * @param sync        access to the running model
     * @param highlighted items to draw in error color
     * @return the JSON object with "elements" and "wires"
     */
    public JSONObject render(DocumentSession doc, Circuit circuit, SyncAccess sync, Collection<Object> highlighted) {
        if (highlighted == null)
            highlighted = Collections.emptySet();
        circuit.prepareDrawing(sync);
        JSONArray elements = new JSONArray();
        for (VisualElement ve : circuit.getElements())
            elements.put(renderElement(doc, ve, highlighted.contains(ve)));
        JSONArray wires = new JSONArray();
        for (Wire w : circuit.getWires())
            wires.put(renderWire(w, highlighted.contains(w)));
        JSONObject o = new JSONObject();
        o.put("elements", elements);
        o.put("wires", wires);
        return o;
    }

    private JSONObject renderElement(DocumentSession doc, VisualElement ve, boolean error) {
        JSONObject e = new JSONObject();
        e.put("name", ve.getElementName());
        e.put("x", ve.getPos().x);
        e.put("y", ve.getPos().y);
        e.put("rot", ve.getRotate());
        GraphicMinMax mm = ve.getMinMax(false);
        GraphicMinMax mt = ve.getMinMax(true);
        e.put("box", box(mm));
        e.put("tbox", box(mt));
        String label = ve.getElementAttributes().getLabel();
        if (label != null && !label.isEmpty())
            e.put("label", label);
        if (Circuit.isHiddenInPresentationMode(ve))
            e.put("meta", true);
        if (ve.isInteractive())
            e.put("interactive", true);
        if (error)
            e.put("error", true);

        JSONArray pins = new JSONArray();
        for (Pin p : ve.getPins()) {
            JSONArray pa = new JSONArray();
            pa.put(p.getPos().x);
            pa.put(p.getPos().y);
            pa.put(p.getDirection() == PinDescription.Direction.input ? 0 : p.getDirection() == PinDescription.Direction.output ? 1 : 2);
            pa.put(p.getName());
            pins.put(pa);
        }
        e.put("pins", pins);

        try {
            if (doc != null && doc.getLibrary().getElementType(ve.getElementName(), ve.getElementAttributes()) instanceof ElementTypeDescriptionCustom) {
                ElementTypeDescriptionCustom c = (ElementTypeDescriptionCustom) doc.getLibrary().getElementType(ve.getElementName(), ve.getElementAttributes());
                if (c.getFile() != null)
                    e.put("file", c.getFile().getPath());
            }
        } catch (Exception ex) {
            e.put("missing", true);
        }

        ve.drawTo(gr, null);
        putSvg(e, gr.take());
        return e;
    }

    private JSONObject renderWire(Wire w, boolean error) {
        JSONObject o = new JSONObject();
        o.put("x1", w.p1.x);
        o.put("y1", w.p1.y);
        o.put("x2", w.p2.x);
        o.put("y2", w.p2.y);
        w.drawTo(gr, error ? Style.ERROR : null);
        putSvg(o, gr.take());
        return o;
    }

    private void putSvg(JSONObject o, String svg) {
        String key = Integer.toHexString(svg.hashCode()) + Integer.toHexString(svg.length());
        o.put("k", key);
        if (sentKeys.add(key))
            o.put("svg", svg);
    }

    /**
     * Renders a single element for previews and icons. The SVG is always included.
     *
     * @param ve the element
     * @return the JSON object
     */
    public static JSONObject renderStandalone(VisualElement ve) {
        GraphicSVGFragment g = new GraphicSVGFragment();
        ve.drawTo(g, null);
        JSONObject e = new JSONObject();
        e.put("svg", g.take());
        e.put("box", box(ve.getMinMax(false)));
        e.put("tbox", box(ve.getMinMax(true)));
        e.put("x", ve.getPos().x);
        e.put("y", ve.getPos().y);
        e.put("rot", ve.getRotate());
        JSONArray pins = new JSONArray();
        for (Pin p : ve.getPins()) {
            JSONArray pa = new JSONArray();
            pa.put(p.getPos().x);
            pa.put(p.getPos().y);
            pa.put(p.getDirection() == PinDescription.Direction.input ? 0 : 1);
            pa.put(p.getName());
            pins.put(pa);
        }
        e.put("pins", pins);
        return e;
    }

    /**
     * Renders a shape at the origin, with pin markers. Used for the symbol preview of a circuit.
     *
     * @param shape the shape
     * @return the JSON object with svg, box and pins
     */
    public static JSONObject renderShape(de.neemann.digital.draw.shapes.Shape shape) {
        GraphicSVGFragment g = new GraphicSVGFragment();
        GraphicMinMax mm = new GraphicMinMax(true, null);
        shape.drawTo(g, null);
        shape.drawTo(mm, null);
        JSONArray pins = new JSONArray();
        for (Pin p : shape.getPins()) {
            g.drawCircle(p.getPos().add(-PIN_MARK, -PIN_MARK), p.getPos().add(PIN_MARK, PIN_MARK),
                    p.getDirection() == PinDescription.Direction.input ? Style.WIRE : Style.WIRE_OUT);
            mm.check(p.getPos());
            pins.put(new JSONArray().put(p.getPos().x).put(p.getPos().y).put(p.getDirection() == PinDescription.Direction.input ? 0 : 1).put(p.getName()));
        }
        return new JSONObject().put("svg", g.take()).put("box", box(mm)).put("tbox", box(mm)).put("pins", pins);
    }

    private static JSONArray box(GraphicMinMax mm) {
        JSONArray a = new JSONArray();
        if (mm.getMin() == null) {
            a.put(0).put(0).put(0).put(0);
        } else {
            a.put(mm.getMin().x).put(mm.getMin().y).put(mm.getMax().x).put(mm.getMax().y);
        }
        return a;
    }

    /**
     * Checks if the given circuit uses a key that marks it as generic
     *
     * @param c the circuit
     * @return true if generic
     */
    public static boolean isGeneric(Circuit c) {
        return c.getAttributes().get(Keys.IS_GENERIC);
    }
}
