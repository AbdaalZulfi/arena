package com.abdaalrana.arena.notifications;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends through OneSignal's REST API (POST /notifications), targeting users by their external id
 * (the Arena user id the apps log in with). Off when the app id or key is missing.
 */
@Component
public class OneSignalPushSender implements PushSender {

    private static final Logger log = LoggerFactory.getLogger(OneSignalPushSender.class);

    /**
     * A user's OneSignal external id: "arena-" + their Arena user id. OneSignal rejects some bare values
     * as placeholders, "1" among them (that's the first user), and the apps log in with the same string.
     */
    static String externalId(Long userId) {
        return "arena-" + userId;
    }

    /** What OneSignal did with a push it answered 200 to. reached: at least one device. */
    record Outcome(boolean reached, String problem) {
    }

    /**
     * OneSignal answers 200 even when nobody could get the push: then the id is empty and errors says
     * why. With an id, errors lists the users it couldn't reach (no device with push on).
     */
    static Outcome read(JsonMapper json, String answer) {
        JsonNode body = json.readTree(answer == null || answer.isBlank() ? "{}" : answer);
        JsonNode errors = body.get("errors");
        String problem = errors == null || errors.isNull() || errors.isEmpty() ? null : errors.toString();
        return new Outcome(!body.path("id").asString("").isBlank(), problem);
    }

    /** Busy or broken on their side; any other refusal would be refused again. */
    static boolean worthRetrying(int status) {
        return status == 408 || status == 429 || status >= 500;
    }

    private void report(String answer, int users) {
        Outcome o = read(json, answer);
        if (!o.reached()) log.warn("A push for {} user(s) reached nobody: {}", users, o.problem());
        else if (o.problem() != null) log.warn("Push sent to {} user(s), but not to all: {}", users, o.problem());
        else log.info("Push sent to {} user(s)", users);
    }

    private final JsonMapper json;
    private final PushProperties props;
    private final RestClient http = RestClient.builder().baseUrl("https://api.onesignal.com").build();

    public OneSignalPushSender(PushProperties props, JsonMapper json) {
        this.json = json;
        this.props = props;
    }

    @Override
    public void send(PushMessage m, UUID key) {
        if (!props.configured()) {
            log.debug("Push is off (no OneSignal keys): skipped one for {} user(s)", m.userIds().size());
            return;
        }
        Map<String, Object> body = new HashMap<>();
        body.put("app_id", props.onesignalAppId());
        body.put("target_channel", "push");
        body.put("idempotency_key", key.toString());
        body.put("include_aliases", Map.of("external_id", m.userIds().stream().map(OneSignalPushSender::externalId).toList()));
        body.put("headings", Map.of("en", m.heading()));
        body.put("contents", Map.of("en", m.body()));
        // Their Android app has push on: only the app gets it, not browsers they once switched on.
        if (m.appOnly()) body.put("isAndroid", true);
        if (m.path() != null) {
            body.put("data", Map.of("path", m.path()));
            if (props.webUrl() != null && !props.webUrl().isBlank()) body.put("web_url", props.webUrl() + m.path());
        }
        try {
            String answer = http.post().uri("/notifications")
                    .header("Authorization", "Key " + props.onesignalRestApiKey())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            report(answer, m.userIds().size());
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            if (worthRetrying(status)) throw new PushFailedException("OneSignal answered HTTP " + status);
            log.warn("OneSignal refused a push: HTTP {}", status);
        } catch (ResourceAccessException e) {
            // The class only: the message can carry the request.
            throw new PushFailedException("OneSignal unreachable: " + e.getMostSpecificCause().getClass().getSimpleName());
        }
    }

}
