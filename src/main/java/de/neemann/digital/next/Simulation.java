/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.FileLocator;
import de.neemann.digital.core.BurnException;
import de.neemann.digital.gui.ProgramMemoryLoader;
import java.io.File;
import de.neemann.digital.core.Model;
import de.neemann.digital.core.ModelEvent;
import de.neemann.digital.core.ModelEventType;
import de.neemann.digital.core.ModelStateObserverTyped;
import de.neemann.digital.core.NodeException;
import de.neemann.digital.core.ObservableValue;
import de.neemann.digital.core.Signal;
import de.neemann.digital.core.SyncAccess;
import de.neemann.digital.data.Value;
import de.neemann.digital.gui.components.CircuitModifierPostClosed;
import de.neemann.digital.gui.components.OrderMerger;
import de.neemann.digital.core.memory.DataField;
import de.neemann.digital.core.memory.RAMInterface;
import de.neemann.digital.data.ValueTable;
import de.neemann.digital.gui.components.data.ScopeTrigger;
import de.neemann.digital.gui.components.graphics.GraphicCard;
import de.neemann.digital.gui.components.graphics.LedMatrix;
import de.neemann.digital.gui.components.graphics.VGA;
import de.neemann.digital.gui.components.terminal.Keyboard;
import de.neemann.digital.gui.components.terminal.Terminal;
import de.neemann.digital.gui.components.terminal.TerminalInterface;
import de.neemann.digital.undo.Modification;
import de.neemann.digital.undo.Modifications;
import de.neemann.digital.draw.shapes.InputShape;
import de.neemann.digital.gui.components.modification.ModifyAttribute;
import de.neemann.digital.testing.TestCaseDescription;
import de.neemann.digital.testing.TestCaseElement;
import de.neemann.digital.core.element.Keys;
import de.neemann.digital.core.io.In;
import de.neemann.digital.core.io.InValue;
import de.neemann.digital.core.wiring.AsyncSeq;
import de.neemann.digital.core.wiring.Clock;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.elements.IOState;
import de.neemann.digital.draw.elements.PinException;
import de.neemann.digital.draw.elements.VisualElement;
import de.neemann.digital.draw.elements.Wire;
import de.neemann.digital.draw.graphics.Vector;
import de.neemann.digital.draw.model.AsyncSequentialClock;
import de.neemann.digital.draw.model.ModelCreator;
import de.neemann.digital.draw.model.RealTimeClock;
import de.neemann.digital.draw.shapes.Drawable;
import de.neemann.digital.gui.StatusInterface;
import de.neemann.digital.lang.Lang;
import org.json.JSONArray;
import org.json.JSONObject;

