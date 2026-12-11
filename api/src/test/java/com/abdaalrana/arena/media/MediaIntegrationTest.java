package com.abdaalrana.arena.media;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

class MediaIntegrationTest extends IntegrationTest {

    @Autowired
    private ImageStore store;

    @Test
    void aPlayerUploadsTheirOwnPhotoWhichIsResizedAndServedForever() throws IOException {
        UserAccount player = createUser(UserRole.PLAYER);
        String token = accessToken(player);

        MvcTestResult uploaded = upload("/v1/media/person/" + player.getPersonId(), png(1200, 800), token);
        assertThat(uploaded).hasStatusOk();
        String url = read(uploaded).get("url").asString();
        assertThat(url).startsWith("https://arena.test/uploads/people/" + player.getPersonId() + "-").endsWith(".jpg");

        String path = url.substring("https://arena.test".length());
        MvcTestResult served = get(path, null);
        assertThat(served).hasStatusOk();
        assertThat(served.getResponse().getContentType()).isEqualTo("image/jpeg");
        assertThat(served.getResponse().getHeader("Cache-Control")).contains("immutable");
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(served.getResponse().getContentAsByteArray()));
        assertThat(image.getWidth()).isEqualTo(512);
        assertThat(image.getHeight()).isEqualTo(341);

        assertThat(read(get("/v1/people", null)).toString()).contains(url);

        assertThat(delete("/v1/media/person/" + player.getPersonId(), token)).hasStatusOk();
        assertThat(get(path, null)).hasStatus(404);
    }

    @Test
    void onlyYourOwnPhotoUnlessYouAreTheAdmin() throws IOException {
        UserAccount player = createUser(UserRole.PLAYER);
        UserAccount other = createUser(UserRole.PLAYER);
        assertError(upload("/v1/media/person/" + other.getPersonId(), png(10, 10), accessToken(player)), 403, "FORBIDDEN");
        assertThat(upload("/v1/media/person/" + other.getPersonId(), png(10, 10), accessToken(createUser(UserRole.ADMIN))))
                .hasStatusOk();
        assertError(upload("/v1/media/person/" + other.getPersonId(), png(10, 10), null), 401, "UNAUTHORIZED");
    }

    @Test
    void heroPicturesAreAdminOnly() throws IOException {
        seed.run();
        long brody = characters.findByGameIdAndName("mlbb", "Brody").orElseThrow().getId();
        assertError(upload("/v1/media/character/" + brody, png(64, 64), accessToken(createUser(UserRole.PLAYER))), 403,
                "FORBIDDEN");
        MvcTestResult ok = upload("/v1/media/character/" + brody, png(64, 64), accessToken(createUser(UserRole.ADMIN)));
        assertThat(ok).hasStatusOk();
        assertThat(read(ok).get("url").asString()).contains("/uploads/characters/" + brody + "-");
    }

    @Test
    void contentIsCheckedNotTheFileName() {
        UserAccount player = createUser(UserRole.PLAYER);
        MockMultipartFile fake = new MockMultipartFile("file", "photo.jpg", "image/jpeg", "not a picture".getBytes());
        MvcTestResult result = mvc.post().uri("/v1/media/person/" + player.getPersonId()).multipart().file(fake)
                .header("Authorization", "Bearer " + accessToken(player)).exchange();
        assertError(result, 415, "BAD_IMAGE");
    }

    @Test
    void nothingOutsidePeopleAndCharactersIsServed() throws IOException {
        Path secret = store.root().resolve("portraits/mlbb/1.webp");
        Files.createDirectories(secret.getParent());
        Files.writeString(secret, "official art");
        assertThat(get("/uploads/portraits/mlbb/1.webp", null).getResponse().getStatus()).isIn(401, 404);
        assertThat(get("/uploads/../application.yml", null).getResponse().getStatus()).isIn(400, 401, 404);
    }

    private MvcTestResult upload(String uri, byte[] bytes, String token) {
        var req = mvc.post().uri(uri).multipart().file(new MockMultipartFile("file", "x.png", "image/png", bytes));
        if (token != null) req = req.header("Authorization", "Bearer " + token);
        return req.exchange();
    }

    private static byte[] png(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = image.createGraphics();
        g.setColor(new Color(240, 189, 79));
        g.fillRect(0, 0, width, height);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }
}
