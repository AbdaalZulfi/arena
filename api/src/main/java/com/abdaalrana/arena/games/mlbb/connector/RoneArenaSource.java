package com.abdaalrana.arena.games.mlbb.connector;

import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.games.mlbb.guide.GameTextSource;
import com.abdaalrana.arena.games.mlbb.heroes.HeroStatsSource;

/**
 * The Rone Arena API (owner 2026-12-27: "get items, spells and emblems through Rone Arena's API"): a free,
 * documented relay of the game's own item, battle spell, talent and emblem texts. Four reads a week, one at a time,
 * with our honest User-Agent; its terms ask for a visible credit, which the guide's first page carries.
 * On when MLBB_GAME_TEXTS_URL is set. It has no prices and no spell cooldowns: those stay ours.
 */
@Component
@ConditionalOnExpression("!'${arena.connectors.mlbb-game-texts.url:}'.isBlank()")
class RoneArenaSource implements GameTextSource, HeroStatsSource {

    private static final Logger log = LoggerFactory.getLogger(RoneArenaSource.class);
    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 5;
    /** Their limit is 50 requests in 10 s; we are nowhere near it and still wait between calls. */
    private static final long GAP_MS = 1500;
    /** The ranked numbers are taken over this many days: steadier than one day's. */
    private static final int STATS_DAYS = 7;

    private final RestClient http = MlbbHttp.client();
    private final String url;
    private final String userAgent;

    RoneArenaSource(ArenaProperties props) {
        ArenaProperties.MlbbGameTexts config = props.connectors().mlbbGameTexts();
        this.url = config.url().replaceAll("/+$", "");
        this.userAgent = config.userAgent() == null || config.userAgent().isBlank() ? MlbbHttp.USER_AGENT : config.userAgent().trim();
    }

    @Override
    public List<SourceText> fetchAll() {
        List<SourceText> out = new ArrayList<>();
        for (JsonNode r : records("/academy/equipment/expanded")) add(out, item(r.path("data")));
        pause();
        for (JsonNode r : records("/academy/spells")) add(out, spell(r.path("data").path("__data")));
        pause();
        for (JsonNode r : records("/academy/emblems")) add(out, talent(r.path("data").path("emblemskill")));
        pause();
        for (JsonNode r : records("/academy/roles")) add(out, emblem(r.path("data")));
        for (Kind kind : Kind.values()) {
            if (out.stream().noneMatch(t -> t.kind() == kind)) throw upstream("The game text source listed no " + kind.name().toLowerCase() + "s.");
        }
        return out;
    }

    /**
     * One read for every hero's win rate, then one a hero for its counters (the list alone has who beats
     * a hero, not who it beats): about 135 reads, a second and a half apart.
     */
    @Override
    public List<SourceStats> fetchStats() {
        List<SourceStats> out = new ArrayList<>();
        for (JsonNode r : records("/heroes/rank?days=" + STATS_DAYS)) {
            JsonNode d = r.path("data");
            if (!d.path("main_heroid").isNumber() || !d.path("main_hero_win_rate").isNumber()) continue;
            long id = d.path("main_heroid").asLong();
            pause();
            JsonNode both = get("/heroes/" + id + "/counters?days=" + STATS_DAYS).path("data").path("records").path(0).path("data");
            out.add(stats(d, both));
        }
        if (out.isEmpty()) throw upstream("The hero statistics came back empty.");
        return out;
    }

    /** One hero from its row of the ranked list and its own counters record (which may be missing: then the row's list is used). */
    static SourceStats stats(JsonNode ranked, JsonNode both) {
        JsonNode beatenBy = both.path("sub_hero").isArray() ? both.path("sub_hero") : ranked.path("sub_hero");
        return new SourceStats(String.valueOf(ranked.path("main_heroid").asLong()), ranked.path("main_hero_win_rate").asDouble(),
                counters(beatenBy, 1), counters(both.path("sub_hero_last"), -1));
    }

    /** sign: the side of zero this list's numbers lie on; an entry on the other side, or without a hero, is left out. */
    private static List<SourceCounter> counters(JsonNode list, int sign) {
        List<SourceCounter> out = new ArrayList<>();
        if (!list.isArray()) return out;
        for (JsonNode c : list) {
            if (out.size() >= MAX_COUNTERS) break;
            double edge = c.path("increase_win_rate").asDouble(0) * sign;
            if (!c.path("heroid").isNumber() || c.path("heroid").asLong() <= 0 || edge <= 0) continue;
            out.add(new SourceCounter(String.valueOf(c.path("heroid").asLong()), edge));
        }
        return out;
    }

