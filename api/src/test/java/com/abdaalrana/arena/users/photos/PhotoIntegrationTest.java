package com.abdaalrana.arena.users.photos;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

import tools.jackson.databind.JsonNode;

class PhotoIntegrationTest extends IntegrationTest {

    private static byte[] picture() throws IOException {
        BufferedImage img = new BufferedImage(800, 600, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.ORANGE);
        g.fillRect(0, 0, 800, 600);
        g.dispose();
        return PhotoImagesTest.png(img);
    }

    private MvcTestResult upload(String uri, byte[] bytes, String token) {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(HttpMethod.PUT, uri)
                .file(new MockMultipartFile("file", "me.png", "image/png", bytes))
                .header("Authorization", "Bearer " + token));
    }

    private JsonNode member(League league, Long userId) {
        for (JsonNode m : read(get("/v1/leagues/" + league.id(), null)).get("members")) {
            if (m.get("userId").asLong() == userId) return m;
        }
        throw new IllegalStateException("no member " + userId);
    }

    @Test
    void aPlayerSetsChangesAndRemovesTheirPhoto() throws IOException {
        League league = newLeague();
        assertThat(member(league, league.a().userId()).get("photo").isNull()).isTrue();
        assertThat(upload("/v1/me/photo", picture(), league.a().token())).hasStatusOk();
        assertThat(member(league, league.a().userId()).get("photo").asInt()).isEqualTo(1);

        MvcTestResult image = get("/v1/photos/" + league.a().userId() + "?v=1", league.b().token());
        assertThat(image).hasStatusOk();
        assertThat(image.getResponse().getContentType()).isEqualTo("image/jpeg");
        assertThat(image.getResponse().getContentAsByteArray()[0] & 0xff).isEqualTo(0xff);
        // Signed-in only, like hero portraits.
        assertThat(get("/v1/photos/" + league.a().userId(), null)).hasStatus(401);

        assertThat(upload("/v1/me/photo", picture(), league.a().token())).hasStatusOk();
        assertThat(member(league, league.a().userId()).get("photo").asInt()).isEqualTo(2);

        assertThat(delete("/v1/me/photo", league.a().token())).hasStatusOk();
        assertThat(member(league, league.a().userId()).get("photo").isNull()).isTrue();
        assertThat(get("/v1/photos/" + league.a().userId(), league.b().token())).hasStatus(404);
    }

    @Test
    void tooBigOrNotAPictureIsRefused() throws IOException {
        League league = newLeague();
        assertError(upload("/v1/me/photo", new byte[PhotoService.MAX_BYTES + 1], league.a().token()), 400, "PHOTO_TOO_BIG");
        assertError(upload("/v1/me/photo", "not a picture".getBytes(), league.a().token()), 400, "PHOTO_FORMAT");
    }

    @Test
    void onlyTheAdminSetsAnotherPlayersPhoto() throws IOException {
        League league = newLeague();
        UserAccount noLogin = createPlayerWithoutLogin();
        assertError(upload("/v1/admin/users/" + noLogin.getId() + "/photo", picture(), league.a().token()), 403, "FORBIDDEN");
        assertThat(upload("/v1/admin/users/" + noLogin.getId() + "/photo", picture(), league.adminToken())).hasStatusOk();
        assertThat(get("/v1/photos/" + noLogin.getId(), league.a().token())).hasStatusOk();
        assertThat(delete("/v1/admin/users/" + noLogin.getId() + "/photo", league.adminToken())).hasStatusOk();
        assertThat(get("/v1/photos/" + noLogin.getId(), league.a().token())).hasStatus(404);
    }
}
