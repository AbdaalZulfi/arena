package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Optional;
import java.util.Random;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

class IconShrinkTest {

    private static byte[] png(int side, boolean noisy) throws IOException {
        BufferedImage image = new BufferedImage(side, side, BufferedImage.TYPE_INT_ARGB);
        if (noisy) {
            // Noise doesn't compress: this is what makes a picture heavy.
            Random random = new Random(7);
            for (int y = 0; y < side; y++) for (int x = 0; x < side; x++) image.setRGB(x, y, random.nextInt() | 0xFF000000);
        } else {
            Graphics2D g = image.createGraphics();
            g.setColor(Color.RED);
            g.fillOval(0, 0, side, side);
            g.dispose();
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    @Test
    void aBigPictureIsDrawnAgainSmallAndKeepsItsClearCorners() throws IOException {
        byte[] big = png(600, false);

        Optional<PortraitDownloader.Image> small = IconShrink.small(new PortraitDownloader.Image("image/png", big));

        assertThat(small).isPresent();
        BufferedImage drawn = ImageIO.read(new ByteArrayInputStream(small.get().bytes()));
        assertThat(drawn.getWidth()).isEqualTo(IconShrink.SIDE);
        assertThat(drawn.getHeight()).isEqualTo(IconShrink.SIDE);
        assertThat(small.get().contentType()).isEqualTo("image/png");
        // The corner outside the circle stays clear; the middle stays red.
        assertThat(drawn.getRGB(0, 0) >>> 24).isZero();
        assertThat(drawn.getRGB(IconShrink.SIDE / 2, IconShrink.SIDE / 2) >>> 24).isEqualTo(255);
    }

    @Test
    void aPictureOverAMegabyteBecomesOneThatCanBeStored() throws IOException {
        byte[] heavy = png(700, true);
        assertThat(heavy.length).isGreaterThan(1024 * 1024);

        Optional<PortraitDownloader.Image> small = IconShrink.small(new PortraitDownloader.Image("image/png", heavy));

        assertThat(small).isPresent();
        assertThat(small.get().bytes().length).isLessThan(200 * 1024);
    }

    @Test
    void aSmallPictureIsKeptAsItCame() throws IOException {
        PortraitDownloader.Image icon = new PortraitDownloader.Image("image/png", png(100, false));

        assertThat(IconShrink.small(icon)).containsSame(icon);
    }

    @Test
    void somethingJavaCannotReadIsKeptWhenSmallAndDroppedWhenHeavy() {
        PortraitDownloader.Image webp = new PortraitDownloader.Image("image/webp", "RIFF\0\0\0\0WEBPVP8 ".getBytes());
        PortraitDownloader.Image heavy = new PortraitDownloader.Image("image/webp", new byte[2 * 1024 * 1024]);

        assertThat(IconShrink.small(webp)).containsSame(webp);
        assertThat(IconShrink.small(heavy)).isEmpty();
    }
}
