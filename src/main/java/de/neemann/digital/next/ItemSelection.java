/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.Movable;
import de.neemann.digital.draw.elements.Pin;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.elements.Wire;
import de.neemann.digital.draw.graphics.Vector;
import org.json.JSONArray;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;

/**
 * A set of selected elements and wires, stored as indices.
 * Indices stay valid when the undo manager replays a modification on a copy of the circuit.
 */
public final class ItemSelection {
    private final int[] elements;
    private final int[] wires;

    /**
     * Creates a new selection
     *
     * @param elements the element indices
     * @param wires    the wire indices
     */
    public ItemSelection(int[] elements, int[] wires) {
        this.elements = elements.clone();
        this.wires = wires.clone();
        Arrays.sort(this.elements);
        Arrays.sort(this.wires);
    }

    /**
     * Creates a selection from JSON arrays
     *
     * @param elements the element indices, may be null
     * @param wires    the wire indices, may be null
     * @return the selection
     */
    public static ItemSelection fromJson(JSONArray elements, JSONArray wires) {
        return new ItemSelection(toInts(elements), toInts(wires));
    }

    private static int[] toInts(JSONArray arr) {
        if (arr == null)
            return new int[0];
        int[] r = new int[arr.length()];
        for (int i = 0; i < r.length; i++)
            r[i] = arr.getInt(i);
        return r;
    }

    /**
     * @return true if nothing is selected
     */
    public boolean isEmpty() {
        return elements.length == 0 && wires.length == 0;
    }

    /**
     * @param circuit the circuit
     * @return the selected elements
     */
    public ArrayList<VisualElement> getElements(Circuit circuit) {
        ArrayList<VisualElement> list = new ArrayList<>();
        ArrayList<VisualElement> all = circuit.getElements();
        for (int i : elements)
            if (i >= 0 && i < all.size())
                list.add(all.get(i));
        return list;
    }

    /**
     * @param circuit the circuit
     * @return the selected wires
     */
    public ArrayList<Wire> getWires(Circuit circuit) {
        ArrayList<Wire> list = new ArrayList<>();
        ArrayList<Wire> all = circuit.getWires();
        for (int i : wires)
            if (i >= 0 && i < all.size())
                list.add(all.get(i));
        return list;
    }

    /**
     * Collects everything that moves with this selection.
     * Wires that are not selected but touch a moved pin or a moved wire end
     * follow with that end, so connections stay intact.
     *
     * @param circuit the circuit
     * @return the movables
     */
    public ArrayList<Movable> getMovables(Circuit circuit) {
        ArrayList<Movable> m = new ArrayList<>();
        HashSet<Vector> anchors = new HashSet<>();
        for (VisualElement ve : getElements(circuit)) {
            m.add(ve);
            for (Pin p : ve.getPins())
                anchors.add(p.getPos());
        }
        ArrayList<Wire> selWires = getWires(circuit);
        for (Wire w : selWires) {
            m.add(w.getMovableP1());
            m.add(w.getMovableP2());
            anchors.add(w.p1);
            anchors.add(w.p2);
        }
        for (Wire w : circuit.getWires()) {
            if (selWires.contains(w))
                continue;
            if (anchors.contains(w.p1))
                m.add(w.getMovableP1());
            if (anchors.contains(w.p2))
                m.add(w.getMovableP2());
        }
        return m;
    }

    /**
     * Deletes the selected items from the circuit
     *
     * @param circuit the circuit
     */
    public void delete(Circuit circuit) {
        ArrayList<VisualElement> el = getElements(circuit);
        ArrayList<Wire> wi = getWires(circuit);
        circuit.getElements().removeAll(el);
        circuit.getWires().removeAll(wi);
        circuit.elementsMoved();
    }
}
