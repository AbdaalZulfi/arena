package com.abdaalrana.arena.games.mlbb.connector;

import java.net.http.HttpClient;
import java.time.Duration;

import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * The one way our server talks to Moonton (PLAN.md 11 step 2): an honest, fixed User-Agent (no
 * rotating fakes, no spoofed forwarding headers) and a 15 s timeout.
 */
final class MlbbHttp {

    static final String USER_AGENT = "Arena/1.0 (+https://arena.abdaalrana.com)";
    static final Duration TIMEOUT = Duration.ofSeconds(15);

    private MlbbHttp() {
    }

    static RestClient client() {
        HttpClient http = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(TIMEOUT);
        return RestClient.builder()
                .requestFactory(factory)
                .defaultHeader("User-Agent", USER_AGENT)
                .build();
    }
}
