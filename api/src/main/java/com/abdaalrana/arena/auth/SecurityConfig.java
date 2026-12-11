package com.abdaalrana.arena.auth;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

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
                .cors(c -> c.disable())
                .httpBasic(b -> b.disable())
                .formLogin(f -> f.disable())
                .logout(l -> l.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.POST, "/v1/auth/login", "/v1/auth/refresh").permitAll()
                        .requestMatchers(HttpMethod.GET, PublicRoutes.PUBLIC_GETS).permitAll()
                        .requestMatchers("/actuator/health", "/v3/api-docs", "/v3/api-docs/**", "/error").permitAll()
                        .requestMatchers(HttpMethod.GET, "/uploads/people/**", "/uploads/characters/**").permitAll()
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
}
