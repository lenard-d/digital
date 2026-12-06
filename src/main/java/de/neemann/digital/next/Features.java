/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.analyse.ModelAnalyser;
import de.neemann.digital.analyse.SubstituteLibrary;
import de.neemann.digital.analyse.TruthTable;
import de.neemann.digital.analyse.expression.Expression;
import de.neemann.digital.analyse.expression.Variable;
import de.neemann.digital.analyse.expression.format.FormatToExpression;
import de.neemann.digital.analyse.expression.modify.ExpressionModifier;
import de.neemann.digital.analyse.expression.modify.NAnd;
import de.neemann.digital.analyse.expression.modify.NInputs;
import de.neemann.digital.analyse.expression.modify.NOr;
import de.neemann.digital.builder.circuit.CircuitBuilder;
import de.neemann.digital.core.ErrorDetector;
import de.neemann.digital.core.Model;
import de.neemann.digital.core.SpeedTest;
import de.neemann.digital.gui.Settings;
import de.neemann.digital.core.element.ElementAttributes;
import de.neemann.digital.core.element.ElementTypeDescription;
import de.neemann.digital.core.element.Key;
import de.neemann.digital.core.element.PinDescription;
import de.neemann.digital.data.Value;
import de.neemann.digital.draw.elements.Circuit;
import de.neemann.digital.draw.graphics.Export;
import de.neemann.digital.draw.graphics.GraphicSVG;
import de.neemann.digital.draw.graphics.GraphicsImage;
import de.neemann.digital.draw.graphics.SVGSettings;
import de.neemann.digital.draw.graphics.ColorKey;
import de.neemann.digital.draw.graphics.ColorScheme;
import de.neemann.digital.core.element.Keys;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.model.ModelCreator;
import de.neemann.digital.gui.components.karnaugh.KarnaughMap;
import de.neemann.digital.gui.components.table.BuilderExpressionCreator;
import de.neemann.digital.gui.components.table.ExpressionCreator;
import de.neemann.digital.gui.components.table.ExpressionListenerStore;
import de.neemann.digital.hdl.printer.CodePrinter;
import de.neemann.digital.hdl.verilog2.VerilogGenerator;
import de.neemann.digital.hdl.vhdl2.VHDLGenerator;
import de.neemann.digital.lang.Lang;
import de.neemann.digital.testing.MatchedValue;
import de.neemann.digital.testing.TestExecutor;
import de.neemann.digital.testing.TestResult;
import de.neemann.digital.testing.parser.TestRow;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Tests, analysis, export and component help. Each feature calls the same
 * core classes as the Swing dialogs of Digital.
 */
public final class Features {
    /**
     * Rows sent per test case. A test with more rows is still executed completely;
     * only the display is cut, and the summary counts all rows.
     */
    private static final int MAX_TEST_ROWS = 5000;
    /** Truth table rows sent to the user interface. 2^12 rows are still readable. */
    private static final int MAX_TABLE_ROWS = 4096;
    private static final String DOC_ID = "docId";
    private static final String NAME = "name";
    private static final String DESCRIPTION = "description";

    private Features() {
    }