import java.awt.Point;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * A running simulation of one document.
 * Sends frames to the user interface at most every {@link #FRAME_MS} milliseconds.
 */
public final class Simulation implements StatusInterface {
    /**
     * Minimum time between two frames. 33ms gives about 30 frames per second,
     * which is enough to follow blinking LEDs without loading the pipe.
     */
    private static final int FRAME_MS = 33;
    private static final String DOC_ID = "docId";
    /** Characters kept per terminal. Older text scrolls out. */
    private static final int MAX_TERMINAL_CHARS = 20000;
    /** Images (graphics card, VGA) are encoded as PNG; 150 ms keeps them smooth enough and cheap. */
    private static final int IMAGE_MS = 150;
    /** Delay between GIF pictures, as in Digital's GIF export. */
    private static final int GIF_DELAY_MS = 500;
    private static final int MAX_SCOPE_ROWS = 500;
    /** Words shown in the memory view; larger memories show their start. */
    private static final int MAX_MEMORY_WORDS = 65536;

    private final Sidecar sidecar;
    private final DocumentSession doc;
    private final boolean micro;
    private final ScheduledThreadPoolExecutor executor = new ScheduledThreadPoolExecutor(1);
    private final SnapshotRenderer renderer = new SnapshotRenderer();
    private final HashSet<Object> highlighted = new HashSet<>();
    private ModelCreator modelCreator;
    private Model model;
    private SyncAccess sync;
    private Circuit circuit;
    private volatile boolean dirty = true;
    private volatile String status;
    private boolean realTimeClockRunning;
    private boolean sentGeometry;
    private VisualElement dragged;
    private final ArrayList<Signal> signals = new ArrayList<>();
    private final ArrayList<String[]> pendingRows = new ArrayList<>();
    private boolean sentSignals;
    private final StringBuilder fixture = new StringBuilder();
    private javax.imageio.stream.FileImageOutputStream gifOutput;
    private de.neemann.digital.draw.gif.GifSequenceWriter gifWriter;
    private de.neemann.digital.draw.graphics.GraphicMinMax gifMinMax;
    private volatile int gifFrames;
    private final ArrayList<Object> displays = new ArrayList<>();
    private volatile boolean displaysDirty;
    private long lastImageTime;
    private int fixtureRows;
    private final ArrayList<Modification<Circuit>> postModifications = new ArrayList<>();
    private final java.util.LinkedHashMap<String, StringBuilder> terminals = new java.util.LinkedHashMap<>();
    private final java.util.LinkedHashMap<String, StringBuilder> keyboards = new java.util.LinkedHashMap<>();

    /**
     * Registers the request handlers
     *
     * @param sidecar  the sidecar
     * @param handlers the handler map
     */
    static void register(Sidecar sidecar, Map<String, Sidecar.Handler> handlers) {
        handlers.put("sim.start", p -> {
            DocumentSession d = sidecar.doc(p);
            sidecar.stopSimulation(d.getId());
            Simulation s = new Simulation(sidecar, d, p.optBoolean("micro"));
            sidecar.getSimulations().put(d.getId(), s);
            try {
                s.start();
            } catch (Exception e) {
                sidecar.getSimulations().remove(d.getId());
                s.stop();
                return s.errorResult(e);
            }
            return s.frame(true);
        });
        handlers.put("sim.stop", p -> {
            DocumentSession d = sidecar.doc(p);
            Simulation s = sidecar.stopSimulation(d.getId());
            d.getCircuit().clearState();
            if (s != null)
                for (Modification<Circuit> m : s.postModifications)
                    d.modify(m);
            return sidecar.snapshot(d);
        });
        handlers.put("sim.inputsToDefault", p -> {
            DocumentSession d = sidecar.doc(p);
            Modification<Circuit> m = sim(sidecar, p).inputsToDefault();
            Simulation s = sidecar.stopSimulation(d.getId());
            d.getCircuit().clearState();
            if (s != null)
                for (Modification<Circuit> pm : s.postModifications)
                    d.modify(pm);
            d.modify(m);
            return sidecar.snapshot(d);
        });
        handlers.put("sim.fixtureRow", p -> new JSONObject().put("rows", sim(sidecar, p).addFixtureRow()));
        handlers.put("sim.fixtureDone", p -> new JSONObject().put("text", sim(sidecar, p).fixtureText()));
        handlers.put("sim.gifStart", p -> sim(sidecar, p).gifStart(new File(p.getString("path")), p.optInt("delay", GIF_DELAY_MS)));
        handlers.put("sim.gifStop", p -> sim(sidecar, p).gifStop());
        handlers.put("sim.mouse", p -> sim(sidecar, p).mouse(p));
        handlers.put("sim.memory", p -> {
            JSONObject m = sim(sidecar, p).memory(p.getInt("element"));
            return m == null ? JSONObject.NULL : m;
        });
        handlers.put("sim.setValue", p -> sim(sidecar, p).setValue(p.getInt("element"), p.getString("value")));
        handlers.put("sim.step", p -> sim(sidecar, p).microStep());
        handlers.put("sim.runToBreak", p -> sim(sidecar, p).runToBreak());
        handlers.put("sim.clock", p -> sim(sidecar, p).toggleClock());
        handlers.put("sim.key", p -> sim(sidecar, p).key(p.getInt("code"), p.getBoolean("pressed")));
        handlers.put("sim.type", p -> sim(sidecar, p).typeKeys(p.getString("label"), p.getString("text")));
    }

    private static Simulation sim(Sidecar sidecar, JSONObject p) {
        Simulation s = sidecar.getSimulations().get(p.getInt(DOC_ID));
        if (s == null)
            throw new IllegalStateException("simulation is not running");
        return s;
    }

    private Simulation(Sidecar sidecar, DocumentSession doc, boolean micro) {
        this.sidecar = sidecar;
        this.doc = doc;
        this.micro = micro;
    }

    private void start() throws Exception {
        Circuit c = doc.getCircuit();
        modelCreator = new ModelCreator(c, doc.getLibrary());
        model = modelCreator.createModel(true);
        model.setRecoverFromOscillation(c.getAttributes().get(Keys.RECOVER_FROM_OSCILLATION));

        realTimeClockRunning = false;
        if (!micro) {
            int threadRunnerCount = 0;
            for (Clock clock : model.getClocks()) {
                if (clock.getFrequency() > 0) {
                    RealTimeClock rtc = new RealTimeClock(model, clock, executor, this);
                    if (rtc.isThreadRunner()) threadRunnerCount++;
                    realTimeClockRunning = true;
                }
            }
            if (threadRunnerCount > 1)
                throw new RuntimeException(Lang.get("err_moreThanOneFastClock"));
        } else {
            AsyncSeq ai = model.getAsyncInfos();
            if (ai != null) {
                if (ai.getFrequency() > 0) {
                    if (!model.getClocks().isEmpty())
                        throw new RuntimeException(Lang.get("err_clocksNotAllowedInAsyncMode"));
                    model.addObserver(new AsyncSequentialClock(model, ai, executor));
                    realTimeClockRunning = true;
                }
                model.setAsyncMode();
            }
        }

        sync = model.createSync(micro);
        // Lets elements change the circuit when the simulation ends, for example a blown fuse.
        CircuitModifierPostClosed cmpc = new CircuitModifierPostClosed(postModifications::add);
        modelCreator.connectToGui(cmpc);
        model.addObserver(cmpc);
        circuit = c.getAttributes().get(Keys.IS_GENERIC) ? modelCreator.getCircuit() : c;

        model.addObserver(new ModelStateObserverTyped() {
            @Override
            public void handleEvent(ModelEvent event) {
                if (event.getType() == ModelEventType.ERROR_OCCURRED) {
                    Exception cause = event.getCause();
                    executor.execute(() -> reportError(cause));
                } else if (event.getType() == ModelEventType.MICROSTEP && micro) {
                    synchronized (highlighted) {
                        highlighted.clear();
                        ArrayList<Drawable> list = new ArrayList<>();
                        modelCreator.addNodeElementsTo(model.nodesToUpdate(), list);
                        highlighted.addAll(list);
                    }
                }
                dirty = true;
            }

            @Override
            public ModelEventType[] getEvents() {
                return new ModelEventType[]{ModelEventType.STEP, ModelEventType.MICROSTEP, ModelEventType.BREAK,
                        ModelEventType.CHECKBURN, ModelEventType.ERROR_OCCURRED, ModelEventType.RUN_TO_BREAK_TIMEOUT};
            }
        });

        // "Preload program memory at startup", as in Digital's Main
        if (c.getAttributes().get(Keys.PRELOAD_PROGRAM)) {
            File romHex = new FileLocator(c.getAttributes().get(Keys.PROGRAM_TO_PRELOAD))
                    .setLibrary(doc.getLibrary())
                    .setBaseFile(doc.getFile())
                    .locate();
            new ProgramMemoryLoader(romHex, c.getAttributes().get(Keys.BIG_ENDIAN_SETTING)).preInit(model);
        }
        startRecording(c);
        model.addObserver(event -> {
            if (gifWriter != null)
                writeGifFrame();
        }, ModelEventType.STEP);
        connectTerminals();
        connectDisplays();
        model.init();
        if (micro) {
            synchronized (highlighted) {
                ArrayList<Drawable> list = new ArrayList<>();
                modelCreator.addNodeElementsTo(model.nodesToUpdate(), list);
                highlighted.addAll(list);
            }
        }
        status = Lang.get("msg_N_nodes", model.size());
        executor.scheduleAtFixedRate(this::pump, FRAME_MS, FRAME_MS, TimeUnit.MILLISECONDS);
    }

    /**
     * Records the values of all named signals at every step, like Digital's measurement graph.
     *
     * @param c the circuit, used for the measurement ordering
     */
    private void startRecording(Circuit c) {
        signals.addAll(model.getSignalsCopy());
        signals.removeIf(sig -> !sig.isShowInGraph());
        new OrderMerger<String, Signal>(c.getMeasurementOrdering()) {
            @Override
            public boolean equals(Signal a, String b) {
                return a.getName().equals(b);
            }
        }.order(signals);
        model.addObserver(new ModelStateObserverTyped() {
            @Override
            public void handleEvent(ModelEvent event) {
                ModelEventType t = event.getType();
                boolean record = micro ? t == ModelEventType.MICROSTEP : t == ModelEventType.STEP || t == ModelEventType.CHECKBURN;
                if (record || t == ModelEventType.STARTED) {
                    String[] row = new String[signals.size()];
                    for (int i = 0; i < row.length; i++)
                        row[i] = new Value(signals.get(i).getValue()).toString();
                    synchronized (pendingRows) {
                        pendingRows.add(row);
                    }
                }
            }

            @Override
            public ModelEventType[] getEvents() {
                return new ModelEventType[]{ModelEventType.STARTED, ModelEventType.STEP, ModelEventType.MICROSTEP, ModelEventType.CHECKBURN};
            }
        });
    }

    /**
     * Connects Terminal and Keyboard components to the user interface instead of Swing windows.
     */
    private void connectTerminals() {
        for (Terminal t : model.findNode(Terminal.class)) {
            StringBuilder text = new StringBuilder();
            terminals.put(t.getLabel(), text);
            t.setTerminalInterface(new TerminalInterface() {
                @Override
                public void addChar(char value) {
                    synchronized (terminals) {
                        if (value == '\b' || value == 127) {
                            if (text.length() > 0) text.setLength(text.length() - 1);
                        } else
                            text.append(value);
                        if (text.length() > MAX_TERMINAL_CHARS)
                            text.delete(0, text.length() - MAX_TERMINAL_CHARS);
                    }
                    dirty = true;
                }

                @Override
                public String getText() {
                    synchronized (terminals) {
                        return text.toString();
                    }
                }
            });
        }
        for (Keyboard k : model.findNode(Keyboard.class)) {
            StringBuilder queue = new StringBuilder();
            keyboards.put(k.getLabel(), queue);
            k.setKeyboard(new Keyboard.KeyboardInterface() {
                @Override
                public int getChar() {
                    synchronized (keyboards) {
                        return queue.length() == 0 ? 0 : queue.charAt(0);
                    }
                }

                @Override
                public void deleteFirstChar() {
                    synchronized (keyboards) {
                        if (queue.length() > 0) queue.deleteCharAt(0);
                    }
                    dirty = true;
                }
            });
        }
    }

    /**
     * Connects display components (LED matrix, graphics card, VGA, scope) to the user interface.
     */
    private void connectDisplays() {
        Runnable changed = () -> {
            displaysDirty = true;
            dirty = true;
        };
        for (LedMatrix n : model.findNode(LedMatrix.class)) {
            n.setDisplayListener(changed);
            displays.add(n);
        }
        for (GraphicCard n : model.findNode(GraphicCard.class)) {
            n.setDisplayListener(changed);
            displays.add(n);
        }
        for (VGA n : model.findNode(VGA.class)) {
            n.setDisplayListener(changed);
            displays.add(n);
        }
        for (ScopeTrigger n : model.findNode(ScopeTrigger.class)) {
            n.setDisplayListener(changed);
            displays.add(n);
        }
    }

    /**
     * Describes all displays. Images are sent at most every {@link #IMAGE_MS} milliseconds.
     */
    private JSONArray describeDisplays() {
        long now = System.currentTimeMillis();
        boolean images = now - lastImageTime >= IMAGE_MS;
        if (images)
            lastImageTime = now;
        JSONArray arr = new JSONArray();
        for (int i = 0; i < displays.size(); i++) {
            Object n = displays.get(i);
            JSONObject o = new JSONObject().put("id", i);
            if (n instanceof LedMatrix) {
                LedMatrix m = (LedMatrix) n;
                JSONArray data = new JSONArray();
                for (long l : m.getData())
                    data.put(Long.toHexString(l));
                java.awt.Color c = m.getColor();
                o.put("kind", "ledmatrix").put("label", m.getLabel()).put("rows", m.getRows()).put("data", data)
                        .put("color", String.format(java.util.Locale.ROOT, "#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue()))
                        .put("persist", m.isLedPersist()).put("lastCol", m.getLastCol());
            } else if (n instanceof GraphicCard || n instanceof VGA) {
                if (!images)
                    continue;
                java.awt.image.BufferedImage img = n instanceof GraphicCard ? ((GraphicCard) n).createImage() : ((VGA) n).getImage();
                if (img == null)
                    continue;
                o.put("kind", "image").put("label", n instanceof GraphicCard ? ((GraphicCard) n).getLabel() : ((VGA) n).getLabel())
                        .put("png", png(img)).put("width", img.getWidth()).put("height", img.getHeight());
            } else if (n instanceof ScopeTrigger) {
                ScopeTrigger st = (ScopeTrigger) n;
                ValueTable t = st.getLogData();
                if (t == null)
                    continue;
                JSONArray names = new JSONArray();
                for (int c = 0; c < t.getColumns(); c++)
                    names.put(t.getColumnName(c));
                JSONArray rows = new JSONArray();
                for (int r = Math.max(0, t.getRows() - MAX_SCOPE_ROWS); r < t.getRows(); r++) {
                    JSONArray row = new JSONArray();
                    for (int c = 0; c < t.getColumns(); c++)
                        row.put(t.getValue(r, c).toString());
                    rows.put(row);
                }
                o.put("kind", "scope").put("label", st.getLabel()).put("names", names).put("rows", rows);
            }
            arr.put(o);
        }
        if (!images)
            displaysDirty = true; // images still pending
        return arr;
    }

    private static String png(java.awt.image.BufferedImage img) {
        try {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            javax.imageio.ImageIO.write(img, "png", out);
            return java.util.Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (java.io.IOException e) {
            return "";
        }
    }

    /**
     * Describes the memory of a RAM or ROM element for the memory view
     *
     * @param index the element index
     * @return the JSON object, null if the element has no memory
     */
    private JSONObject memory(int index) {
        VisualElement ve = circuit.getElements().get(index);
        IOState io = ve.getIOState();
        if (io == null || !(io.getElement() instanceof RAMInterface))
            return null;
        RAMInterface ram = (RAMInterface) io.getElement();
        DataField df = ram.getMemory();
        JSONArray words = new JSONArray();
        long[] data = df.getData();
        int size = Math.min(ram.getSize(), MAX_MEMORY_WORDS);
        for (int i = 0; i < size; i++)
            words.put(Long.toHexString(i < data.length ? data[i] : 0));
        return new JSONObject().put("element", index).put("label", ram.getLabel()).put("dataBits", ram.getDataBits())
                .put("addrBits", ram.getAddrBits()).put("size", ram.getSize()).put("words", words);
    }

    private Object typeKeys(String label, String text) {
        StringBuilder q = keyboards.get(label);
        if (q == null)
            throw new IllegalArgumentException("no keyboard " + label);
        synchronized (keyboards) {
            q.append(text);
        }
        // a keyboard changes its outputs without a clock, so let the model react
        model.modify(() -> { });
        dirty = true;
        return null;
    }

    /**
     * Stops the simulation
     */
    void stop() {
        try {
            gifStop();
        } catch (java.io.IOException e) {
            e.printStackTrace();
        }
        executor.shutdownNow();
        if (model != null)
            model.close();
        doc.getCircuit().clearState();
    }

    @Override
    public void setStatus(String message) {
        status = message;
        dirty = true;
    }

    private void pump() {
        if (!dirty)
            return;
        dirty = false;
        try {
            sidecar.getProtocol().event("sim.frame", frame(false));
        } catch (RuntimeException e) {
            e.printStackTrace();
        }
    }

    private synchronized JSONObject frame(boolean full) {
        HashSet<Object> hl;
        synchronized (highlighted) {
            hl = new HashSet<>(highlighted);
        }
        JSONObject r = renderer.render(doc, circuit, sync, hl);
        JSONObject f = new JSONObject();
        f.put(DOC_ID, doc.getId());
        boolean sendGeometry = full || !sentGeometry;
        sentGeometry = true;
        if (sendGeometry) {
            f.put("elements", r.getJSONArray("elements"));
            f.put("wires", r.getJSONArray("wires"));
        } else {
            f.put("ek", keys(r.getJSONArray("elements")));
            f.put("wk", keys(r.getJSONArray("wires")));
            f.put("svgs", svgs(r));
        }
        f.put("running", model.isRunning());
        f.put("micro", micro);
        f.put("realTime", realTimeClockRunning);
        f.put("canStep", micro && model.isRunning() && model.needsUpdate());
        f.put("canRunToBreak", !realTimeClockRunning && model.isRunToBreakAllowed());
        f.put("clocks", model.getClocks().size());
        if (gifWriter != null)
            f.put("gifFrames", gifFrames);
        if (status != null)
            f.put("status", status);
        if (!sentSignals) {
            sentSignals = true;
            JSONArray names = new JSONArray();
            JSONArray bits = new JSONArray();
            for (Signal sig : signals) {
                names.put(sig.getName());
                bits.put(sig.getValue().getBits());
            }
            f.put("signals", new JSONObject().put("names", names).put("bits", bits));
        }
        if (displaysDirty || full) {
            displaysDirty = false;
            if (!displays.isEmpty())
                f.put("displays", describeDisplays());
        }
        if (!terminals.isEmpty() || !keyboards.isEmpty()) {
            JSONArray io = new JSONArray();
            synchronized (terminals) {
                for (Map.Entry<String, StringBuilder> e : terminals.entrySet())
                    io.put(new JSONObject().put("kind", "terminal").put("label", e.getKey()).put("text", e.getValue().toString()));
            }
            synchronized (keyboards) {
                for (Map.Entry<String, StringBuilder> e : keyboards.entrySet())
                    io.put(new JSONObject().put("kind", "keyboard").put("label", e.getKey()).put("text", e.getValue().toString()));
            }
            f.put("io", io);
        }
        synchronized (pendingRows) {
            if (!pendingRows.isEmpty()) {
                JSONArray rows = new JSONArray();
                for (String[] row : pendingRows)
                    rows.put(new JSONArray(row));
                pendingRows.clear();
                f.put("rows", rows);
            }
        }
        return f;
    }

    private static JSONArray keys(JSONArray items) {
        JSONArray k = new JSONArray();
        for (int i = 0; i < items.length(); i++)
            k.put(items.getJSONObject(i).getString("k"));
        return k;
    }

    private static JSONObject svgs(JSONObject r) {
        JSONObject s = new JSONObject();
        for (String name : new String[]{"elements", "wires"}) {
            JSONArray items = r.getJSONArray(name);
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.getJSONObject(i);
                if (o.has("svg"))
                    s.put(o.getString("k"), o.getString("svg"));
            }
        }
        return s;
    }

    private void reportError(Exception cause) {
        JSONObject e = errorResult(cause);
        e.put(DOC_ID, doc.getId());
        sidecar.getProtocol().event("sim.error", e);
        dirty = true;
    }

    /**
     * Creates the error description and marks the elements that caused it
     *
     * @param cause the cause
     * @return the JSON object
     */
    private JSONObject errorResult(Exception cause) {
        Circuit c = circuit != null ? circuit : doc.getCircuit();
        HashSet<Object> items = new HashSet<>();
        if (cause instanceof NodeException) {
            NodeException e = (NodeException) cause;
            addWires(c, e.getValues(), items);
            if (e.getVisualElement() != null)
                items.add(e.getVisualElement());
            if (modelCreator != null) {
                ArrayList<Drawable> list = new ArrayList<>();
                modelCreator.addNodeElementsTo(e.getNodes(), list);
                items.addAll(list);
            }
        } else if (cause instanceof PinException) {
            PinException e = (PinException) cause;
            if (e.getVisualElement() != null)
                items.add(e.getVisualElement());
            // nets inside embedded circuits keep no wires
            if (e.getNet() != null && e.getNet().getWires() != null)
                items.addAll(e.getNet().getWires());
        } else if (cause instanceof BurnException) {
            addWires(c, ((BurnException) cause).getValues(), items);
        }
        JSONArray el = new JSONArray();
        List<VisualElement> elements = c.getElements();
        for (int i = 0; i < elements.size(); i++)
            if (items.contains(elements.get(i)))
                el.put(i);
        JSONArray wi = new JSONArray();
        List<Wire> wires = c.getWires();
        for (int i = 0; i < wires.size(); i++)
            if (items.contains(wires.get(i)))
                wi.put(i);
        JSONObject o = new JSONObject();
        o.put("error", ErrorText.of(cause));
        o.put("errorElements", el);
        o.put("errorWires", wi);
        return o;
    }

    private static void addWires(Circuit c, Iterable<ObservableValue> values, HashSet<Object> items) {
        if (values == null)
            return;
        HashSet<ObservableValue> ov = new HashSet<>();
        for (ObservableValue v : values)
            ov.add(v);
        for (Wire w : c.getWires())
            if (ov.contains(w.getValue()))
                items.add(w);
    }

    private VisualElement interactiveAt(Vector pos) {
        for (VisualElement ve : circuit.getElementListAt(pos, false))
            if (ve.isInteractive())
                return ve;
        return null;
    }

    private Object mouse(JSONObject p) {
        String type = p.getString("type");
        Vector pos = new Vector(p.getInt("x"), p.getInt("y"));
        Point screen = new Point(p.optInt("sx"), p.optInt("sy"));
        JSONObject result = new JSONObject();
        switch (type) {
            case "press":
                dragged = interactiveAt(pos);
                if (dragged != null)
                    dragged.elementPressed(null, screen, pos, sync);
                break;
            case "release":
                if (dragged != null)
                    dragged.elementReleased(null, screen, pos, sync);
                dragged = null;
                break;
            case "drag":
                if (dragged != null)
                    dragged.elementDragged(null, screen, pos, sync);
                break;
            case "click":
                VisualElement ve = interactiveAt(pos);
                if (ve != null && ve.getIOState() != null && ve.getIOState().getElement() instanceof RAMInterface) {
                    result.put("memory", memory(circuit.getElements().indexOf(ve)));
                } else if (ve != null) {
                    if (isMultiBitInput(ve)) {
                        result.put("editValue", describeInput(ve));
                    } else {
                        try {
                            ve.elementClicked(null, screen, pos, sync);
                        } catch (RuntimeException e) {
                            result.put("notice", Lang.get("msg_errorCalculatingStep"));
                        }
                    }
                }
                break;
            default:
                break;
        }
        dirty = true;
        return result;
    }

    private static boolean isMultiBitInput(VisualElement ve) {
        return ve.equalsDescription(In.DESCRIPTION) && ve.getElementAttributes().getBits() > 1;
    }

    private JSONObject describeInput(VisualElement ve) {
        IOState io = ve.getIOState();
        ObservableValue v = io.getOutput(0);
        JSONObject o = new JSONObject();
        o.put("element", circuit.getElements().indexOf(ve));
        o.put("label", ve.getElementAttributes().getLabel());
        o.put("bits", v.getBits());
        o.put("highZ", ve.getElementAttributes().get(Keys.IS_HIGH_Z));
        String[] text = new String[1];
        sync.read(() -> text[0] = new InValue(v).toString());
        o.put("value", text[0]);
        o.put("x", ve.getPos().x);
        o.put("y", ve.getPos().y);
        return o;
    }

    private Object setValue(int index, String text) throws Exception {
        VisualElement ve = circuit.getElements().get(index);
        IOState io = ve.getIOState();
        if (io == null)
            return null;
        ObservableValue v = io.getOutput(0);
        InValue iv = new InValue(text.trim());
        sync.modify(() -> {
            if (iv.isHighZ())
                v.setToHighZ();
            else
                v.setValue(iv.getValue());
        });
        dirty = true;
        return null;
    }

    /**
     * Makes the current input values the default values, like Digital's "Set input defaults".
     *
     * @return the modification
     */
    private Modification<Circuit> inputsToDefault() {
        Modifications.Builder<Circuit> b = new Modifications.Builder<>(Lang.get("menu_actualToDefault"));
        for (VisualElement ve : circuit.getElements())
            if (ve.equalsDescription(In.DESCRIPTION) && ve.getShape() instanceof InputShape) {
                ObservableValue ov = ((InputShape) ve.getShape()).getObservableValue();
                if (ov != null) {
                    InValue[] v = new InValue[1];
                    sync.read(() -> v[0] = new InValue(ov));
                    if (!v[0].equals(ve.getElementAttributes().get(Keys.INPUT_DEFAULT)))
                        b.add(new ModifyAttribute<>(ve, Keys.INPUT_DEFAULT, v[0]));
                }
            }
        return b.build();
    }

    /**
     * Records the current inputs and outputs as one test line, like Digital's
     * "Create behavior fixing test case".
     *
     * @return the number of recorded lines
     */
    private int addFixtureRow() {
        if (model.getInputs().isEmpty() || model.getOutputs().isEmpty())
            throw new IllegalStateException(Lang.get(model.getInputs().isEmpty() ? "err_analyseNoInputs" : "err_analyseNoOutputs"));
        StringBuilder line = new StringBuilder();
        sync.read(() -> {
            if (fixture.length() == 0) {
                StringBuilder head = new StringBuilder();
                for (Signal s : model.getInputs())
                    head.append(head.length() > 0 ? " " : "").append(s.getName());
                for (Signal s : model.getOutputs())
                    head.append(' ').append(s.getName());
                fixture.append(head).append('\n');
            }
            for (Signal s : model.getInputs())
                appendValue(line.append(line.length() > 0 ? " " : ""), s);
            for (Signal s : model.getOutputs())
                appendValue(line.append(' '), s);
        });
        fixture.append(line).append('\n');
        return ++fixtureRows;
    }

    private static void appendValue(StringBuilder sb, Signal s) {
        ObservableValue value = s.getValue();
        if (value.isHighZ())
            sb.append('Z');
        else if (value.getBits() <= 3)
            sb.append(value.getValue());
        else
            sb.append("0x").append(Long.toHexString(value.getValue()));
    }

    private String fixtureText() throws Exception {
        if (fixtureRows == 0)
            addFixtureRow();
        VisualElement tc = new VisualElement(TestCaseElement.DESCRIPTION.getName())
                .setShapeFactory(doc.getShapeFactory())
                .setAttribute(Keys.TESTDATA, new TestCaseDescription(fixture.toString()));
        ArrayList<de.neemann.digital.draw.elements.Movable> list = new ArrayList<>();
        list.add(tc);
        fixture.setLength(0);
        fixtureRows = 0;
        return EditTools.toClipboard(list);
    }

    /**
     * Starts an animated GIF: one picture per simulation step, like Digital's GIF export.
     */
    private Object gifStart(File file, int delayMs) throws java.io.IOException {
        gifStop();
        de.neemann.digital.draw.graphics.GraphicMinMax mm = new de.neemann.digital.draw.graphics.GraphicMinMax();
        circuit.drawTo(mm);
        gifOutput = new javax.imageio.stream.FileImageOutputStream(file);
        gifWriter = new de.neemann.digital.draw.gif.GifSequenceWriter(gifOutput, java.awt.image.BufferedImage.TYPE_INT_ARGB, delayMs, true);
        gifMinMax = mm;
        gifFrames = 0;
        writeGifFrame();
        return null;
    }

    private Object gifStop() throws java.io.IOException {
        if (gifWriter != null) {
            gifWriter.close();
            gifOutput.close();
            gifWriter = null;
            gifOutput = null;
        }
        dirty = true;
        return new JSONObject().put("frames", gifFrames);
    }

    private void writeGifFrame() {
        if (gifWriter == null)
            return;
        try {
            de.neemann.digital.draw.graphics.GraphicsImage gri = new de.neemann.digital.draw.graphics.GraphicsImage(null, "gif", 1);
            gri.setBoundingBox(gifMinMax.getMin(), gifMinMax.getMax());
            java.awt.Graphics gr = gri.getBufferedImage().getGraphics();
            gr.setColor(java.awt.Color.WHITE);
            gr.fillRect(0, 0, gri.getBufferedImage().getWidth(), gri.getBufferedImage().getHeight());
            de.neemann.digital.draw.graphics.linemerger.GraphicLineCollector glc = new de.neemann.digital.draw.graphics.linemerger.GraphicLineCollector();
            circuit.drawTo(glc);
            glc.drawTo(gri);
            circuit.drawTo(new de.neemann.digital.draw.graphics.linemerger.GraphicSkipLines(gri));
            gifWriter.writeToSequence(gri.getBufferedImage());
            gifFrames++;
            dirty = true;
        } catch (java.io.IOException e) {
            e.printStackTrace();
        }
    }

    private Object microStep() {
        if (model.needsUpdate())
            sync.modify(() -> model.doMicroStep(false));
        dirty = true;
        return frame(false);
    }

    private Object runToBreak() {
        Model.BreakInfo info = micro ? model.runToBreakMicro() : model.runToBreak();
        if (info != null)
            status = Lang.get("stat_clocks", info.getSteps(), info.getLabel());
        dirty = true;
        return frame(false);
    }

    private Object toggleClock() {
        if (realTimeClockRunning)
            return null;
        ArrayList<Clock> cl = model.getClocks();
        if (cl.size() == 1) {
            Runnable r = () -> {
                ObservableValue clkVal = cl.get(0).getClockOutput();
                clkVal.setBool(!clkVal.getBool());
            };
            if (micro)
                model.modifyWithoutDoStep(r);
            else
                model.modify(r);
        }
        dirty = true;
        return null;
    }

    private Object key(int code, boolean pressed) {
        de.neemann.digital.core.io.Button b = model.getButtonToMap(code);
        if (b != null)
            model.modify(() -> b.setPressed(pressed));
        dirty = true;
        return null;
    }

    /**
     * @return the model, null if not running
     */
    Model getModel() {
        return model;
    }
}
