package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.games.mlbb.heroes.VersusFrame.Face;

/** Every face comes out in the same place, and the painting goes on past its own edges. */
class VersusFrameTest {

    /** A blue painting with a red face at this place. */
    private static BufferedImage painting(Face face) {
        BufferedImage img = new BufferedImage(500, 500, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(new Color(0x2040C0));
        g.fillRect(0, 0, 500, 500);
        g.setColor(new Color(0xE02020));
        int tall = (int) (face.tall() * 500);
        g.fillOval((int) (face.x() * 500) - tall / 2, (int) (face.y() * 500) - tall / 2, tall, tall);
        g.dispose();
        return img;
    }

    private static boolean red(int rgb) {
        return (rgb >> 16 & 255) > 150 && (rgb & 255) < 100;
    }

    @Test
    void putsEveryFaceInTheSamePlace() {
        // Gatotkaca's, Edith's and Nana's places: far right, far left, low and big.
        for (Face face : new Face[] {new Face(0.81, 0.3, 0.16), new Face(0.225, 0.2, 0.12), new Face(0.5, 0.535, 0.24), Face.DEFAULT}) {
            BufferedImage out = VersusFrame.of(painting(face), face, 400);
            long x = 0, y = 0, n = 0;
            for (int py = 0; py < 400; py++) for (int px = 0; px < 400; px++) if (red(out.getRGB(px, py))) {
                x += px;
                y += py;
                n++;
            }
            assertThat(n).as(face + " is there").isPositive();
            assertThat((double) x / n).as(face + " across").isBetween(400 * VersusFrame.FACE_X - 3, 400 * VersusFrame.FACE_X + 3);
            assertThat((double) y / n).as(face + " down").isBetween(400 * VersusFrame.FACE_Y - 3, 400 * VersusFrame.FACE_Y + 3);
        }
    }

    @Test
    void carriesThePaintingOnWhereItRunsOut() {
        Face face = new Face(0.81, 0.3, 0.16);
        BufferedImage out = VersusFrame.of(painting(face), face, 400);
        for (int[] at : new int[][] {{0, 0}, {399, 0}, {0, 399}, {399, 399}, {399, 200}, {200, 0}}) {
            int rgb = out.getRGB(at[0], at[1]);
            assertThat(rgb & 255).as("still the painting's blue at " + at[0] + "," + at[1]).isGreaterThan(120);
        }
    }

    @Test
    void knowsTheFacesAndHasAPlaceForANewHero() {
        FaceSpots spots = new FaceSpots();
        assertThat(spots.of("Gatotkaca").x()).isGreaterThan(0.7);
        assertThat(spots.of("Somebody New")).isEqualTo(Face.DEFAULT);
    }
}
