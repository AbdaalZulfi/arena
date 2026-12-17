package com.abdaalrana.arena.games.mlbb.connector;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

/** The picture type comes from the file's first bytes; the header is ignored. No network. */
class HttpPortraitDownloaderTest {

    private static byte[] bytes(int... b) {
        byte[] out = new byte[b.length];
        for (int i = 0; i < b.length; i++) out[i] = (byte) b[i];
        return out;
    }

    @Test
    void knowsJpegPngAndWebpByTheirFirstBytes() {
        assertThat(HttpPortraitDownloader.sniff(bytes(0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10))).isEqualTo("image/jpeg");
        assertThat(HttpPortraitDownloader.sniff(bytes(0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0))).isEqualTo("image/png");
        assertThat(HttpPortraitDownloader.sniff("RIFF\0\0\0\0WEBPVP8 ".getBytes(StandardCharsets.ISO_8859_1))).isEqualTo("image/webp");
    }

    @Test
    void refusesAnythingElse() {
        assertThat(HttpPortraitDownloader.sniff("<html><body>".getBytes(StandardCharsets.UTF_8))).isNull();
        assertThat(HttpPortraitDownloader.sniff("GIF89a......".getBytes(StandardCharsets.UTF_8))).isNull();
        assertThat(HttpPortraitDownloader.sniff("RIFF\0\0\0\0WAVEfmt ".getBytes(StandardCharsets.ISO_8859_1))).isNull();
        assertThat(HttpPortraitDownloader.sniff(bytes(0xFF, 0xD8))).isNull();
        assertThat(HttpPortraitDownloader.sniff(new byte[0])).isNull();
    }
}
