package com.abdaalrana.arena.users.photos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.common.ApiException;

class PhotoImagesTest {

    static byte[] png(BufferedImage img) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    private static BufferedImage read(byte[] jpeg) throws IOException {
        return ImageIO.read(new ByteArrayInputStream(jpeg));
    }

    @Test
    void aBigPictureComesOutA512SquareJpegKeepingTheCentre() throws IOException {
        // 4000 x 3000: red bands left and right, green in the middle square.
        BufferedImage img = new BufferedImage(4000, 3000, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.RED);
        g.fillRect(0, 0, 4000, 3000);
        g.setColor(Color.GREEN);
        g.fillRect(500, 0, 3000, 3000);
        g.dispose();
        byte[] out = PhotoImages.square(png(img));
        assertThat(out[0] & 0xff).isEqualTo(0xff); // JPEG starts FF D8
        assertThat(out[1] & 0xff).isEqualTo(0xd8);
        BufferedImage result = read(out);
        assertThat(result.getWidth()).isEqualTo(512);
        assertThat(result.getHeight()).isEqualTo(512);
        Color corner = new Color(result.getRGB(4, 4));
        assertThat(corner.getGreen()).isGreaterThan(200);
        assertThat(corner.getRed()).isLessThan(60);
    }

    @Test
    void transparencySitsOnTheDarkBackground() throws IOException {
        BufferedImage img = new BufferedImage(600, 600, BufferedImage.TYPE_INT_ARGB); // fully transparent
        Color c = new Color(read(PhotoImages.square(png(img))).getRGB(256, 256));
        assertThat(c.getRed()).isBetween(0x08, 0x1a);
        assertThat(c.getBlue()).isBetween(0x20, 0x2e);
    }

    @Test
    void notAPictureIsRefused() {
        assertThatThrownBy(() -> PhotoImages.square("hello".getBytes()))
                .isInstanceOf(ApiException.class)
                .hasFieldOrPropertyWithValue("code", "PHOTO_FORMAT");
    }
}
