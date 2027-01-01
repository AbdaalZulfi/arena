package com.abdaalrana.arena.games.mlbb.heroes;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.geom.Ellipse2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;

/**
 * A portrait as a square grid of ink, 0 (none) to 255 (full), for the posters' halftone dots (PLAN.md
 * 8.8). Moonton's portraits are 100 to 150 px, too small to show big; printed as dots they stay sharp.
 */
final class InkPrint {

    static final int SIZE = 74;
    /** The colour grid is coarser: it only tints the dots (user request 2026-12-17). */
    static final int COLOR_SIZE = 24;
    /**
     * How the inked paintings are drawn; part of their ETag. Bump it with any change to inked(), and the
     * app's INKED_VERSION with it (useArt.ts), so phones and browsers fetch the new drawing.
     */
    static final int INKED_VERSION = 2;
    /** An inked painting's side in px: twice the painting's, so the dots stay crisp on a phone. */
    static final int INKED_SIZE = 1000;
    /** Dots across an inked painting: about 2.6 points apart on a phone's match page. */
    static final int INKED_DOTS = 208;
    /** The portraits have a thin frame; leave it out. */
    private static final double EDGE = 0.04;

    private InkPrint() {
    }

    /** The picture without its frame, scaled to size × size; null when it can't be read. */
    private static BufferedImage scaled(byte[] picture, int size) throws IOException {
        return scaled(ImageIO.read(new ByteArrayInputStream(picture)), size, EDGE);
    }

    /** The picture scaled to size × size, less `edge` of it on every side; null for no picture. */
    private static BufferedImage scaled(BufferedImage in, int size, double edge) {
        if (in == null) return null;
        BufferedImage small = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = small.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        int x = (int) Math.round(in.getWidth() * edge);
        int y = (int) Math.round(in.getHeight() * edge);
        g.drawImage(in, 0, 0, size, size, x, y, in.getWidth() - x, in.getHeight() - y, null);
        g.dispose();
        return small;
    }

    /**
     * The picture's colours on a coarse grid, COLOR_SIZE × COLOR_SIZE points row by row, three bytes
     * (red, green, blue) each; null when it can't be read. The app tints the ink dots with it.
     */
    static byte[] colors(byte[] picture) throws IOException {
        return colors(picture, COLOR_SIZE);
    }

    /** The colours at another grid size (size × size points). */
    private static byte[] colors(byte[] picture, int size) throws IOException {
        return colors(scaled(picture, size), size);
    }

    private static byte[] colors(BufferedImage small, int size) {
        if (small == null) return null;
        byte[] out = new byte[size * size * 3];
        for (int i = 0; i < size * size; i++) {
            int rgb = small.getRGB(i % size, i / size);
            out[i * 3] = (byte) (rgb >> 16 & 255);
            out[i * 3 + 1] = (byte) (rgb >> 8 & 255);
            out[i * 3 + 2] = (byte) (rgb & 255);
        }
        return out;
    }

    /** The grid row by row, or null when the picture can't be read. */
    static byte[] of(byte[] picture) throws IOException {
        return of(picture, SIZE);
    }

    /** The ink at another grid size (size × size points). */
    private static byte[] of(byte[] picture, int size) throws IOException {
        return of(scaled(picture, size), size);
    }

    private static byte[] of(BufferedImage small, int size) {
        if (small == null) return null;

        double[] light = new double[size * size];
        for (int i = 0; i < light.length; i++) {
            int rgb = small.getRGB(i % size, i / size);
            light[i] = 0.30 * (rgb >> 16 & 255) + 0.59 * (rgb >> 8 & 255) + 0.11 * (rgb & 255);
        }
        // Stretch the contrast, ignoring the few darkest and lightest points.
        double[] sorted = light.clone();
        Arrays.sort(sorted);
        double low = sorted[(int) (sorted.length * 0.06)];
        double range = Math.max(1, sorted[(int) (sorted.length * 0.965)] - low);
        byte[] ink = new byte[light.length];
        for (int i = 0; i < ink.length; i++) ink[i] = (byte) Math.round(255 * Math.clamp((light[i] - low) / range, 0.0, 1.0));
        return ink;
    }

    /**
     * The painting with its ink printed on it, as one JPEG (user pick "C", 2026-12-17): the phone shows a
     * picture instead of drawing tens of thousands of dots. Each dot takes 60% of the painting's colour
     * under it at about 60% strength, sized by the ink there (the app shows it at 90%, as "C" was). darkInk: dark dots where the painting is dark (the
     * light theme); otherwise light dots where it is light (the dark theme). Null when it can't be read.
     */
    static byte[] inked(byte[] picture, boolean darkInk) throws IOException {
        BufferedImage in = ImageIO.read(new ByteArrayInputStream(picture));
        return in == null ? null : inked(in, darkInk);
    }

    /** The same for a painting already read (a framed one, VersusFrame). */
    static byte[] inked(BufferedImage in, boolean darkInk) throws IOException {
        BufferedImage out = scaled(in, INKED_SIZE, 0);
        int n = INKED_DOTS;
        BufferedImage grid = scaled(in, n, 0);
        byte[] ink = of(grid, n);
        byte[] color = colors(grid, n);

        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        int[] base = darkInk ? new int[] {0x11, 0x18, 0x27} : new int[] {0xF9, 0xFA, 0xFB};
        double cell = INKED_SIZE / (double) n;
        double biggest = cell * 1.12;
        for (int row = 0; row * cell * 0.705 < INKED_SIZE; row++) {
            for (int col = 0; col * cell < INKED_SIZE; col++) {
                double px = (col + (row % 2 == 1 ? 0.5 : 0)) * cell;
                double py = row * cell * 0.705;
                int gx = Math.min(n - 1, (int) (px / cell));
                int gy = Math.min(n - 1, (int) (py / cell));
                int i = gy * n + gx;
                double light = (ink[i] & 255) / 255.0;
                double d = biggest * Math.pow(darkInk ? 1 - light : light, 0.8);
                if (d < 0.6) continue;
                int r = (int) Math.round(base[0] * 0.4 + (color[i * 3] & 255) * 0.6);
                int gr = (int) Math.round(base[1] * 0.4 + (color[i * 3 + 1] & 255) * 0.6);
                int b = (int) Math.round(base[2] * 0.4 + (color[i * 3 + 2] & 255) * 0.6);
                g.setColor(new Color(r, gr, b, 155));
                g.fill(new Ellipse2D.Double(px - d / 2, py - d / 2, d, d));
            }
        }
        g.dispose();
        return jpeg(out);
    }

    static byte[] jpeg(BufferedImage out) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        param.setCompressionQuality(0.82f);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (MemoryCacheImageOutputStream stream = new MemoryCacheImageOutputStream(bytes)) {
            writer.setOutput(stream);
            writer.write(null, new IIOImage(out, null, null), param);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
