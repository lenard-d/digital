/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.draw.graphics.VectorFloat;
import de.neemann.digital.fsm.FSM;
import de.neemann.digital.fsm.State;
import de.neemann.digital.fsm.Transition;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * State machine editing for the new interface. The FSM model, its file format (.fsm)
 * and the transition table come from Digital's fsm package. Undo keeps snapshots in
 * the FSM file format.
 */
public final class FsmSessions {
    private static final String ID = "fsmId";
    /** Name of the state variable in the created truth table, as in Digital. */
    private static final String STATE_SIGNAL = "Z";
    private static final int MAX_UNDO = 200;

    private final HashMap<Integer, Session> sessions = new HashMap<>();
    private int nextId = 1;

    private static final class Session {
        private FSM fsm;
        private File file;
        /** Modification time and size of the file when it was loaded or saved. */
        private long stamp;
        private long size;
        private final ArrayList<String> undo = new ArrayList<>();
        private final ArrayList<String> redo = new ArrayList<>();
        /** The machine as last opened or saved; "modified" compares against it, so undo back to it is clean. */
        private String saved;
        /** The machine as it was on disk when it was opened, in the file format; null for a new one. */
        private String opened;

        private boolean isModified() throws IOException {
            return !xml(fsm).equals(saved);
        }
    }

    /**
     * Registers the request handlers
     *
     * @param sidecar  the sidecar
     * @param handlers the handler map
     * @param tables   the truth table sessions, used for "create truth table"
     */
    static void register(Sidecar sidecar, Map<String, Sidecar.Handler> handlers, Tables tables) {
        FsmSessions f = new FsmSessions();
        handlers.put("fsm.new", p -> {
            Session s = new Session();
            s.fsm = new FSM();
            s.saved = xml(s.fsm);
            return f.add(s);
        });
        handlers.put("fsm.open", p -> {
            Session s = new Session();
            s.file = new File(p.getString("path"));
            s.fsm = FSM.loadFSM(s.file);
            s.saved = xml(s.fsm);
            s.opened = s.saved;
            s.stamp = s.file.lastModified();
            s.size = s.file.length();
            return f.add(s);
        });
        handlers.put("fsm.save", p -> {
            Session s = f.get(p);
            File target = p.has("path") ? new File(p.getString("path")) : s.file;
            if (target == null)
                throw new IOException("no file name");
            // Auto save asks for this: it never overwrites a change made by another program.
            if (p.optBoolean("ifUnchanged") && target.equals(s.file) && (!target.exists() || target.lastModified() != s.stamp || target.length() != s.size))
                return new JSONObject().put("conflict", true);
            SafeFile.write(target, s.fsm::save);
            s.stamp = target.lastModified();
            s.size = target.length();
            s.file = target;
            s.saved = xml(s.fsm);
            return f.describe(p.getInt(ID));
        });
        handlers.put("fsm.revert", p -> {
            Session s = f.get(p);
            if (s.opened != null) {
                f.checkpoint(s);
                s.fsm = fromXml(s.opened);
            }
            return f.describe(p.getInt(ID));
        });
        handlers.put("fsm.close", p -> {
            f.sessions.remove(p.getInt(ID));
            return null;
        });
        handlers.put("fsm.edit", p -> {
            Session s = f.get(p);
            f.checkpoint(s);
            f.apply(s, p);
            return f.describe(p.getInt(ID));
        });
        handlers.put("fsm.undo", p -> {
            Session s = f.get(p);
            if (!s.undo.isEmpty()) {
                s.redo.add(xml(s.fsm));
                s.fsm = fromXml(s.undo.remove(s.undo.size() - 1));
            }
            return f.describe(p.getInt(ID));
        });
        handlers.put("fsm.redo", p -> {
            Session s = f.get(p);
            if (!s.redo.isEmpty()) {
                s.undo.add(xml(s.fsm));
                s.fsm = fromXml(s.redo.remove(s.redo.size() - 1));
            }
            return f.describe(p.getInt(ID));
        });
        handlers.put("fsm.table", p -> tables.add(f.get(p).fsm.createTruthTable(STATE_SIGNAL)));
    }

    private JSONObject add(Session s) throws IOException {
        int id = nextId++;
        sessions.put(id, s);
        return describe(id);
    }

    private Session get(JSONObject p) {
        Session s = sessions.get(p.getInt(ID));
        if (s == null)
            throw new IllegalArgumentException("unknown state machine");
        return s;
    }

    private void checkpoint(Session s) throws IOException {
        s.undo.add(xml(s.fsm));
        if (s.undo.size() > MAX_UNDO)
            s.undo.remove(0);
        s.redo.clear();
    }

