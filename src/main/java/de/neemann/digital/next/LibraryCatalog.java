/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.core.element.ElementAttributes;
import de.neemann.digital.core.element.ElementTypeDescription;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.library.LibraryNode;
import de.neemann.digital.draw.shapes.ShapeFactory;
import de.neemann.digital.lang.Lang;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Describes the element library as a tree for the component palette.
 */
public final class LibraryCatalog {

    private LibraryCatalog() {
    }

    /**
     * Creates the tree of the library
     *
     * @param library      the library
     * @param shapeFactory the shape factory used to draw the icons
     * @return the root node
     */
    public static JSONObject tree(ElementLibrary library, ShapeFactory shapeFactory) {
        return node(library.getRoot(), shapeFactory);
    }

    private static JSONObject node(LibraryNode n, ShapeFactory shapeFactory) {
        JSONObject o = new JSONObject();
        o.put("name", n.getName());
        o.put("label", n.getTranslatedName());
        if (n.isLeaf()) {
            o.put("leaf", true);
            if (n.isCustom()) {
                o.put("custom", true);
                if (n.getFile() != null)
                    o.put("file", n.getFile().getPath());
            }
            if (n.isHidden())
                o.put("hidden", true);
            ElementTypeDescription d = n.getDescriptionOrNull();
            String tip = null;
            if (d != null) {
                try {
                    tip = d.getDescription(new ElementAttributes());
                } catch (RuntimeException e) {
                    tip = null;
                }
            } else if (!n.isCustom())
                tip = Lang.getNull("elem_" + n.getName() + "_tt");
            if (tip != null)
                o.put("description", tip);
            // Custom components (circuits in the folder) get their symbol too; loading them reads the file.
            if (!n.isCustom() || n.isUnique()) {
                try {
                    if (n.isCustom())
                        n.getDescription();
                    VisualElement ve = new VisualElement(n.getName()).setShapeFactory(shapeFactory);
                    o.put("icon", SnapshotRenderer.renderStandalone(ve));
                } catch (Exception e) {
                    // no icon
                }
            }
        } else {
            JSONArray children = new JSONArray();
            for (LibraryNode c : n)
                children.put(node(c, shapeFactory));
            o.put("children", children);
        }
        return o;
    }
}
