/*
 * Copyright (c) 2026 Helmut Neemann, Digital Next contributors
 * Use of this source code is governed by the GPL v3 license
 * that can be found in the LICENSE file.
 */
package de.neemann.digital.draw.graphics;

import de.neemann.digital.core.element.Keys;

import java.awt.Color;
import java.awt.Font;
import java.util.Locale;

/**
 * Renders drawing operations to an SVG fragment without a document header.
 * Colors that come from the color scheme are written as CSS variables
 * (for example <code>var(--dig-wire)</code>), so the user interface can switch
 * between light and dark themes without a new render.
 * Used by the Digital Next sidecar.
 */
public final class GraphicSVGFragment extends Graphic {
    /**
     * Digital's default fill for custom components. It is replaced by a theme color,
     * so subcircuits look calm in light and dark mode. Colors the user chose stay as they are.
     */
    private static final Color DEFAULT_PART_BACKGROUND = Keys.BACKGROUND_COLOR.getDefault();
    private final StringBuilder sb = new StringBuilder();
    private final GraphicSVG.TextStyle textStyle = new TextFormatSVG();

    /**
     * @return the SVG fragment and clears the buffer
     */
    public String take() {
        String s = sb.toString();
        sb.setLength(0);
        return s;
    }

    @Override
    public void drawLine(VectorInterface p1, VectorInterface p2, Style style) {
        sb.append("<line x1=\"").append(num(p1.getXFloat())).append("\" y1=\"").append(num(p1.getYFloat()))
                .append("\" x2=\"").append(num(p2.getXFloat())).append("\" y2=\"").append(num(p2.getYFloat()))
                .append("\" style=\"stroke:").append(color(style)).append(";stroke-width:").append(style.getThickness())
                .append(";stroke-linecap:square")
                .append(alpha(style, "stroke-opacity"))
                .append(dash(style)).append("\"/>");
    }

    @Override
    public void drawPolygon(Polygon p, Style style) {
        sb.append("<path d=\"").append(p).append("\" style=\"");
        if (style.isFilled() && p.isClosed()) {
            sb.append("stroke:").append(color(style)).append(";stroke-width:").append(style.getThickness())
                    .append(";fill:").append(color(style)).append(alpha(style, "fill-opacity"));
            if (p.getEvenOdd())
                sb.append(";fill-rule:evenodd");
        } else {
            int w = style.getThickness();
            if (w == 0)
                w = Style.THIN.getThickness();
            sb.append("stroke:").append(color(style)).append(";stroke-width:").append(w).append(";fill:none");
        }
        sb.append(dash(style)).append("\"/>");
    }

    @Override
    public void drawCircle(VectorInterface p1, VectorInterface p2, Style style) {
        VectorInterface c = p1.add(p2).div(2);
        double r = Math.abs(p2.sub(p1).getXFloat()) / 2.0;
        sb.append("<circle cx=\"").append(num(c.getXFloat())).append("\" cy=\"").append(num(c.getYFloat()))
                .append("\" r=\"").append(num(r)).append("\" style=\"stroke:").append(color(style))
                .append(";stroke-width:").append(style.getThickness());
        if (style.isFilled())
            sb.append(";fill:").append(color(style)).append(alpha(style, "fill-opacity"));
        else
            sb.append(";fill:none");
        sb.append(dash(style)).append("\"/>");
    }

    @Override
    public void drawCircleHighlight(VectorInterface p1, VectorInterface p2, Style style) {
        // highlighting is drawn by the user interface
    }

    @Override
    public void drawText(VectorInterface p1, VectorInterface p2, VectorInterface p3, String text, Orientation orientation, Style style) {
        if (text == null || text.length() == 0) return;

        String formatted = textStyle.format(text, style);

        boolean rotateText = false;
        if (p1.getY() == p2.getY()) {
            if (p1.getX() > p2.getX())
                orientation = orientation.rot(2);
        } else {
            if (p1.getY() < p2.getY())
                orientation = orientation.rot(2);
            else
                orientation = orientation.rot(0);
            rotateText = true;
        }

        VectorFloat p = new VectorFloat(p1);
        int oy = GraphicSwing.getMirrorYOrientation(orientation, p1, p2, p3);
        switch (oy) {
            case 1:
                p = p.add(new VectorFloat(0, style.getFontSize() / 2f - style.getFontSize() / 8f));
                break;
            case 2:
                p = p.add(new VectorFloat(0, style.getFontSize() * 3 / 4f));
                break;
            default:
                break;
        }

        sb.append("<text text-anchor=\"").append(anchor(orientation.getX()))
                .append("\" x=\"").append(num(p.getXFloat())).append("\" y=\"").append(num(p.getYFloat()))
                .append("\" style=\"fill:").append(color(style)).append(";font-size:").append(style.getFontSize()).append("px");
        if (style.getFontStyle() == Font.ITALIC)
            sb.append(";font-style:italic");
        else if (style.getFontStyle() == Font.BOLD)
            sb.append(";font-weight:bold");
        sb.append('"');
        if (rotateText)
            sb.append(" transform=\"rotate(-90,").append(num(p1.getXFloat())).append(',').append(num(p1.getYFloat())).append(")\"");
        sb.append('>').append(formatted).append("</text>");
    }

    @Override
    public void openGroup() {
        sb.append("<g>");
    }

    @Override
    public void closeGroup() {
        sb.append("</g>");
    }

    private static String anchor(int x) {
        switch (x) {
            case 1:
                return "middle";
            case 2:
                return "end";
            default:
                return "start";
        }
    }

    private static String color(Style style) {
        ColorKey key = style.getColorKey();
        if (key != null)
            return "var(--dig-" + key.name().toLowerCase(Locale.ROOT).replace('_', '-') + ")";
        Color c = style.getColor();
        if (DEFAULT_PART_BACKGROUND.equals(c))
            return "var(--dig-part-background)";
        if (c == null)
            return "currentColor";
        return String.format(Locale.ROOT, "#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue());
    }

    private static String alpha(Style style, String property) {
        if (style.getColorKey() != null || DEFAULT_PART_BACKGROUND.equals(style.getColor()))
            return "";
        Color c = style.getColor();
        if (c == null || c.getAlpha() == 255)
            return "";
        return ";" + property + ":" + num(c.getAlpha() / 255.0);
    }

    private static String dash(Style style) {
        float[] d = style.getDash();
        if (d == null)
            return "";
        StringBuilder s = new StringBuilder(";stroke-dasharray:");
        for (int i = 0; i < d.length; i++) {
            if (i > 0) s.append(',');
            s.append(num(d[i]));
        }
        return s.toString();
    }

    private static String num(double v) {
        long l = Math.round(v);
        if (Math.abs(v - l) < 1e-6)
            return Long.toString(l);
        return String.format(Locale.ROOT, "%.2f", v);
    }
}