    private void apply(Session s, JSONObject p) {
        FSM fsm = s.fsm;
        List<State> states = fsm.getStates();
        List<Transition> transitions = fsm.getTransitions();
        switch (p.getString("op")) {
            case "addState":
                addState(fsm, p);
                break;
            case "moveState":
                moveState(states.get(p.getInt("index")), transitions, p);
                break;
            case "updateState":
                updateState(fsm, states.get(p.getInt("index")), p);
                break;
            case "removeState":
                fsm.remove(states.get(p.getInt("index")));
                break;
            case "addTransition":
                addTransition(fsm, p);
                break;
            case "moveTransition":
                transitions.get(p.getInt("index")).setPos(new VectorFloat((float) p.getDouble("x"), (float) p.getDouble("y")));
                break;
            case "updateTransition":
                updateTransition(transitions.get(p.getInt("index")), p);
                break;
            case "removeTransition":
                fsm.remove(transitions.get(p.getInt("index")));
                break;
            default:
                throw new IllegalArgumentException("unknown fsm edit " + p.getString("op"));
        }
    }

    private static void addState(FSM fsm, JSONObject p) {
        List<State> states = fsm.getStates();
        State st = new State(p.optString("name", "Z" + states.size()));
        st.setPosition(new VectorFloat((float) p.getDouble("x"), (float) p.getDouble("y")));
        st.setNumber(nextNumber(states));
        if (states.isEmpty())
            st.setInitial(true);
        fsm.add(st);
    }

    private static void moveState(State st, List<Transition> transitions, JSONObject p) {
        st.setPosition(new VectorFloat((float) p.getDouble("x"), (float) p.getDouble("y")));
        for (Transition t : transitions)
            if (t.getStartState() == st || t.getTargetState() == st)
                t.setPos(t.getPos());
    }

    private static void updateState(FSM fsm, State st, JSONObject p) {
        if (p.has("name")) st.setName(p.getString("name"));
        if (p.has("number")) st.setNumber(p.getInt("number"));
        if (p.has("values")) st.setValues(p.getString("values"));
        if (p.has("defaultDC")) st.setDefaultDC(p.getBoolean("defaultDC"));
        if (p.optBoolean("initial")) {
            fsm.clearInitial();
            st.setInitial(true);
        }
    }

    private static void addTransition(FSM fsm, JSONObject p) {
        List<State> states = fsm.getStates();
        State from = states.get(p.getInt("from"));
        State to = states.get(p.getInt("to"));
        Transition t = new Transition(from, to, p.optString("condition", ""));
        VectorFloat control = defaultControl(from, to, fsm.getTransitions());
        fsm.add(t);
        t.setPos(control);
    }

    private static void updateTransition(Transition t, JSONObject p) {
        if (p.has("condition")) t.setCondition(p.getString("condition"));
        if (p.has("values")) t.setValues(p.getString("values"));
    }

    private static int nextNumber(List<State> states) {
        int n = 0;
        for (State s : states)
            n = Math.max(n, s.getNumber() + 1);
        return n;
    }

    /** The control point of a new transition: the middle, or above the state for a loop. */
    private static VectorFloat defaultControl(State from, State to, List<Transition> transitions) {
        if (from == to)
            return from.getPos().add(new VectorFloat(0, -from.getVisualRadius() * 2.2f));
        VectorFloat mid = from.getPos().add(to.getPos()).mul(0.5f);
        // a transition back between the same states bends to the other side
        boolean reverse = false;
        for (Transition t : transitions)
            if (t.getStartState() == to && t.getTargetState() == from)
                reverse = true;
        if (!reverse)
            return mid;
        VectorFloat n = to.getPos().sub(from.getPos()).norm().getOrthogonal();
        return mid.add(n.mul(from.getVisualRadius() * 1.2f));
    }

    private JSONObject describe(int id) throws IOException {
        Session s = sessions.get(id);
        FSM fsm = s.fsm;
        JSONArray states = new JSONArray();
        for (State st : fsm.getStates())
            states.put(new JSONObject()
                    .put("name", st.getName())
                    .put("number", st.getNumber())
                    .put("values", st.getValues() == null ? "" : st.getValues())
                    .put("initial", st.isInitial())
                    .put("defaultDC", st.isDefaultDC())
                    .put("x", st.getPos().getXFloat())
                    .put("y", st.getPos().getYFloat())
                    .put("r", st.getVisualRadius()));
        JSONArray trans = new JSONArray();
        for (Transition t : fsm.getTransitions())
            trans.put(new JSONObject()
                    .put("from", fsm.getStates().indexOf(t.getStartState()))
                    .put("to", fsm.getStates().indexOf(t.getTargetState()))
                    .put("condition", t.getCondition() == null ? "" : t.getCondition())
                    .put("values", t.getValues() == null ? "" : t.getValues())
                    .put("x", t.getPos().getXFloat())
                    .put("y", t.getPos().getYFloat()));
        return new JSONObject()
                .put(ID, id)
                .put("file", s.file == null ? JSONObject.NULL : s.file.getPath())
                .put("modified", s.isModified())
                .put("canUndo", !s.undo.isEmpty())
                .put("canRedo", !s.redo.isEmpty())
                .put("canRevert", s.opened != null && !s.undo.isEmpty())
                .put("states", states)
                .put("transitions", trans);
    }

    private static String xml(FSM fsm) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        fsm.save(out);
        return out.toString(StandardCharsets.UTF_8.name());
    }

    private static FSM fromXml(String xml) throws IOException {
        return FSM.loadFSM(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
    }
}
