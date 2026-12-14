package com.abdaalrana.arena.notifications;

import java.util.HashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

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

    private final PushProperties props;
    private final RestClient http = RestClient.builder().baseUrl("https://api.onesignal.com").build();

    public OneSignalPushSender(PushProperties props) {
        this.props = props;
    }

    @Override
    public void send(PushMessage m) {
        if (!props.configured()) {
            log.debug("Push is off (no OneSignal keys): skipped one for {} user(s)", m.userIds().size());
            return;
        }
        Map<String, Object> body = new HashMap<>();
        body.put("app_id", props.onesignalAppId());
        body.put("target_channel", "push");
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
            http.post().uri("/notifications")
                    .header("Authorization", "Key " + props.onesignalRestApiKey())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Push sent to {} user(s)", m.userIds().size());
        } catch (RestClientResponseException e) {
            log.warn("OneSignal refused a push: HTTP {}", e.getStatusCode().value());
        } catch (RuntimeException e) {
            log.warn("Push failed: {}", e.getClass().getSimpleName());
        }
    }

}
