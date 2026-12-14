package com.abdaalrana.arena.notifications;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code arena.push.*}: OneSignal's app id and REST API key from the server .env (the key never leaves
 * it and is never logged). Empty = push off: nothing is sent. webUrl: the web app, for web push taps.
 * async: send on a background thread after the commit (tests turn it off to check what was sent).
 */
@ConfigurationProperties("arena.push")
public record PushProperties(String onesignalAppId, String onesignalRestApiKey, String webUrl, boolean async) {

    public boolean configured() {
        return onesignalAppId != null && !onesignalAppId.isBlank() && onesignalRestApiKey != null && !onesignalRestApiKey.isBlank();
    }
}
