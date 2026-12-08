/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import org.json.JSONObject;

import java.io.PrintStream;

/**
 * Writes protocol messages to the user interface.
 * Every message is one JSON object on one line.
 */
public final class Protocol {
    private final PrintStream out;

    /**
     * Creates a new protocol writer
     *
     * @param out the stream connected to the user interface
     */
    public Protocol(PrintStream out) {
        this.out = out;
    }

    /**
     * Sends a response
     *
     * @param id     the request id
     * @param result the result
     */
    public void result(long id, Object result) {
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("result", result == null ? JSONObject.NULL : result);
        send(o);
    }

    /**
     * Sends an error response
     *
     * @param id      the request id
     * @param message the message for the user
     * @param detail  technical details
     */
    public void error(long id, String message, String detail) {
        JSONObject e = new JSONObject();
        e.put("message", message);
        e.put("detail", detail);
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("error", e);
        send(o);
    }

    /**
     * Sends an event that was not requested
     *
     * @param name   the event name
     * @param params the event data
     */
    public void event(String name, Object params) {
        JSONObject o = new JSONObject();
        o.put("event", name);
        o.put("params", params == null ? JSONObject.NULL : params);
        send(o);
    }

    private synchronized void send(JSONObject o) {
        out.println(o.toString());
        out.flush();
    }
}
