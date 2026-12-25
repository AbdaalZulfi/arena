package com.abdaalrana.arena.games.mlbb.heroes;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Optional;

import javax.imageio.ImageIO;

/**
 * A skill's icon made small before it is stored (2026-12-24): the app draws it at 44 px, and Moonton sends a
 * few of them (Eudora's, Freya's, Thamuz's) as 1.3 MB pictures, more than a stored picture may be. Anything
 * wider or taller than SIDE is drawn again at that size as a PNG, which keeps its clear corners.
 */
final class IconShrink {

    /** 44 px on a phone with three pixels to the point, and a little over. */
    static final int SIDE = 144;
    /** What a download may weigh before it is made small. */
    static final int SOURCE_MAX_BYTES = 4 * 1024 * 1024;
    /** What a stored picture may weigh (the table's own limit). */
    private static final int STORED_MAX_BYTES = 1024 * 1024;

    private IconShrink() {
    }

    /** The picture at SIDE px at most; as it came when it is already small; empty when it can't be made small enough. */
    static Optional<PortraitDownloader.Image> small(PortraitDownloader.Image image) {
        BufferedImage source = read(image.bytes());
        // Not something Java reads (a WebP): kept as it is when that is small enough to store.
        if (source == null) return image.bytes().length <= STORED_MAX_BYTES ? Optional.of(image) : Optional.empty();
        int longest = Math.max(source.getWidth(), source.getHeight());
        if (longest <= SIDE && image.bytes().length <= STORED_MAX_BYTES) return Optional.of(image);
        double scale = Math.min(1.0, (double) SIDE / longest);
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        BufferedImage drawn = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = drawn.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            // In two steps when it is much bigger: one big jump leaves a jagged picture.
            BufferedImage from = longest > SIDE * 3 ? halfway(source, width * 2, height * 2) : source;
            g.drawImage(from, 0, 0, width, height, null);
        } finally {
            g.dispose();
        }
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (!ImageIO.write(drawn, "png", out) || out.size() > STORED_MAX_BYTES) return Optional.empty();
            return Optional.of(new PortraitDownloader.Image("image/png", out.toByteArray()));
        } catch (IOException e) {
            return Optional.empty();
        }
    }

    private static BufferedImage halfway(BufferedImage source, int width, int height) {
        BufferedImage mid = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = mid.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(source, 0, 0, width, height, null);
        } finally {
            g.dispose();
        }
        return mid;
    }

    private static BufferedImage read(byte[] bytes) {
        try {
            return ImageIO.read(new ByteArrayInputStream(bytes));
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }
}
