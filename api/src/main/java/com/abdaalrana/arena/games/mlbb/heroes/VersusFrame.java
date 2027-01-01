package com.abdaalrana.arena.games.mlbb.heroes;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;

/**
 * A painting framed for one half of the match page (owner 2027-01-01): the hero's face in the same place and
 * about the same size for every hero, whichever side of the painting Moonton drew it on. Where the painting runs
 * out before the frame does, it goes on: its edge is folded back in, closely packed, and turns to soft colour the
 * further out it gets, so no line shows where the painting stops. The painting itself isn't touched.
 */
final class VersusFrame {

    /** How frames are drawn; part of their ETag. Bump it with any change here, and the app's FRAME_VERSION with it (useArt.ts). */
    static final int VERSION = 1;
    /** Where the middle of every face is, as parts of the frame: the app puts that point in the middle of the half (HeroArt.tsx, FACE_AT). */
    static final double FACE_X = 0.5;
    static final double FACE_Y = 0.4;
    /** How tall a face is when the painting allows it, and how far a painting is made smaller or bigger for it. */
    private static final double FACE_TALL = 0.165;
    private static final double SMALLEST = 0.9;
    private static final double BIGGEST = 1.2;
    /**
     * How deep into the painting the part beyond its edge reaches for its colours, in parts of the painting. Little:
     * deeper, and a second hand or blade comes back at you. Less still above a head that is close to the top.
     */
    private static final double DEPTH = 0.03;
    private static final double LEAST = 0.004;
    /** How far beyond the edge the colours are fully soft, in parts of the painting. */
    private static final double SOFT = 0.12;
    private static final int SMALL = 22;

    private VersusFrame() {
    }

    /** A face in a painting: its middle and its height, chin to hairline, as parts of the painting (seed/mlbb/faces.csv). */
    record Face(double x, double y, double tall) {
        static final Face DEFAULT = new Face(0.5, 0.27, 0.16);
    }

    /** The painting in a size × size frame with the face in its place. */
    static BufferedImage of(BufferedImage painting, Face face, int size) {
        double side = size * Math.clamp(FACE_TALL / face.tall(), SMALLEST, BIGGEST);
        double left = size * FACE_X - face.x() * side;
        double top = size * FACE_Y - face.y() * side;
        int n = (int) Math.round(side);
        int[] sharp = pixels(painting, n);
        // Soft copies of the whole painting, each from a smaller one: colours without shapes.
        int[] soft = pixels(shrink(painting, SMALL), n);
        int[] half = pixels(shrink(painting, SMALL * 3), n);
        double above = Math.clamp((face.y() - 1.3 * face.tall()) / 2, LEAST, DEPTH);
        BufferedImage out = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
        int[] row = new int[size];
        for (int y = 0; y < size; y++) {
            double py = (y - top) / n;
            double beyondY = beyond(py);
            int sy = Math.clamp((int) (folded(py, above) * n), 0, n - 1) * n;
            for (int x = 0; x < size; x++) {
                double px = (x - left) / n;
                int at = sy + Math.clamp((int) (folded(px, DEPTH) * n), 0, n - 1);
                double far = Math.hypot(beyond(px), beyondY) / SOFT;
                row[x] = far <= 0 ? sharp[at] : far < 0.4 ? mix(sharp[at], half[at], far / 0.4) : mix(half[at], soft[at], Math.min(1, (far - 0.4) / 0.6));
            }
            out.setRGB(0, y, size, 1, row, 0, size);
        }
        return out;
    }

    /** How far outside the painting this is, 0 inside. */
    private static double beyond(double p) {
        return p < 0 ? -p : Math.max(0, p - 1);
    }

    /** Inside, the place itself; outside, folded back in, ever more slowly, never deeper than `depth` at the near edge. */
    private static double folded(double p, double depth) {
        if (p < 0) return depth * (1 - Math.exp(p / depth));
        if (p > 1) return 1 - DEPTH * (1 - Math.exp((1 - p) / DEPTH));
        return p;
    }

    private static int mix(int a, int b, double part) {
        int k = (int) Math.round(part * 256);
        int out = 0;
        for (int shift = 0; shift <= 16; shift += 8) out |= ((a >> shift & 255) * (256 - k) + (b >> shift & 255) * k >> 8) << shift;
        return out;
    }

    private static int[] pixels(BufferedImage in, int n) {
        return scaled(in, n, RenderingHints.VALUE_INTERPOLATION_BICUBIC).getRGB(0, 0, n, n, null, 0, n);
    }

    /** Smaller a step of two at a time, so every pixel counts. */
    private static BufferedImage shrink(BufferedImage in, int n) {
        BufferedImage now = in;
        while (now.getWidth() / 2 > n) now = scaled(now, now.getWidth() / 2, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        return scaled(now, n, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
    }

    private static BufferedImage scaled(BufferedImage in, int n, Object how) {
        BufferedImage out = new BufferedImage(n, n, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, how);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.drawImage(in, 0, 0, n, n, null);
        g.dispose();
        return out;
    }
}
