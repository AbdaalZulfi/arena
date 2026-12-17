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
    /** The portraits have a thin frame; leave it out. */
    private static final double EDGE = 0.04;

    private InkPrint() {
    }

    /** The grid row by row, or null when the picture can't be read. */
    static byte[] of(byte[] picture) throws IOException {
        BufferedImage in = ImageIO.read(new ByteArrayInputStream(picture));
        if (in == null) return null;
        BufferedImage small = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = small.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        int x = (int) Math.round(in.getWidth() * EDGE);
        int y = (int) Math.round(in.getHeight() * EDGE);
        g.drawImage(in, 0, 0, SIZE, SIZE, x, y, in.getWidth() - x, in.getHeight() - y, null);
        g.dispose();

        double[] light = new double[SIZE * SIZE];
        for (int i = 0; i < light.length; i++) {
            int rgb = small.getRGB(i % SIZE, i / SIZE);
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
