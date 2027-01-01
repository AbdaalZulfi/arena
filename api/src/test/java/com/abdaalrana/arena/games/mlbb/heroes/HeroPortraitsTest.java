package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

/** Portraits are downloaded once into our database and served only to signed-in users (PLAN.md 10). */
@Transactional // rolled back: the shared database keeps its heroes portrait-free
class HeroPortraitsTest extends IntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 1, 2, 3};

    @Autowired
    private PortraitRepository portraits;

    @Autowired
    private ArtRepository art;

    @Autowired
    private TransactionTemplate tx;

    @Autowired
    private ArenaProperties props;

    /** Records every URL asked for; answers a PNG unless the URL contains "broken". */
    private final List<String> asked = new ArrayList<>();
    private final PortraitDownloader fake = url -> {
        asked.add(url);
        return url.contains("broken") ? Optional.empty() : Optional.of(new PortraitDownloader.Image("image/png", PNG));
    };

    private HeroPortraits portraitsWith(PortraitDownloader d) {
        return new HeroPortraits(Optional.ofNullable(d), characters, portraits, art, tx, clock, props);
    }

    private CharacterEntity hero(String name, String url) {
        seed.run();
        CharacterEntity c = characters.findByGameIdAndName("mlbb", name).orElseThrow();
        c.setRemoteImageUrl(url);
        return characters.saveAndFlush(c);
    }

    @Test
    void downloadsNewPortraitsOnceAndAgainOnlyWhenTheUrlChanges() {
        CharacterEntity xavier = hero("Xavier", "https://img.test/xavier-1.png");
        CharacterEntity vale = hero("Vale", "https://img.test/broken.png");
        HeroPortraits store = portraitsWith(fake);

        assertThat(store.refresh()).isGreaterThanOrEqualTo(1);
        PortraitEntity saved = portraits.findById(xavier.getId()).orElseThrow();
        assertThat(saved.getBytes()).isEqualTo(PNG);
        assertThat(saved.getContentType()).isEqualTo("image/png");
        assertThat(characters.findById(xavier.getId()).orElseThrow().getPortraitAt()).isNotNull();
        assertThat(portraits.findById(vale.getId())).isEmpty(); // a failed download never stops the rest

        asked.clear();
        store.refresh();
        assertThat(asked).doesNotContain("https://img.test/xavier-1.png"); // unchanged: not fetched again

        xavier.setRemoteImageUrl("https://img.test/xavier-2.png");
        characters.saveAndFlush(xavier);
        asked.clear();
        store.refresh();
        assertThat(asked).contains("https://img.test/xavier-2.png");
        assertThat(portraits.findById(xavier.getId()).orElseThrow().getSourceUrl()).isEqualTo("https://img.test/xavier-2.png");
    }

    @Test
    void withoutADownloaderNothingIsFetched() {
        hero("Xavier", "https://img.test/xavier-1.png");
        assertThat(portraitsWith(null).refresh()).isZero();
    }

    @Test
    void portraitsNeedSignInAndSupportConditionalRequests() {
        CharacterEntity xavier = hero("Xavier", "https://img.test/xavier-1.png");
        portraitsWith(fake).refresh();
        String path = "/v1/mlbb/portraits/" + xavier.getId();

        assertError(get(path, null), 401, "UNAUTHORIZED");
        assertError(get(path + "/print", null), 401, "UNAUTHORIZED");

        String token = accessToken(createUser(UserRole.PLAYER));
        MvcTestResult ok = get(path, token);
        assertThat(ok).hasStatusOk();
        assertThat(ok.getResponse().getContentType()).isEqualTo("image/png");
        assertThat(ok.getResponse().getContentAsByteArray()).isEqualTo(PNG);
        assertThat(ok.getResponse().getHeader("Cache-Control")).contains("private");
        String etag = ok.getResponse().getHeader("ETag");
        assertThat(etag).isNotBlank();

        MvcTestResult again = mvc.get().uri(path).header("Authorization", "Bearer " + token).header("If-None-Match", etag).exchange();
        assertThat(again).hasStatus(304);

        assertError(get("/v1/mlbb/portraits/999999", token), 404, "NOT_FOUND");

        // The hero list (public) says which heroes have one, so the app knows when to ask.
        var heroes = bootstrap(newLeague().id()).get("heroes");
        boolean flagged = false;
        for (var h : heroes) if (h.get("id").asLong() == xavier.getId()) flagged = h.get("hasPortrait").asBoolean();
        assertThat(flagged).isTrue();
    }

    @Test
    void paintingsAreStoredOnceServedToSignedInUsersAndFlagged() {
        CharacterEntity xavier = hero("Xavier", "https://cdn.test/xavier.png");
        xavier.setRemoteArtUrl("https://cdn.test/xavier-big.jpg");
        characters.saveAndFlush(xavier);
        HeroPortraits store = portraitsWith(fake);

        assertThat(store.refreshArt()).isGreaterThanOrEqualTo(1);
        assertThat(art.findById(xavier.getId()).orElseThrow().getBytes()).isEqualTo(PNG);
        assertThat(characters.findById(xavier.getId()).orElseThrow().getArtAt()).isNotNull();
        asked.clear();
        store.refreshArt();
        assertThat(asked).doesNotContain("https://cdn.test/xavier-big.jpg"); // unchanged: not fetched again

        String path = "/v1/mlbb/portraits/" + xavier.getId() + "/art";
        assertError(get(path, null), 401, "UNAUTHORIZED");
        MvcTestResult ok = get(path, accessToken(createUser(UserRole.PLAYER)));
        assertThat(ok).hasStatusOk();
        assertThat(ok.getResponse().getContentAsByteArray()).isEqualTo(PNG);
        assertThat(ok.getResponse().getHeader("Cache-Control")).contains("private");
        assertError(get(path + "/print", null), 401, "UNAUTHORIZED");

        var heroes = bootstrap(newLeague().id()).get("heroes");
        boolean flagged = false;
        for (var h : heroes) if (h.get("id").asLong() == xavier.getId()) flagged = h.get("hasArt").asBoolean();
        assertThat(flagged).isTrue();
    }

    @Test
    void aPaintingIsFramedForAHalfOfAMatch() throws IOException {
        var picture = new BufferedImage(500, 500, BufferedImage.TYPE_INT_RGB);
        var png = new ByteArrayOutputStream();
        ImageIO.write(picture, "png", png);
        CharacterEntity xavier = hero("Xavier", "https://cdn.test/xavier.png");
        xavier.setRemoteArtUrl("https://cdn.test/xavier-big.png");
        characters.saveAndFlush(xavier);
        portraitsWith(url -> Optional.of(new PortraitDownloader.Image("image/png", png.toByteArray()))).refreshArt();

        String path = "/v1/mlbb/portraits/" + xavier.getId() + "/versus";
        String token = accessToken(createUser(UserRole.PLAYER));
        assertError(get(path, null), 401, "UNAUTHORIZED");
        for (String ink : new String[] {"", "?ink=dark", "?ink=light&v=102"}) {
            MvcTestResult ok = get(path + ink, token);
            assertThat(ok).hasStatusOk();
            assertThat(ok.getResponse().getContentType()).isEqualTo("image/jpeg");
            assertThat(ImageIO.read(new ByteArrayInputStream(ok.getResponse().getContentAsByteArray())).getWidth()).isEqualTo(InkPrint.INKED_SIZE);
            String etag = ok.getResponse().getHeader("ETag");
            assertThat(mvc.get().uri(path + ink).header("Authorization", "Bearer " + token).header("If-None-Match", etag).exchange()).hasStatus(304);
        }
        assertError(get(path + "?ink=pink", token), 400, "VALIDATION");
        assertError(get("/v1/mlbb/portraits/999999/versus", token), 404, "NOT_FOUND");
    }
}
