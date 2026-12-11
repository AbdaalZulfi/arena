package com.abdaalrana.arena.events;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.leagues.LeagueRepository;

/** GET /v1/leagues/{id}/events: public SSE stream (PLAN.md 6.2). */
@RestController
public class EventsController {

    private final SseHub hub;
    private final LeagueRepository leagues;

    public EventsController(SseHub hub, LeagueRepository leagues) {
        this.hub = hub;
        this.leagues = leagues;
    }

    @GetMapping(path = "/v1/leagues/{leagueId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter events(@PathVariable Long leagueId,
            @RequestHeader(name = "Last-Event-ID", required = false) String lastEventId,
            HttpServletResponse response) {
        if (!leagues.existsById(leagueId)) throw ApiException.notFound("League");
        response.setHeader("X-Accel-Buffering", "no"); // Nginx: don't buffer the stream
        response.setHeader("Cache-Control", "no-cache");
        return hub.subscribe(leagueId, parse(lastEventId));
    }

    private static Long parse(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return Long.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
