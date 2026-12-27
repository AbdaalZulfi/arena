package com.abdaalrana.arena.games.mlbb.connector;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.RelationKind;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceRelation;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceSkill;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceTraits;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import tools.jackson.databind.JsonNode;

/**
 * Moonton's public hero list, the one the official hero page reads (PLAN.md 11 step 2): a JSON POST
 * with paging, answered with each hero's id, name, role, portrait URLs, skills and traits. Needs no player login.
 * On when MLBB_HERO_LIST_URL is set. Moonton's firewall answers bursts with HTML and 405: we stop and
 * report UPSTREAM_RATE_LIMITED rather than retry in a loop.
 */
@Component
@ConditionalOnExpression("!'${arena.connectors.mlbb-heroes.list-url:}'.isBlank()")
class MlbbHeroSource implements HeroSource {

    private static final Logger log = LoggerFactory.getLogger(MlbbHeroSource.class);
    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 10;
    /** PLAN.md 11: at least 1.5 s between calls to Moonton's API. */
    private static final long GAP_MS = 1500;

    private final RestClient http = MlbbHttp.client();
    private final String url;

    MlbbHeroSource(ArenaProperties props) {
        this.url = props.connectors().mlbbHeroes().listUrl();
    }

    @Override
    public List<SourceHero> fetchAll() {
        List<SourceHero> out = new ArrayList<>();
        for (int page = 1; page <= MAX_PAGES; page++) {
            if (page > 1) pause();
            Page answer = fetch(page);
            List<Rec> records = answer.data() == null || answer.data().records() == null ? List.of() : answer.data().records();
            for (Rec r : records) {
                SourceHero hero = map(r);
                if (hero != null) out.add(hero);
            }
            int total = answer.data() == null ? 0 : answer.data().total();
            if (records.size() < PAGE_SIZE || out.size() >= total) break;
        }
        if (out.isEmpty()) throw upstream("Moonton's hero list came back empty.");
        return out;
    }

