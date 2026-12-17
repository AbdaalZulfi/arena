package com.abdaalrana.arena.users.photos;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;

import com.abdaalrana.arena.common.ApiException;

/**
 * A profile photo as Arena keeps it: the centre square of the picture, 512 px, a fresh JPEG. Re-encoding
 * keeps only the pixels, so nothing hidden in the uploaded file (location, camera) survives.
 */
public final class PhotoImages {

    public static final int SIZE = 512;
    /** Behind transparent parts of a PNG: the dark background (tokens.ts bg). */
    private static final Color BACKDROP = new Color(0x11, 0x18, 0x27);

    private PhotoImages() {
    }

    public static byte[] square(byte[] input) {
        BufferedImage source;
        try {
            source = ImageIO.read(new ByteArrayInputStream(input));
        } catch (IOException | RuntimeException e) {
            source = null;
        }
        if (source == null || source.getWidth() < 1 || source.getHeight() < 1) {
            throw ApiException.badRequest("PHOTO_FORMAT", "Pick a JPEG or PNG photo.");
        }
        int side = Math.min(source.getWidth(), source.getHeight());
        int x = (source.getWidth() - side) / 2;
        int y = (source.getHeight() - side) / 2;
        BufferedImage out = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        try {
            g.setColor(BACKDROP);
            g.fillRect(0, 0, SIZE, SIZE);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.drawImage(halve(source.getSubimage(x, y, side, side)), 0, 0, SIZE, SIZE, null);
        } finally {
            g.dispose();
        }
        return jpeg(out);
    }

    /** Big pictures are halved step by step first, so the final bicubic pass doesn't alias. */
    private static BufferedImage halve(BufferedImage img) {
        BufferedImage cur = img;
        while (cur.getWidth() >= SIZE * 2) {
            int w = cur.getWidth() / 2;
            BufferedImage next = new BufferedImage(w, w, BufferedImage.TYPE_INT_ARGB);
            Graphics2D g = next.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(cur, 0, 0, w, w, null);
            g.dispose();
            cur = next;
        }
        return cur;
    }

    private static byte[] jpeg(BufferedImage img) {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (MemoryCacheImageOutputStream out = new MemoryCacheImageOutputStream(bytes)) {
            writer.setOutput(out);
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(0.85f);
            writer.write(null, new IIOImage(img, null, null), param);
        } catch (IOException e) {
            throw new IllegalStateException("Can't write a JPEG", e);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
