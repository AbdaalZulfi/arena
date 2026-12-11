package com.abdaalrana.arena.media;

import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Serves only UPLOAD_DIR/people and UPLOAD_DIR/characters. File names are content-hashed, so they
 * are cached for a year. Anything else under UPLOAD_DIR (e.g. cached official portraits, which need
 * sign-in) is never reachable here.
 */
@Configuration
public class UploadsWebConfig implements WebMvcConfigurer {

    private final ImageStore store;

    public UploadsWebConfig(ImageStore store) {
        this.store = store;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        CacheControl forever = CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable();
        for (ImageStore.Folder folder : ImageStore.Folder.values()) {
            registry.addResourceHandler("/uploads/" + folder.dir + "/**")
                    .addResourceLocations(store.root().resolve(folder.dir).toUri().toString())
                    .setCacheControl(forever);
        }
    }
}
