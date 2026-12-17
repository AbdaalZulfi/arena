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
    void inksAPaintingIntoOneBigPicture() throws IOException {
        for (boolean dark : new boolean[] {true, false}) {
            byte[] jpeg = InkPrint.inked(picture("png"), dark);
            BufferedImage out = ImageIO.read(new java.io.ByteArrayInputStream(jpeg));
            assertThat(out.getWidth()).isEqualTo(InkPrint.INKED_SIZE);
            assertThat(out.getHeight()).isEqualTo(InkPrint.INKED_SIZE);
        }
        // Dark ink lands on the dark half, light ink on the light half: the other half stays clean.
        BufferedImage darkInk = ImageIO.read(new java.io.ByteArrayInputStream(InkPrint.inked(picture("png"), true)));
        BufferedImage lightInk = ImageIO.read(new java.io.ByteArrayInputStream(InkPrint.inked(picture("png"), false)));
        assertThat(spread(darkInk, 50, 450)).isGreaterThan(spread(darkInk, 550, 950));
        assertThat(spread(lightInk, 550, 950)).isGreaterThan(spread(lightInk, 50, 450));
        assertThat(InkPrint.inked(new byte[] {1, 2, 3, 4}, true)).isNull();
    }

    /** How much the brightness varies across a band of columns: dots make it vary, a flat colour doesn't. */
    private static double spread(BufferedImage img, int from, int to) {
        double sum = 0, sq = 0;
        int n = 0;
        for (int y = 300; y < 700; y += 3) {
            for (int x = from; x < to; x += 3) {
                int rgb = img.getRGB(x, y);
                double l = 0.3 * (rgb >> 16 & 255) + 0.59 * (rgb >> 8 & 255) + 0.11 * (rgb & 255);
                sum += l;
                sq += l * l;
                n++;
            }
        }
        double mean = sum / n;
        return sq / n - mean * mean;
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
