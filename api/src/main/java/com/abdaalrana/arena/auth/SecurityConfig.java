package com.abdaalrana.arena.auth;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.common.RateLimiter;
import com.abdaalrana.arena.users.UserRepository;

/** Stateless bearer-token API. Permission matrix: PLAN.md 3.1. */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain api(HttpSecurity http, UserRepository users, JsonErrors errors, RateLimiter limiter,
            ArenaProperties props) throws Exception {
        AccountGateFilter gate = new AccountGateFilter(users, errors);
        http
                .csrf(c -> c.disable())
                .cors(c -> c.configurationSource(cors(props)))
                .httpBasic(b -> b.disable())
                .formLogin(f -> f.disable())
                .logout(l -> l.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.POST, "/v1/auth/login", "/v1/auth/refresh").permitAll()
                        .requestMatchers(HttpMethod.GET, PublicRoutes.SIGNED_IN_GETS).authenticated()
                        .requestMatchers(HttpMethod.HEAD, PublicRoutes.SIGNED_IN_GETS).authenticated()
                        .requestMatchers(HttpMethod.GET, PublicRoutes.PUBLIC_GETS).permitAll()
                        .requestMatchers(HttpMethod.HEAD, PublicRoutes.PUBLIC_GETS).permitAll()
                        .requestMatchers("/actuator/health", "/v3/api-docs", "/v3/api-docs/**", "/error").permitAll()
                        .requestMatchers("/v1/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(o -> o
                        .jwt(j -> { })
                        .authenticationEntryPoint((req, res, ex) -> errors.write(res, 401, "UNAUTHORIZED",
                                "Sign in to do that."))
                        .accessDeniedHandler((req, res, ex) -> errors.write(res, 403, "FORBIDDEN",
                                "You don't have permission to do that.")))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> errors.write(res, 401, "UNAUTHORIZED",
                                "Sign in to do that."))
                        .accessDeniedHandler((req, res, ex) -> errors.write(res, 403, "FORBIDDEN",
                                "You don't have permission to do that.")))
                .addFilterAfter(gate, BearerTokenAuthenticationFilter.class)
                .addFilterAfter(new WriteRateLimitFilter(limiter, props.rateLimits().writesPerMinute(), errors),
                        AccountGateFilter.class);
        return http.build();
    }

    /** CORS only for the configured dev origins; with none configured, browsers get no CORS headers. */
    private static UrlBasedCorsConfigurationSource cors(ArenaProperties props) {
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        var origins = props.corsOrigins() == null ? java.util.List.<String>of()
                : props.corsOrigins().stream().map(String::trim).filter(o -> !o.isEmpty()).toList();
        if (origins.isEmpty()) return source;
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(java.util.List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"));
        config.setAllowedHeaders(java.util.List.of("Authorization", "Content-Type", "Idempotency-Key", "Last-Event-ID"));
        config.setMaxAge(3600L);
        source.registerCorsConfiguration("/v1/**", config);
        return source;
    }
}
