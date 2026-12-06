/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.analyse.TruthTable;
import de.neemann.digital.analyse.format.TruthTableFormatter;
import de.neemann.digital.analyse.format.TruthTableFormatterCSV;
import de.neemann.digital.analyse.format.TruthTableFormatterHex;
import de.neemann.digital.analyse.format.TruthTableFormatterLaTeX;
import de.neemann.digital.analyse.format.TruthTableFormatterTestCase;
import de.neemann.digital.analyse.expression.Expression;
import de.neemann.digital.analyse.expression.Variable;
import de.neemann.digital.analyse.expression.NamedExpression;
import de.neemann.digital.analyse.parser.Parser;
import de.neemann.digital.builder.circuit.CircuitBuilder;
import de.neemann.digital.draw.library.ElementLibrary;
import de.neemann.digital.draw.shapes.ShapeFactory;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/**
 * Editable truth tables: create a table, change outputs, add or remove columns,
 * see the minimized expressions and K-maps at once, and create a circuit from it.
 * Replaces Digital's truth table window. Also turns typed expressions into circuits.
 */
public final class Tables {
    private static final String TABLE_ID = "tableId";
    /** Largest table that can be edited cell by cell; 2^10 rows. */
    private static final int MAX_INPUTS = 10;

    private final HashMap<Integer, TruthTable> tables = new HashMap<>();
    private final ShapeFactory shapeFactory = new ShapeFactory(new ElementLibrary());
    private int nextId = 1;

    /**
     * Registers the request handlers
     *
     * @param sidecar  the sidecar
     * @param handlers the handler map
     * @return the table sessions
     */
    static Tables register(Sidecar sidecar, Map<String, Sidecar.Handler> handlers) {
        Tables t = new Tables();
        handlers.put("table.new", p -> {
            TruthTable tt = new TruthTable();
            int inputs = Math.max(1, Math.min(MAX_INPUTS, p.optInt("inputs", 3)));
            for (int i = 0; i < inputs; i++)
                tt.addVariable();
            for (int i = 0; i < Math.max(1, p.optInt("outputs", 1)); i++)
                tt.addResult();
            return t.add(tt);
        });
        handlers.put("table.fromCircuit", p -> {
            DocumentSession d = sidecar.doc(p);
            return t.add(Features.truthTableOf(d).createDeepCopy());
        });
        handlers.put("table.set", p -> {
            TruthTable tt = t.get(p);
            int col = tt.getVars().size() + p.getInt("output");
            String v = p.getString("value");
            tt.setValue(p.getInt("row"), col, v.equals("x") ? 2 : Integer.parseInt(v));
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.setColumn", p -> {
            TruthTable tt = t.get(p);
            int col = tt.getVars().size() + p.getInt("output");
            int v = p.getString("value").equals("x") ? 2 : Integer.parseInt(p.getString("value"));
            for (int r = 0; r < tt.getRows(); r++)
                tt.setValue(r, col, v);
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.rename", p -> {
            TruthTable tt = t.get(p);
            String name = p.getString("name").trim();
            if (!name.isEmpty())
                tt.setColumnName(p.getInt("column"), name);
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.addInput", p -> {
            TruthTable tt = t.get(p);
            if (tt.getVars().size() < MAX_INPUTS)
                tt.addVariable();
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.removeInput", p -> {
            TruthTable tt = t.get(p);
            if (tt.getVars().size() > 1) {
                ArrayList<Variable> vars = new ArrayList<>(tt.getVars());
                vars.remove(vars.size() - 1);
                t.tables.put(p.getInt(TABLE_ID), new TruthTable(vars, tt));
            }
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.addOutput", p -> {
            t.get(p).addResult();
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.removeOutput", p -> {
            TruthTable tt = t.get(p);
            if (tt.getResultCount() > 1)
                tt.removeResult(p.getInt("output"));
            return t.describe(p.getInt(TABLE_ID));
        });
        handlers.put("table.save", p -> {
            t.get(p).save(new File(p.getString("path")));
            return null;
        });
        handlers.put("table.export", p -> {
            TruthTable tt = t.get(p);
            TruthTableFormatter f;
            switch (p.getString("format")) {
                case "csv":
                    f = new TruthTableFormatterCSV();
                    break;
                case "latex":
                    f = new TruthTableFormatterLaTeX();
                    break;
                case "hex":
                    f = new TruthTableFormatterHex();
                    break;
                default:
                    f = new TruthTableFormatterTestCase(tt.getModelAnalyzerInfo());
                    break;
            }
            String text = f.format(tt);
            if (p.has("path"))
                java.nio.file.Files.write(new File(p.getString("path")).toPath(), text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return new JSONObject().put("text", text);
        });
        handlers.put("table.open", p -> t.add(TruthTable.readFromFile(new File(p.getString("path")))));
        handlers.put("table.createCircuit", p ->
                sidecar.addDocument(Features.synthesize(t.get(p), t.shapeFactory, p.optString("mode", "normal")), null));
        handlers.put("table.close", p -> {
            t.tables.remove(p.getInt(TABLE_ID));
            return null;
        });
        handlers.put("expr.createCircuit", p -> {
            ArrayList<Expression> list = new Parser(p.getString("text")).parse();
            CircuitBuilder cb = new CircuitBuilder(t.shapeFactory);
            int n = 0;
            for (Expression e : list) {
                if (e instanceof NamedExpression)
                    cb.addCombinatorial(((NamedExpression) e).getName(), ((NamedExpression) e).getExpression());
                else
                    cb.addCombinatorial(list.size() == 1 ? "Y" : "Y" + n, e);
                n++;
            }
            return sidecar.addDocument(cb.createCircuit(), null);
        });
        return t;
    }

    /**
     * Adds a table session
     *
     * @param tt the table
     * @return the description of the new table
     */
    JSONObject add(TruthTable tt) {
        int id = nextId++;
        tables.put(id, tt);
        return describe(id);
    }

    private TruthTable get(JSONObject p) {
        TruthTable tt = tables.get(p.getInt(TABLE_ID));
        if (tt == null)
            throw new IllegalArgumentException("unknown table");
        return tt;
    }

    private JSONObject describe(int id) {
        JSONObject o = Features.describeTable(tables.get(id));
        o.put(TABLE_ID, id);
        return o;
    }
}
