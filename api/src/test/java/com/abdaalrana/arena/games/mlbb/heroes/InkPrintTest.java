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
    }
}