    private Page fetch(int page) {
        try {
            Page answer = http.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .header("Origin", "https://www.mobilelegends.com")
                    .header("Referer", "https://www.mobilelegends.com/")
                    .header("x-lang", "en")
                    .body(new Query(PAGE_SIZE, page, List.of(), List.of()))
                    .retrieve()
                    .body(Page.class);
            if (answer == null || answer.code() != 0) throw upstream("Moonton's hero list answered with an error.");
            return answer;
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 405) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "UPSTREAM_RATE_LIMITED",
                        "Moonton is limiting requests right now. Try the sync again in a few minutes.");
            }
            throw upstream("Moonton's hero list answered " + e.getStatusCode().value() + ".");
        } catch (ApiException e) {
            throw e;
        } catch (RuntimeException e) {
            log.warn("Hero list request failed: {}", e.getMessage());
            throw upstream("Couldn't reach Moonton's hero list.");
        }
    }

    /** Our hero from one record; null (logged) when a field we need is missing. */
    static SourceHero map(Rec r) {
        HeroData h = r == null || r.data() == null || r.data().hero() == null ? null : r.data().hero().data();
        if (h == null || h.heroid() == null || h.name() == null || h.name().isBlank()) return null;
        List<String> roles = h.sortlabel() == null ? List.of()
                : h.sortlabel().stream().filter(s -> s != null && !s.isBlank()).map(String::trim).distinct().toList();
        String role = roles.isEmpty() ? null : roles.get(0);
        String second = roles.size() > 1 ? roles.get(1) : null;
        if (role == null) {
            log.info("Skipping hero {} from Moonton: no role.", h.name());
            return null;
        }
        // "head" is the 150px face crop, made for small tiles; the hero's own "head" is the fallback.
        String portrait = firstNonBlank(r.data().head(), h.head());
        // "head_big" is the 500 px painting (user decision 2026-12-17: the big picture on the match page).
        String art = firstNonBlank(r.data().headBig(), null);
        return new SourceHero(h.name().trim(), role, second, String.valueOf(h.heroid()), portrait, art, skills(h.heroskilllist()),
                traits(h.speciality(), h.abilityshow()), relations(r.data().relation()));
    }

    /**
     * Who the hero is strong and weak against, from the record's "relation": for each, one sentence ("desc")
     * and the game's hero ids ("target_hero_id", padded with zeros, which are dropped). A list with neither
     * a sentence nor a hero is left out. Read leniently like the skills; "assist" (who it teams up with) is not read.
     */
    static List<SourceRelation> relations(JsonNode relation) {
        List<SourceRelation> out = new ArrayList<>();
        if (relation == null || !relation.isObject()) return out;
        for (RelationKind kind : RelationKind.values()) {
            JsonNode one = relation.get(kind.name().toLowerCase(Locale.ROOT));
            if (one == null || !one.isObject()) continue;
            String text = plain(text(one, "desc"));
            if (text.length() > HeroSource.MAX_RELATION_TEXT) text = text.substring(0, HeroSource.MAX_RELATION_TEXT).trim();
            List<String> ids = new ArrayList<>();
            JsonNode targets = one.get("target_hero_id");
            if (targets != null && targets.isArray()) {
                for (JsonNode t : targets) {
                    if (ids.size() >= HeroSource.MAX_RELATED) break;
                    if (t == null || !t.isIntegralNumber() || !t.canConvertToLong() || t.asLong() <= 0) continue;
                    String id = String.valueOf(t.asLong());
                    if (!ids.contains(id)) ids.add(id);
                }
            }
            if (!text.isEmpty() || !ids.isEmpty()) out.add(new SourceRelation(kind, text, ids));
        }
        return out;
    }

    /**
     * The hero's skills from "heroskilllist": a list of forms, each with a "skilllist" (a hero with two
     * forms has two), flattened in the game's order. Each form repeats the skills it shares with the others
     * (Beatrix lists her passive four times), so a skill already taken, same name and same text, is taken
     * once. Read leniently, node by node: a missing or oddly shaped list gives no skills and never fails the hero.
     */
    static List<SourceSkill> skills(JsonNode forms) {
        List<SourceSkill> out = new ArrayList<>();
        if (forms == null || !forms.isArray()) return out;
        for (JsonNode form : forms) {
            JsonNode list = form == null ? null : form.get("skilllist");
            if (list == null || !list.isArray()) continue;
            for (JsonNode s : list) {
                if (out.size() >= HeroSource.MAX_SKILLS) return out;
                String name = plain(text(s, "skillname"));
                String description = plain(text(s, "skilldesc"));
                if (name.isEmpty() || description.isEmpty()) continue;
                if (out.stream().anyMatch(o -> o.name().equals(name) && o.description().equals(description))) continue;
                String icon = text(s, "skillicon").trim();
                out.add(new SourceSkill(name, plain(text(s, "skillcd&cost")), description, icon.isEmpty() ? null : icon));
            }
        }
        return out;
    }

    /**
     * What the game says the hero is like: "speciality" (its words, blanks dropped, in order) and
     * "abilityshow" (four ratings out of 100: durability, offense, ability effects, difficulty). Read
     * leniently like the skills: anything missing or odd is left out and never fails the hero.
     */
    static SourceTraits traits(JsonNode speciality, JsonNode abilityshow) {
        List<String> words = new ArrayList<>();
        if (speciality != null && speciality.isArray()) {
            for (JsonNode s : speciality) {
                if (words.size() >= HeroSource.MAX_SPECIALITIES) break;
                if (s == null || !s.isString()) continue;
                // Stored comma-separated, so a word never carries one.
                String word = plain(s.asString()).replace(',', ' ').replaceAll("\\s+", " ").trim();
                if (word.length() > HeroSource.MAX_SPECIALITY_LENGTH) word = word.substring(0, HeroSource.MAX_SPECIALITY_LENGTH).trim();
                if (!word.isEmpty() && !words.contains(word)) words.add(word);
            }
        }
        return new SourceTraits(words, rating(abilityshow, 0), rating(abilityshow, 1), rating(abilityshow, 2), rating(abilityshow, 3));
    }

    /** One rating of "abilityshow": a whole number from 0 to 100, as a number or as text; null for anything else. */
    private static Integer rating(JsonNode list, int index) {
        JsonNode v = list == null || !list.isArray() ? null : list.get(index);
        if (v == null) return null;
        long n;
        if (v.isIntegralNumber()) {
            if (!v.canConvertToLong()) return null;
            n = v.asLong();
        } else if (v.isString() && v.asString().trim().matches("\\d{1,3}")) {
            n = Long.parseLong(v.asString().trim());
        } else {
            return null;
        }
        return n < 0 || n > 100 ? null : (int) n;
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node == null ? null : node.get(field);
        return v == null || !v.isString() ? "" : v.asString();
    }

    /** The game's text without its markup (<font color=…>), on one line. */
    static String plain(String marked) {
        if (marked == null) return "";
        return marked.replaceAll("<[^>]*>", "").replace('\u00a0', ' ').replaceAll("\\s+", " ").trim();
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a;
        return b != null && !b.isBlank() ? b : null;
    }

    private static void pause() {
        try {
            Thread.sleep(GAP_MS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static ApiException upstream(String message) {
        return new ApiException(HttpStatus.BAD_GATEWAY, "UPSTREAM_ERROR", message);
    }

    record Query(int pageSize, int pageIndex, List<Object> filters, List<Object> sorts) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Page(int code, Data data) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Data(int total, List<Rec> records) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Rec(RecData data) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RecData(String head, @JsonProperty("head_big") String headBig, Hero hero, JsonNode relation) {

        RecData(String head, String headBig, Hero hero) {
            this(head, headBig, hero, null);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Hero(HeroData data) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record HeroData(Integer heroid, String name, String head, List<String> sortlabel, JsonNode heroskilllist, JsonNode speciality,
            JsonNode abilityshow) {

        HeroData(Integer heroid, String name, String head, List<String> sortlabel, JsonNode heroskilllist) {
            this(heroid, name, head, sortlabel, heroskilllist, null, null);
        }

        HeroData(Integer heroid, String name, String head, List<String> sortlabel) {
            this(heroid, name, head, sortlabel, null, null, null);
        }
    }
}