    /**
     * Registers the request handlers
     *
     * @param sidecar  the sidecar
     * @param handlers the handler map
     */
    static void register(Sidecar sidecar, Map<String, Sidecar.Handler> handlers) {
        handlers.put("test.run", p -> runTests(sidecar.doc(p)));
        handlers.put("analyse.run", p -> analyse(sidecar.doc(p)));
        handlers.put("analyse.createCircuit", p -> {
            DocumentSession d = sidecar.doc(p);
            Circuit c = synthesize(d, p.optString("mode", "normal"));
            return sidecar.addDocument(c, d.getFile() == null ? null : d.getFile().getParentFile());
        });
        handlers.put("export.image", p -> {
            DocumentSession d = sidecar.doc(p);
            File f = new File(p.getString("path"));
            String kind = p.getString("kind");
            switch (kind) {
                case "svg":
                    new Export(d.getCircuit(), GraphicSVG::new).export(f);
                    break;
                case "png":
                    new Export(d.getCircuit(), out -> new GraphicsImage(out, "PNG", 1)).export(f);
                    break;
                default:
                    new Export(d.getCircuit(), out -> new GraphicsImage(out, "PNG", 2)).export(f);
                    break;
            }
            return null;
        });
        handlers.put("export.hdl", p -> {
            DocumentSession d = sidecar.doc(p);
            File f = new File(p.getString("path"));
            new ModelCreator(d.getCircuit(), d.getLibrary()).createModel(false).close();
            if (p.getString("kind").equals("vhdl")) {
                try (VHDLGenerator g = new VHDLGenerator(d.getLibrary(), new CodePrinter(f))) {
                    g.export(d.getCircuit());
                }
            } else {
                try (VerilogGenerator g = new VerilogGenerator(d.getLibrary(), new CodePrinter(f))) {
                    g.export(d.getCircuit());
                }
            }
            return null;
        });
        handlers.put("lib.help", p -> help(sidecar.library(p), p.getString(NAME)));
        handlers.put("analyse.stats", p -> stats(sidecar.doc(p)));
        handlers.put("analyse.pathLen", p -> {
            DocumentSession d = sidecar.doc(p);
            Model model = new ModelCreator(d.getCircuit(), d.getLibrary()).createModel(false);
            try {
                return new JSONObject().put("value", new ModelAnalyser(model).calcMaxPathLen());
            } finally {
                model.close();
            }
        });
        handlers.put("analyse.speed", p -> {
            DocumentSession d = sidecar.doc(p);
            Model model = new ModelCreator(d.getCircuit(), d.getLibrary()).createModel(false);
            try {
                double hz = new SpeedTest(model).calculate();
                return new JSONObject().put("value", hz);
            } finally {
                model.close();
                d.getCircuit().clearState();
            }
        });
        handlers.put("svgSettings.get", p -> new JSONObject()
                .put("title", Lang.get("menu_exportSVGSettings"))
                .put("attrs", AttributeCodec.describe(SVGSettings.getInstance().getKeys(), SVGSettings.getInstance().getAttributes(), null)));
        handlers.put("svgSettings.set", p -> {
            ElementAttributes modified = new ElementAttributes(SVGSettings.getInstance().getAttributes());
            AttributeCodec.apply(SVGSettings.getInstance().getKeys(), p.getJSONObject("values"), modified);
            SVGSettings.getInstance().getAttributes().getValuesFrom(modified);
            return new JSONObject().put("restart", false);
        });
        handlers.put("lib.reload", p -> {
            DocumentSession d = sidecar.doc(p);
            d.getLibrary().updateEntries();
            d.getCircuit().clearState();
            return LibraryCatalog.tree(d.getLibrary(), d.getShapeFactory());
        });
        handlers.put("settings.ui", p -> uiSettings());
        handlers.put("settings.get", p -> new JSONObject()
                .put("title", Lang.get("menu_editSettings"))
                .put("attrs", AttributeCodec.describe(Settings.getInstance().getKeys(), Settings.getInstance().getAttributes(), null)));
        handlers.put("settings.set", p -> {
            ElementAttributes modified = new ElementAttributes(Settings.getInstance().getAttributes());
            AttributeCodec.apply(Settings.getInstance().getKeys(), p.getJSONObject("values"), modified);
            ColorScheme.updateCustomColorScheme(modified);
            boolean restart = Settings.getInstance().requiresRestart(modified);
            Settings.getInstance().getAttributes().getValuesFrom(modified);
            return new JSONObject().put("restart", restart);
        });
        handlers.put("classic.open", p -> {
            String java = new File(new File(System.getProperty("java.home"), "bin"), "java").getPath();
            String jar = new File(Features.class.getProtectionDomain().getCodeSource().getLocation().toURI()).getPath();
            ArrayList<String> cmd = new ArrayList<>();
            cmd.add(java);
            cmd.add("-Ddigital.settingsFile=" + System.getProperty("digital.settingsFile", ".digitalnext.cfg"));
            cmd.add("-cp");
            cmd.add(jar);
            cmd.add(ClassicWindow.class.getName());
            cmd.add(p.getString("mode"));
            if (p.has("path"))
                cmd.add(p.getString("path"));
            // the child must not write into the protocol stream on stdout
            new ProcessBuilder(cmd).redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.INHERIT).start();
            return null;
        });
    }

    /**
     * Settings that change the new interface: color scheme, grid and font scaling.
     */
    private static JSONObject uiSettings() {
        Settings st = Settings.getInstance();
        ColorScheme.ColorSchemes chosen = st.get(ColorScheme.COLOR_SCHEME);
        JSONObject colors = new JSONObject();
        if (chosen != ColorScheme.ColorSchemes.DEFAULT) {
            ColorScheme cs = chosen.getScheme();
            for (ColorKey k : ColorKey.values()) {
                java.awt.Color c = cs.getColor(k);
                colors.put("--dig-" + k.name().toLowerCase(java.util.Locale.ROOT).replace('_', '-'),
                        String.format(java.util.Locale.ROOT, "rgba(%d,%d,%d,%.3f)", c.getRed(), c.getGreen(), c.getBlue(), c.getAlpha() / 255.0));
            }
        }
        return new JSONObject()
                .put("colorScheme", chosen.name())
                .put("colors", colors)
                .put("grid", st.get(Keys.SETTINGS_GRID))
                .put("fontScaling", st.get(Keys.SETTINGS_FONT_SCALING));
    }

    private static JSONObject runTests(DocumentSession d) throws Exception {
        Circuit circuit = d.getCircuit();
        List<Circuit.TestCase> cases = new ArrayList<>(circuit.getTestCases());
        Collections.sort(cases);
        JSONArray arr = new JSONArray();
        for (Circuit.TestCase tc : cases) {
            JSONObject c = new JSONObject();
            c.put(NAME, tc.getLabel().isEmpty() ? Lang.get("elem_Testcase") : tc.getLabel());
            try {
                ErrorDetector errorDetector = new ErrorDetector();
                TestResult tr = new TestExecutor(tc, circuit, d.getLibrary()).addObserver(errorDetector).execute();
                errorDetector.check();
                encodeResult(c, tr);
            } catch (Exception e) {
                c.put("passed", false);
                c.put("error", ErrorText.of(e));
                c.put("names", new JSONArray());
                c.put("rows", new JSONArray());
                c.put("total", 0);
                c.put("failed", 0);
            }
            arr.put(c);
        }
        return new JSONObject().put("cases", arr);
    }

    private static void encodeResult(JSONObject c, TestResult tr) {
        JSONArray names = new JSONArray();
        for (int i = 0; i < tr.getValueTable().getColumns(); i++)
            names.put(tr.getValueTable().getColumnName(i));
        JSONArray rows = new JSONArray();
        int total = 0;
        int failed = 0;
        for (TestRow row : tr.getValueTable()) {
            total++;
            boolean ok = true;
            JSONArray cells = new JSONArray();
            for (Value v : row.getValues()) {
                JSONObject cell = new JSONObject();
                if (v instanceof MatchedValue) {
                    MatchedValue mv = (MatchedValue) v;
                    cell.put("v", new Value(mv).toString());
                    cell.put("exp", mv.getExpected().toString());
                    cell.put("ok", mv.isPassed());
                    if (!mv.isPassed()) ok = false;
                } else {
                    cell.put("v", v.toString());
                    cell.put("ok", true);
                }
                cells.put(cell);
            }
            if (!ok) failed++;
            if (rows.length() < MAX_TEST_ROWS) {
                JSONObject r = new JSONObject().put("cells", cells).put("ok", ok);
                if (row.getDescription() != null)
                    r.put("desc", row.getDescription());
                rows.put(r);
            }
        }
        c.put("passed", tr.allPassed());
        c.put("names", names);
        c.put("rows", rows);
        c.put("total", total);
        c.put("failed", failed);
        c.put("truncated", tr.toManyResults() || total > MAX_TEST_ROWS);
    }

    static TruthTable truthTableOf(DocumentSession d) throws Exception {
        Model model = new ModelCreator(d.getCircuit(), new SubstituteLibrary(d.getLibrary())).createModel(false);
        try {
            model.checkForInvalidSignals();
            return new ModelAnalyser(model).analyse();
        } finally {
            model.close();
        }
    }

    private static JSONObject analyse(DocumentSession d) throws Exception {
        return describeTable(truthTableOf(d));
    }

    /**
     * Describes a truth table with its minimized expressions and K-maps
     *
     * @param tt the table
     * @return the JSON object
     */
    static JSONObject describeTable(TruthTable tt) {
        JSONObject o = new JSONObject();
        o.put("inputs", new JSONArray(tt.getVarNames()));
        o.put("outputs", new JSONArray(tt.getResultNames()));
        JSONArray rows = new JSONArray();
        o.put("rowsTotal", tt.getRows());
        for (int r = 0; r < Math.min(tt.getRows(), MAX_TABLE_ROWS); r++) {
            JSONArray row = new JSONArray();
            for (int c = 0; c < tt.getCols(); c++) {
                int v = tt.getValue(r, c);
                row.put(v > 1 ? "x" : Integer.toString(v));
            }
            rows.put(row);
        }
        o.put("rows", rows);

        JSONArray exprs = new JSONArray();
        JSONArray kmaps = new JSONArray();
        o.put("expressions", exprs);
        o.put("kmaps", kmaps);
        ExpressionListenerStore store = new ExpressionListenerStore(null);
        try {
            new ExpressionCreator(tt).create(store);
        } catch (Exception e) {
            o.put("exprError", ErrorText.of(e));
            return o;
        }
        FormatToExpression fmt = FormatToExpression.getDefaultFormat();
        for (ExpressionListenerStore.Result r : store.getResults()) {
            exprs.put(new JSONObject().put(NAME, r.getName()).put("expr", fmt.format(r.getExpression())));
            int n = tt.getVars().size();
            if (n >= 2 && n <= 4 && kmaps.length() < tt.getResultCount())
                kmaps.put(kmap(tt, r.getName(), r.getExpression()));
        }
        return o;
    }

    private static JSONObject kmap(TruthTable tt, String output, Expression expr) {
        JSONObject o = new JSONObject();
        o.put("output", output);
        ArrayList<Variable> vars = tt.getVars();
        try {
            KarnaughMap k = new KarnaughMap(vars, expr);
            int result = tt.getResultNames().indexOf(output);
            o.put("vars", new JSONArray(tt.getVarNames()));
            o.put("width", k.getColumns());
            o.put("height", k.getRows());
            JSONArray cells = new JSONArray();
            for (KarnaughMap.Cell c : k.getCells()) {
                int v = result >= 0 ? tt.getResult(result).get(c.getBoolTableRow()).asInt() : 0;
                cells.put(new JSONObject().put("row", c.getRow()).put("col", c.getCol()).put("value", v > 1 ? "x" : Integer.toString(v)));
            }
            o.put("cells", cells);
            o.put("headerTop", headerLabels(vars, k.getColumns(), k.getHeaderTop(), k.getHeaderBottom()));
            o.put("headerLeft", headerLabels(vars, k.getRows(), k.getHeaderLeft(), k.getHeaderRight()));
            JSONArray covers = new JSONArray();
            int color = 0;
            for (KarnaughMap.Cover cover : k) {
                for (int r = 0; r < k.getRows(); r++)
                    for (int c = 0; c < k.getColumns(); c++)
                        if (k.getCell(r, c).contains(cover))
                            covers.put(new JSONObject().put("row", r).put("col", c).put("w", 1).put("h", 1).put("color", color));
                color++;
            }
            o.put("covers", mergeCovers(covers));
        } catch (Exception e) {
            o.put("width", 0).put("height", 0).put("cells", new JSONArray()).put("covers", new JSONArray())
                    .put("headerTop", new JSONArray()).put("headerLeft", new JSONArray()).put("vars", new JSONArray());
        }
        return o;
    }

    /** Merges the single cells of each cover into rectangles where they touch. */
    private static JSONArray mergeCovers(JSONArray cells) {
        JSONArray out = new JSONArray();
        java.util.TreeMap<Integer, List<int[]>> byColor = new java.util.TreeMap<>();
        for (int i = 0; i < cells.length(); i++) {
            JSONObject c = cells.getJSONObject(i);
            byColor.computeIfAbsent(c.getInt("color"), k -> new ArrayList<>()).add(new int[]{c.getInt("row"), c.getInt("col")});
        }
        for (Map.Entry<Integer, List<int[]>> e : byColor.entrySet()) {
            List<int[]> list = e.getValue();
            boolean[] used = new boolean[list.size()];
            for (int i = 0; i < list.size(); i++) {
                if (used[i]) continue;
                // grow a group of touching cells
                ArrayList<int[]> group = new ArrayList<>();
                ArrayList<Integer> stack = new ArrayList<>();
                stack.add(i);
                used[i] = true;
                while (!stack.isEmpty()) {
                    int[] a = list.get(stack.remove(stack.size() - 1));
                    group.add(a);
                    for (int j = 0; j < list.size(); j++) {
                        int[] b = list.get(j);
                        if (!used[j] && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) == 1) {
                            used[j] = true;
                            stack.add(j);
                        }
                    }
                }
                int r0 = Integer.MAX_VALUE;
                int c0 = Integer.MAX_VALUE;
                int r1 = -1;
                int c1 = -1;
                for (int[] g : group) {
                    r0 = Math.min(r0, g[0]);
                    c0 = Math.min(c0, g[1]);
                    r1 = Math.max(r1, g[0]);
                    c1 = Math.max(c1, g[1]);
                }
                out.put(new JSONObject().put("row", r0).put("col", c0).put("w", c1 - c0 + 1).put("h", r1 - r0 + 1).put("color", e.getKey()));
            }
        }
        return out;
    }

    private static JSONArray headerLabels(ArrayList<Variable> vars, int count, KarnaughMap.Header a, KarnaughMap.Header b) {
        JSONArray labels = new JSONArray();
        for (int i = 0; i < count; i++) {
            StringBuilder sb = new StringBuilder();
            for (KarnaughMap.Header h : new KarnaughMap.Header[]{a, b}) {
                if (h == null || i >= h.size()) continue;
                if (sb.length() > 0) sb.append(' ');
                String name = vars.get(h.getVar()).getIdentifier();
                sb.append(h.getInvert(i) ? "¬" + name : name);
            }
            labels.put(sb.toString());
        }
        return labels;
    }

    private static Circuit synthesize(DocumentSession d, String mode) throws Exception {
        return synthesize(truthTableOf(d), d.getShapeFactory(), mode);
    }

    /**
     * Creates a circuit from a truth table, like Digital's "Create circuit" menu
     *
     * @param tt           the table
     * @param shapeFactory the shape factory
     * @param mode         normal, nand, nor or two
     * @return the circuit
     * @throws Exception Exception
     */
    static Circuit synthesize(TruthTable tt, de.neemann.digital.draw.shapes.ShapeFactory shapeFactory, String mode) throws Exception {
        ExpressionListenerStore store = new ExpressionListenerStore(null);
        new ExpressionCreator(tt).create(store);
        ExpressionModifier[] mods;
        switch (mode) {
            case "nand":
                mods = new ExpressionModifier[]{new NAnd()};
                break;
            case "nor":
                mods = new ExpressionModifier[]{new NOr()};
                break;
            case "two":
                mods = new ExpressionModifier[]{new NInputs(2)};
                break;
            case "three":
                mods = new ExpressionModifier[]{new NInputs(3)};
                break;
            default:
                mods = new ExpressionModifier[]{ExpressionModifier.IDENTITY};
        }
        boolean jk = mode.equals("jk");
        CircuitBuilder builder = new CircuitBuilder(shapeFactory, tt.getVars())
                .setUseJK(jk)
                .setUseLUTs(mode.equals("lut"))
                .setModelAnalyzerInfo(tt.getModelAnalyzerInfo());
        new BuilderExpressionCreator(builder, mods).setUseJKOptimizer(jk).create(store);
        return builder.createCircuit();
    }

    private static JSONObject help(ElementLibrary library, String name) throws Exception {
        ElementTypeDescription d = library.getElementType(name);
        ElementAttributes attr = new ElementAttributes();
        JSONObject o = new JSONObject();
        o.put("title", d.getTranslatedName());
        o.put(DESCRIPTION, d.getDescription(attr));
        JSONArray in = new JSONArray();
        try {
            for (PinDescription p : d.getInputDescription(attr))
                in.put(new JSONObject().put(NAME, p.getName()).put(DESCRIPTION, p.getDescription()));
        } catch (Exception e) {
            // element without fixed inputs
        }
        JSONArray out = new JSONArray();
        try {
            for (PinDescription p : d.getOutputDescriptions(attr))
                out.put(new JSONObject().put(NAME, p.getName()).put(DESCRIPTION, p.getDescription()));
        } catch (Exception e) {
            // element without fixed outputs
        }
        JSONArray attrs = new JSONArray();
        for (Key k : d.getAttributeList())
            attrs.put(new JSONObject().put(NAME, k.getName()).put(DESCRIPTION, k.getDescription()));
        o.put("inputs", in);
        o.put("outputs", out);
        o.put("attrs", attrs);
        return o;
    }

    private static JSONObject stats(DocumentSession d) throws Exception {
        Model model = new ModelCreator(d.getCircuit(), d.getLibrary()).createModel(false);
        try {
            de.neemann.digital.core.stats.Statistics s = new de.neemann.digital.core.stats.Statistics(model);
            JSONArray rows = new JSONArray();
            for (int r = 0; r < s.getTableModel().getRowCount(); r++) {
                JSONArray row = new JSONArray();
                for (int c = 0; c < s.getTableModel().getColumnCount(); c++)
                    row.put(String.valueOf(s.getTableModel().getValueAt(r, c)));
                rows.put(row);
            }
            JSONArray head = new JSONArray();
            for (int c = 0; c < s.getTableModel().getColumnCount(); c++)
                head.put(s.getTableModel().getColumnName(c));
            return new JSONObject().put("head", head).put("rows", rows);
        } finally {
            model.close();
        }
    }
}