    private static void add(List<SourceText> out, SourceText text) {
        if (text != null && out.stream().noneMatch(t -> t.kind() == text.kind() && t.id() == text.id())) out.add(text);
    }

    static SourceText item(JsonNode d) {
        String name = clean(d.path("equipname").asString(""));
        if (!d.path("equipid").isNumber() || name.isEmpty()) return null;
        List<String> stats = new ArrayList<>();
        for (String line : d.path("equiptips").asString("").split("(?i)<br\\s*/?>")) {
            String stat = clean(line);
            if (!stat.isEmpty() && stats.size() < MAX_STATS) stats.add(cut(stat, MAX_STAT));
        }
        return new SourceText(Kind.ITEM, d.path("equipid").asLong(), cut(name, MAX_NAME), stats, text(d.path("equipskilldesc").asString("")));
    }

    static SourceText spell(JsonNode d) {
        String name = clean(d.path("skillname").asString(""));
        if (!d.path("skillid").isNumber() || name.isEmpty()) return null;
        return new SourceText(Kind.SPELL, d.path("skillid").asLong(), cut(name, MAX_NAME), List.of(), text(d.path("skilldesc").asString("")));
    }

    static SourceText talent(JsonNode d) {
        String name = clean(d.path("skillname").asString(""));
        if (!d.path("skillid").isNumber() || name.isEmpty()) return null;
        return new SourceText(Kind.TALENT, d.path("skillid").asLong(), cut(name, MAX_NAME), List.of(), text(d.path("skilldesc").asString("")));
    }

    /** One of the seven emblem sets: its name and its stat lines, which the game gives one to a line. It has no text of its own. */
    static SourceText emblem(JsonNode d) {
        String name = clean(d.path("emblem_title").asString(""));
        if (!d.path("emblem_id").isNumber() || name.isEmpty()) return null;
        List<String> stats = new ArrayList<>();
        for (String line : d.path("emblem_detail").path("data").path("emblemattr").path("emblemattr").asString("").split("\n|(?i)<br\\s*/?>")) {
            String stat = clean(line);
            if (!stat.isEmpty() && stats.size() < MAX_STATS) stats.add(cut(stat, MAX_STAT));
        }
        return new SourceText(Kind.EMBLEM, d.path("emblem_id").asLong(), cut(name, MAX_NAME), stats, "");
    }

    /** The game's markup out, its line breaks kept, and the lines it left unfilled ("Passive - : ") dropped. */
    static String text(String raw) {
        StringBuilder out = new StringBuilder();
        for (String line : raw.replaceAll("(?i)<br\\s*/?>", "\n").split("\n")) {
            String one = clean(line);
            if (one.isEmpty() || one.matches(".*:\\s*$") && one.length() < 24) continue;
            if (!out.isEmpty()) out.append('\n');
            out.append(one);
        }
        return cut(out.toString(), MAX_TEXT);
    }

    private static String clean(String raw) {
        return raw.replaceAll("<[^>]{0,80}>", "").replace('\u00a0', ' ').replaceAll("[ \\t]+", " ").trim();
    }

    private static String cut(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }

    private List<JsonNode> records(String path) {
        List<JsonNode> out = new ArrayList<>();
        for (int page = 1; page <= MAX_PAGES; page++) {
            if (page > 1) pause();
            JsonNode data = get(path + (path.contains("?") ? "&" : "?") + "size=" + PAGE_SIZE + "&index=" + page).path("data");
            int before = out.size();
            data.path("records").forEach(out::add);
            int got = out.size() - before;
            if (got < PAGE_SIZE || out.size() >= data.path("total").asInt(0)) break;
        }
        return out;
    }

    private JsonNode get(String pathAndQuery) {
        try {
            JsonNode answer = http.get().uri(url + pathAndQuery)
                    .accept(MediaType.APPLICATION_JSON)
                    .header("User-Agent", userAgent)
                    .retrieve()
                    .body(JsonNode.class);
            if (answer == null || answer.path("code").asInt(-1) != 0) throw upstream("The game text source answered with an error.");
            return answer;
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            if (status == 429 || status == 503) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "UPSTREAM_RATE_LIMITED", "The game text source is limiting requests right now.");
            }
            throw upstream("The game text source answered " + status + ".");
        } catch (ApiException e) {
            throw e;
        } catch (RuntimeException e) {
            log.warn("Game text request failed: {}", e.getMessage());
            throw upstream("Couldn't reach the game text source.");
        }
    }

    private static void pause() {
        try {
            Thread.sleep(GAP_MS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw upstream("Interrupted.");
        }
    }

    private static ApiException upstream(String message) {
        return new ApiException(HttpStatus.BAD_GATEWAY, "UPSTREAM_ERROR", message);
    }
}
