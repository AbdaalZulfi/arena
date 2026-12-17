package com.abdaalrana.arena.games.mlbb.heroes;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Arrays;

import javax.imageio.ImageIO;

/**
 * A portrait as a square grid of ink, 0 (none) to 255 (full), for the posters' halftone dots (PLAN.md
 * 8.8). Moonton's portraits are 100 to 150 px, too small to show big; printed as dots they stay sharp.
 */
final class InkPrint {

    static final int SIZE = 74;
    /** The colour grid is coarser: it only tints the dots (user request 2026-12-17). */
    static final int COLOR_SIZE = 24;
    /** The 500 px painting carries far more detail: a finer grid for the match page's big prints. */
    static final int ART_SIZE = 160;
    static final int ART_COLOR_SIZE = 48;
    /** The portraits have a thin frame; leave it out. */
    private static final double EDGE = 0.04;

    private InkPrint() {
    }

    /** The picture without its frame, scaled to size × size; null when it can't be read. */
    private static BufferedImage scaled(byte[] picture, int size) throws IOException {
        BufferedImage in = ImageIO.read(new ByteArrayInputStream(picture));
        if (in == null) return null;
        BufferedImage small = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = small.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        int x = (int) Math.round(in.getWidth() * EDGE);
        int y = (int) Math.round(in.getHeight() * EDGE);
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
    static byte[] colors(byte[] picture, int size) throws IOException {
        BufferedImage small = scaled(picture, size);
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
    static byte[] of(byte[] picture, int size) throws IOException {
        BufferedImage small = scaled(picture, size);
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
}
