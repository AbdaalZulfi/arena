package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

/** A portrait becomes a grid of ink: light parts full, dark parts empty, whatever its contrast. */
class InkPrintTest {

    private static byte[] picture(String format) throws IOException {
        BufferedImage img = new BufferedImage(100, 100, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < 100; y++) for (int x = 0; x < 100; x++) img.setRGB(x, y, x < 50 ? 0x404040 : 0x909090);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, format, out);
        return out.toByteArray();
    }

    @Test
    void stretchesADullPictureToFullInk() throws IOException {
        for (String format : new String[] {"png", "jpg"}) {
            byte[] ink = InkPrint.of(picture(format));
            assertThat(ink).hasSize(InkPrint.SIZE * InkPrint.SIZE);
            int row = InkPrint.SIZE * (InkPrint.SIZE / 2);
            assertThat(ink[row + 5] & 255).as(format + " dark side").isLessThan(12);
            assertThat(ink[row + InkPrint.SIZE - 6] & 255).as(format + " light side").isGreaterThan(243);
        }
    }

    @Test
    void aPictureItCantReadIsNoPrint() throws IOException {
        assertThat(InkPrint.of(new byte[] {1, 2, 3, 4})).isNull();
        assertThat(InkPrint.colors(new byte[] {1, 2, 3, 4})).isNull();
    }

    @Test
    void printsAtAnyGridSize() throws IOException {
        byte[] ink = InkPrint.of(picture("png"), InkPrint.ART_SIZE);
        assertThat(ink).hasSize(InkPrint.ART_SIZE * InkPrint.ART_SIZE);
        int row = InkPrint.ART_SIZE * (InkPrint.ART_SIZE / 2);
        assertThat(ink[row + 5] & 255).isLessThan(12);
        assertThat(ink[row + InkPrint.ART_SIZE - 6] & 255).isGreaterThan(243);
        assertThat(InkPrint.colors(picture("png"), InkPrint.ART_COLOR_SIZE)).hasSize(InkPrint.ART_COLOR_SIZE * InkPrint.ART_COLOR_SIZE * 3);
    }

    @Test
    void keepsThePicturesColoursOnACoarseGrid() throws IOException {
        BufferedImage img = new BufferedImage(100, 100, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < 100; y++) for (int x = 0; x < 100; x++) img.setRGB(x, y, x < 50 ? 0xD03030 : 0x3050D0);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        byte[] color = InkPrint.colors(out.toByteArray());
        int n = InkPrint.COLOR_SIZE;
        assertThat(color).hasSize(n * n * 3);
        int left = ((n / 2) * n + 1) * 3;
        int right = ((n / 2) * n + n - 2) * 3;
        assertThat(color[left] & 255).as("red on the left").isGreaterThan(190);
        assertThat(color[left + 2] & 255).isLessThan(70);
        assertThat(color[right + 2] & 255).as("blue on the right").isGreaterThan(190);
        assertThat(color[right] & 255).isLessThan(70);
    }
}
