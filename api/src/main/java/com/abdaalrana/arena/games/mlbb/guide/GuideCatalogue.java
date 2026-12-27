package com.abdaalrana.arena.games.mlbb.guide;

import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideAnswerDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideFact;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideKind;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuidePairDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideTagsDto;

/**
 * Our catalogue of items, emblems and talents (resources/mlbb/guide.json): our own one-line wording, the
 * tags the app's matching rules read, which things go together, and which item answers which fact about an
 * enemy. Loaded once; a file that is broken, repeats a key, or pairs or answers with something it doesn't
 * list stops the server from starting, so a bad edit never reaches players.
 */
@Component
public class GuideCatalogue {

    static final String FILE = "mlbb/guide.json";

    /**
     * One entry as the file has it. settled (may be left out): stats where the game's published text says this
     * number, we checked the game's own shop and kept ours; the app stops listing that difference until the
     * game's text says something else.
     */
    public record Thing(String key, String name, GuideKind kind, String category, Integer price, String text, Map<String, Integer> stats,
            GuideTagsDto tags, Map<String, Integer> settled) {
    }

    /** The longest reason an answer may carry: one line on a phone. */
    static final int MAX_WHY = 120;

    /** One answer as the file has it; "only" may be left out (false). */
    record FileAnswer(GuideFact fact, String thing, String why, Boolean only) {
    }

    /** The file as written. */
    record FileSource(List<Thing> things, List<GuidePairDto> pairs, List<FileAnswer> answers) {
    }

    /** The file, checked. */
    record Source(List<Thing> things, List<GuidePairDto> pairs, List<GuideAnswerDto> answers) {
    }

    private final List<Thing> things;
    private final List<GuidePairDto> pairs;
    private final List<GuideAnswerDto> answers;
    private final Set<String> keys;
    private final String version;

    public GuideCatalogue(JsonMapper json) {
        byte[] bytes;
        try (InputStream in = new ClassPathResource(FILE).getInputStream()) {
            bytes = in.readAllBytes();
        } catch (IOException e) {
            throw new IllegalStateException("The guide catalogue (" + FILE + ") is missing.", e);
        }
        Source source = read(json, bytes);
        this.things = source.things();
        this.pairs = source.pairs();
        this.answers = source.answers();
        Set<String> all = new HashSet<>();
        for (Thing t : things) all.add(t.key());
        this.keys = Set.copyOf(all);
        try {
            this.version = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes), 0, 8);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Parses and checks a catalogue; throws IllegalStateException saying what is wrong with it. */
    static Source read(JsonMapper json, byte[] bytes) {
        FileSource raw;
        try {
            // Strict here, whatever the app's mapper allows: a misspelt tag must not be skipped quietly.
            raw = json.rebuild().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build().readValue(bytes, FileSource.class);
        } catch (RuntimeException e) {
            throw new IllegalStateException("The guide catalogue (" + FILE + ") isn't valid: " + e.getMessage(), e);
        }
        if (raw == null || raw.things() == null || raw.things().isEmpty()) throw bad("it lists nothing");
        Set<String> seen = new HashSet<>();
        List<Thing> things = raw.things().stream().map(t -> {
            if (t == null || blank(t.key()) || blank(t.name()) || blank(t.text()) || t.kind() == null) {
                throw bad("an entry is missing its key, name, kind or text" + (t == null || t.key() == null ? "" : " (" + t.key() + ")"));
            }
            if (!t.key().matches("[a-z0-9]+(-[a-z0-9]+)*")) throw bad("the key " + t.key() + " isn't lower-case words joined by hyphens");
            if (!seen.add(t.key())) throw bad("the key " + t.key() + " is there twice");
            if (t.kind() == GuideKind.ITEM && (blank(t.category()) || t.price() == null)) throw bad("the item " + t.key() + " has no category or price");
            if (t.stats() != null && t.stats().values().stream().anyMatch(v -> v == null)) throw bad(t.key() + " has a stat without a number");
            if (t.settled() != null && t.settled().values().stream().anyMatch(v -> v == null)) throw bad(t.key() + " has a settled stat without a number");
            return new Thing(t.key(), t.name(), t.kind(), t.category(), t.price(), t.text(), t.stats() == null ? Map.of() : Map.copyOf(t.stats()),
                    t.tags() == null ? GuideTagsDto.NONE : t.tags(), t.settled() == null ? Map.of() : Map.copyOf(t.settled()));
        }).toList();
        List<GuidePairDto> pairs = raw.pairs() == null ? List.of() : List.copyOf(raw.pairs());
        for (GuidePairDto p : pairs) {
            if (p == null || blank(p.why()) || !seen.contains(p.a()) || !seen.contains(p.b())) {
                throw bad("a pair names something it doesn't list" + (p == null ? "" : " (" + p.a() + ", " + p.b() + ")"));
            }
        }
        Set<String> answered = new HashSet<>();
        List<GuideAnswerDto> answers = (raw.answers() == null ? List.<FileAnswer>of() : raw.answers()).stream().map(a -> {
            if (a == null || a.fact() == null || blank(a.thing())) throw bad("an answer is missing its fact or its thing");
            if (!seen.contains(a.thing())) throw bad("an answer names something it doesn't list (" + a.fact() + ", " + a.thing() + ")");
            if (blank(a.why()) || a.why().length() > MAX_WHY) {
                throw bad("the answer " + a.fact() + " " + a.thing() + " has no reason, or one over " + MAX_WHY + " characters");
            }
            if (!answered.add(a.fact() + " " + a.thing())) throw bad("the answer " + a.fact() + " " + a.thing() + " is there twice");
            return new GuideAnswerDto(a.fact(), a.thing(), a.why().trim(), Boolean.TRUE.equals(a.only()));
        }).toList();
        return new Source(things, pairs, answers);
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static IllegalStateException bad(String what) {
        return new IllegalStateException("The guide catalogue (" + FILE + ") isn't valid: " + what + ".");
    }

    public List<Thing> things() {
        return things;
    }

    public List<GuidePairDto> pairs() {
        return pairs;
    }

    /** Which item answers which fact about an enemy, in the file's order. */
    public List<GuideAnswerDto> answers() {
        return answers;
    }

    public boolean has(String key) {
        return keys.contains(key);
    }

    /** Changes when the file does: part of the guide's ETag. */
    public String version() {
        return version;
    }
}
