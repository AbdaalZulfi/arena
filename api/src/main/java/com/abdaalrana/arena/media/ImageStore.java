package com.abdaalrana.arena.media;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.HexFormat;
import java.util.Iterator;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.auth.Secrets;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ArenaProperties;

import net.coobird.thumbnailator.Thumbnails;

/**
 * Stores uploaded pictures under UPLOAD_DIR (PLAN.md 6.3): checks the content (not the file name),
 * resizes to fit 512 px, re-encodes as JPEG and names the file by its content hash so it can be
 * cached forever. Only the people/ and characters/ folders are ever served publicly.
 */
@Component
public class ImageStore {

    static final long MAX_BYTES = 5L * 1024 * 1024;
    static final int MAX_SIDE = 512;
    /** Refuse decompression bombs before decoding: 40 megapixels is far beyond any phone photo. */
    static final long MAX_PIXELS = 40_000_000L;

    public enum Folder {
        PEOPLE("people"), CHARACTERS("characters");

        final String dir;

        Folder(String dir) {
            this.dir = dir;
        }
    }

    private final Path root;

    public ImageStore(ArenaProperties props) {
        this.root = Path.of(props.uploadDir() == null ? "uploads" : props.uploadDir()).toAbsolutePath().normalize();
        try {
            for (Folder f : Folder.values()) Files.createDirectories(root.resolve(f.dir));
        } catch (IOException e) {
            throw new UncheckedIOException("Can't create upload folders under " + root, e);
        }
    }

    public Path root() {
        return root;
    }

    /** Saves the picture and returns its path relative to UPLOAD_DIR, e.g. "people/3-1a2b3c4d5e6f.jpg". */
    public String store(Folder folder, long ownerId, byte[] upload) {
        if (upload.length == 0) throw ApiException.badRequest("BAD_IMAGE", "The file is empty.");
        if (upload.length > MAX_BYTES) {
            throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "FILE_TOO_LARGE", "Pictures can be at most 5 MB.");
        }
        if (!looksLikeImage(upload)) {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "BAD_IMAGE", "Use a JPEG, PNG or WebP picture.");
        }
        BufferedImage image = decode(upload);
        byte[] jpeg = resizeToJpeg(image);
        String hash = HexFormat.of().formatHex(Secrets.sha256Bytes(jpeg)).substring(0, 12);
        String relative = folder.dir + "/" + ownerId + "-" + hash + ".jpg";
        Path target = resolve(relative);
        try {
            Path tmp = Files.createTempFile(target.getParent(), ".upload-", ".tmp");
            Files.write(tmp, jpeg);
            Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            throw new UncheckedIOException("Can't save picture", e);
        }
        return relative;
    }

    public void delete(String relative) {
        if (relative == null) return;
        try {
            Files.deleteIfExists(resolve(relative));
        } catch (IOException e) {
            // A leftover file is harmless; the database no longer points at it.
        }
    }

    private Path resolve(String relative) {
        Path p = root.resolve(relative).normalize();
        if (!p.startsWith(root)) throw new IllegalArgumentException("Path escapes the upload folder");
        return p;
    }

    /** Magic bytes: JPEG FF D8 FF, PNG 89 50 4E 47, WebP "RIFF....WEBP". */
    static boolean looksLikeImage(byte[] b) {
        boolean jpeg = b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF;
        boolean png = b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
        boolean webp = b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P';
        return jpeg || png || webp;
    }

    private static BufferedImage decode(byte[] bytes) {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) throw badImage();
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                if (pixels > MAX_PIXELS) throw badImage();
                BufferedImage image = reader.read(0);
                if (image == null) throw badImage();
                return image;
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException e) {
            if (e instanceof ApiException api) throw api;
            throw badImage();
        }
    }

    private static byte[] resizeToJpeg(BufferedImage image) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var builder = Thumbnails.of(image);
            if (image.getWidth() <= MAX_SIDE && image.getHeight() <= MAX_SIDE) builder.scale(1.0);
            else builder.size(MAX_SIDE, MAX_SIDE).keepAspectRatio(true);
            builder.imageType(BufferedImage.TYPE_INT_RGB).outputFormat("jpg").outputQuality(0.85).toOutputStream(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static ApiException badImage() {
        return new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "BAD_IMAGE", "That picture couldn't be read.");
    }
}
