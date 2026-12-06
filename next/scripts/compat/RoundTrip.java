/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */

import de.neemann.digital.core.element.Keys;
import de.neemann.digital.next.DocumentSession;
import org.json.JSONObject;

import java.io.File;

/**
 * Opens each given .dig file in a Digital Next document session, makes an edit
 * (changes the label of the first element and changes it back) and saves the file in place.
 * Used by compat-check.sh on copies of real circuits.
 */
public class RoundTrip {
    public static void main(String[] args) throws Exception {
        for (String a : args) {
            File f = new File(a);
            DocumentSession d = new DocumentSession(1, f);
            if (!d.getCircuit().getElements().isEmpty()) {
                // two real edits through the undo history: set a label, then set it back
                String label = d.getCircuit().getElements().get(0).getElementAttributes().get(Keys.LABEL);
                d.setElementAttributes(0, new JSONObject().put("Label", label + "_x"));
                d.setElementAttributes(0, new JSONObject().put("Label", label));
            }
            d.save(f);
            System.out.println("saved " + f);
        }
    }
}
