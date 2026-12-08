/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.next;

import de.neemann.digital.core.element.ElementAttributes;
import de.neemann.digital.core.element.ElementTypeDescription;
import de.neemann.digital.core.element.Key;
import de.neemann.digital.core.element.PinDescription;
import de.neemann.digital.core.element.Rotation;
import de.neemann.digital.core.io.InValue;
import de.neemann.digital.core.memory.DataField;
import de.neemann.digital.draw.graphics.ColorKey;
import de.neemann.digital.draw.graphics.ColorScheme;
import de.neemann.digital.draw.model.InverterConfig;
import de.neemann.digital.testing.TestCaseDescription;
import de.neemann.digital.lang.Lang;
import de.neemann.gui.language.Language;
import org.json.JSONArray;
import org.json.JSONObject;

import java.awt.Color;
import java.io.File;
import java.util.List;
import java.util.Locale;

/**
 * Converts element attributes to JSON and back.
 * The JSON form describes each attribute with its type, so the user interface
 * can build an editor for it.
 */
public final class AttributeCodec {
    private static final String TYPE = "type";
    private static final String VALUE = "value";

    private AttributeCodec() {
    }

    /**
     * Describes a list of keys and their values
     *
     * @param keys        the keys
     * @param attr        the attributes
     * @param description the element type, may be null
     * @return the JSON array
     */
    @SuppressWarnings("unchecked")
    public static JSONArray describe(List<Key> keys, ElementAttributes attr, ElementTypeDescription description) {
        JSONArray arr = new JSONArray();
        for (Key key : keys) {
            JSONObject o = new JSONObject();
            o.put("key", key.getKey());
            o.put("name", key.getName());
            o.put("description", key.getDescription());
            o.put("secondary", key.isSecondary());
            o.put("panel", key.getPanelId() == null ? JSONObject.NULL : key.getPanelId());
            Key dep = key.getDependsOn();
            boolean enabled = true;
            if (dep != null) {
                o.put("dependsOn", dep.getKey());
                Key.CheckEnabled ce = key.getCheckEnabled();
                if (ce != null)
                    enabled = ce.isEnabled(attr.get(dep));
            }
            o.put("enabled", enabled);
            encodeValue(o, key, attr.get(key), attr, description);
            arr.put(o);
        }
        return arr;
    }

