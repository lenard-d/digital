/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.core.ExceptionWithOrigin;

import java.util.LinkedHashSet;

/**
 * Creates a readable error text from an exception and its causes.
 */
public final class ErrorText {

    private ErrorText() {
    }

    /**
     * Creates the error text
     *
     * @param e the exception
     * @return the text, one line per distinct message
     */
    public static String of(Throwable e) {
        LinkedHashSet<String> lines = new LinkedHashSet<>();
        Throwable t = e;
        while (t != null) {
            String m = t.getMessage();
            if (m == null || m.isEmpty())
                m = t.getClass().getSimpleName();
            lines.add(m.trim());
            t = t.getCause();
        }
        String origin = ExceptionWithOrigin.getOriginOf(e);
        if (origin != null && !origin.isEmpty())
            lines.add(origin);
        return String.join("\n", lines);
    }
}
