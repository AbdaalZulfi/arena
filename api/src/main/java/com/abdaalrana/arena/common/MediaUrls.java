package com.abdaalrana.arena.common;

import org.springframework.stereotype.Component;

/** Turns stored upload paths into absolute URLs under PUBLIC_URL. */
@Component
public class MediaUrls {

    private final String base;

    public MediaUrls(ArenaProperties props) {
        String url = props.publicUrl() == null ? "" : props.publicUrl();
        this.base = url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    public String upload(String path) {
        return path == null ? null : base + "/uploads/" + path;
    }
}