    @SuppressWarnings("unchecked")
    private static void encodeValue(JSONObject o, Key key, Object value, ElementAttributes attr, ElementTypeDescription description) {
        if (key instanceof Key.KeyEnum) {
            Key.KeyEnum ke = (Key.KeyEnum) key;
            o.put(TYPE, "enum");
            JSONArray opts = new JSONArray();
            Enum[] values = ke.getValues();
            String[] names = ke.getNames();
            for (int i = 0; i < values.length; i++)
                opts.put(new JSONObject().put(VALUE, values[i].name()).put("label", names[i]));
            o.put("options", opts);
            o.put(VALUE, ((Enum) value).name());
        } else if (key instanceof Key.KeyInteger) {
            Key.KeyInteger ki = (Key.KeyInteger) key;
            o.put(TYPE, "int");
            o.put(VALUE, value);
            if (ki.getComboBoxValues() != null)
                o.put("suggestions", new JSONArray(ki.getComboBoxValues()));
            if (ki.isMinOrMaxSet()) {
                o.put("min", ki.getMin());
                o.put("max", ki.getMax());
            }
        } else if (key instanceof Key.LongString) {
            o.put(TYPE, "text");
            o.put(VALUE, value);
        } else if (value instanceof Boolean) {
            o.put(TYPE, "bool");
            o.put(VALUE, value);
        } else if (value instanceof Long) {
            o.put(TYPE, "long");
            o.put(VALUE, value);
        } else if (value instanceof Integer) {
            o.put(TYPE, "int");
            o.put(VALUE, value);
        } else if (value instanceof String) {
            o.put(TYPE, "string");
            o.put(VALUE, value);
        } else if (value instanceof InValue) {
            o.put(TYPE, "invalue");
            o.put(VALUE, value.toString());
        } else if (value instanceof Color) {
            Color c = (Color) value;
            o.put(TYPE, "color");
            o.put(VALUE, String.format(Locale.ROOT, "#%02x%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue(), c.getAlpha()));
            Object def = key.getDefault();
            if (def instanceof Color) {
                Color d = (Color) def;
                o.put("isDefault", c.equals(d));
                o.put("default", String.format(Locale.ROOT, "#%02x%02x%02x%02x", d.getRed(), d.getGreen(), d.getBlue(), d.getAlpha()));
            }
        } else if (value instanceof Language) {
            o.put(TYPE, "enum");
            JSONArray opts = new JSONArray();
            for (Language l : Lang.getBundle().getSupportedLanguages())
                opts.put(new JSONObject().put(VALUE, l.getName()).put("label", l.toString()));
            o.put("options", opts);
            o.put(VALUE, ((Language) value).getName());
        } else if (value instanceof ColorScheme) {
            ColorScheme cs = (ColorScheme) value;
            o.put(TYPE, "colorscheme");
            JSONObject colors = new JSONObject();
            for (ColorKey k : ColorKey.values())
                colors.put(k.name(), hex(cs.getColor(k)));
            o.put(VALUE, colors);
        } else if (value instanceof File) {
            o.put(TYPE, "file");
            o.put(VALUE, ((File) value).getPath());
            if (key instanceof Key.KeyFile)
                o.put("directory", ((Key.KeyFile) key).isDirectoryOnly());
        } else if (value instanceof Rotation) {
            o.put(TYPE, "rotation");
            o.put(VALUE, ((Rotation) value).getRotation());
        } else if (value instanceof DataField) {
            o.put(TYPE, "data");
            DataField df = new DataField((DataField) value);
            df.trim();
            JSONArray data = new JSONArray();
            for (long l : df.getData())
                data.put(Long.toHexString(l));
            o.put(VALUE, data);
        } else if (value instanceof TestCaseDescription) {
            o.put(TYPE, "testcase");
            o.put(VALUE, ((TestCaseDescription) value).getDataString());
        } else if (value instanceof InverterConfig) {
            InverterConfig ic = (InverterConfig) value;
            o.put(TYPE, "inverter");
            JSONArray available = new JSONArray();
            JSONArray inverted = new JSONArray();
            if (description != null) {
                try {
                    for (PinDescription pd : description.getInputDescription(attr)) {
                        available.put(pd.getName());
                        if (ic.contains(pd.getName()))
                            inverted.put(pd.getName());
                    }
                } catch (Exception e) {
                    // no inputs available
                }
            }
            o.put("options", available);
            o.put(VALUE, inverted);
        } else {
            o.put(TYPE, "unsupported");
            o.put(VALUE, value == null ? "" : value.toString());
        }
    }

    /**
     * Applies JSON values to attributes
     *
     * @param keys   the allowed keys
     * @param values the JSON values, key to value
     * @param attr   the attributes to modify
     * @throws Exception if a value can not be parsed
     */
    @SuppressWarnings("unchecked")
    public static void apply(List<Key> keys, JSONObject values, ElementAttributes attr) throws Exception {
        for (Key key : keys) {
            if (!values.has(key.getKey()))
                continue;
            Object json = values.get(key.getKey());
            Object old = attr.get(key);
            Object value = decode(key, old, json);
            if (value != null)
                attr.set(key, value);
        }
    }

    @SuppressWarnings("unchecked")
    private static Object decode(Key key, Object old, Object json) throws Exception {
        if (key instanceof Key.KeyEnum) {
            String name = json.toString();
            for (Enum e : ((Key.KeyEnum<?>) key).getValues())
                if (e.name().equals(name))
                    return e;
            return null;
        }
        if (old instanceof Boolean)
            return toBool(json);
        if (old instanceof Integer) {
            int v = ((Number) json).intValue();
            if (key instanceof Key.KeyInteger && ((Key.KeyInteger) key).isMinOrMaxSet()) {
                Key.KeyInteger ki = (Key.KeyInteger) key;
                v = Math.max(ki.getMin(), Math.min(ki.getMax(), v));
            }
            return v;
        }
        if (old instanceof Long)
            return ((Number) json).longValue();
        if (old instanceof String)
            return json.toString();
        if (old instanceof InValue)
            return new InValue(json.toString());
        if (old instanceof Color)
            return parseColor(json.toString());
        if (old instanceof File)
            return new File(json.toString());
        if (old instanceof Language) {
            for (Language l : Lang.getBundle().getSupportedLanguages())
                if (l.getName().equals(json.toString()))
                    return l;
            return null;
        }
        if (old instanceof ColorScheme) {
            ColorScheme.Builder b = new ColorScheme.Builder((ColorScheme) old);
            JSONObject colors = (JSONObject) json;
            for (ColorKey k : ColorKey.values())
                if (colors.has(k.name()))
                    b.set(k, parseColor(colors.getString(k.name())));
            return b.build();
        }
        if (old instanceof Rotation)
            return new Rotation(((Number) json).intValue());
        if (old instanceof DataField) {
            JSONArray arr = (JSONArray) json;
            long[] data = new long[arr.length()];
            for (int i = 0; i < data.length; i++)
                data[i] = Long.parseUnsignedLong(arr.getString(i).trim(), 16);
            return new DataField(data);
        }
        if (old instanceof TestCaseDescription)
            return new TestCaseDescription(json.toString());
        if (old instanceof InverterConfig) {
            InverterConfig.Builder b = new InverterConfig.Builder();
            JSONArray arr = (JSONArray) json;
            for (int i = 0; i < arr.length(); i++)
                b.add(arr.getString(i));
            return b.build();
        }
        return null;
    }

    private static String hex(Color c) {
        return String.format(Locale.ROOT, "#%02x%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue(), c.getAlpha());
    }

    private static boolean toBool(Object json) {
        if (json instanceof Boolean)
            return (Boolean) json;
        return Boolean.parseBoolean(json.toString());
    }

    private static Color parseColor(String s) {
        String h = s.startsWith("#") ? s.substring(1) : s;
        int r = Integer.parseInt(h.substring(0, 2), 16);
        int g = Integer.parseInt(h.substring(2, 4), 16);
        int b = Integer.parseInt(h.substring(4, 6), 16);
        int a = h.length() >= 8 ? Integer.parseInt(h.substring(6, 8), 16) : 255;
        return new Color(r, g, b, a);
    }
}
