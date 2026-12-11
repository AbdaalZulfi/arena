package com.abdaalrana.arena.common;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.PropertyCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;

/**
 * The contract the app's TypeScript client is generated from (PLAN.md 4.1). Disabled in prod.
 * Every DTO property is required unless annotated {@link ApiNullable}, which makes it optional and
 * nullable instead.
 */
@Configuration
public class OpenApiConfig {

    private static final String NULLABLE_MARK = "x-arena-nullable";

    @Bean
    public OpenAPI arenaOpenApi() {
        return new OpenAPI()
                .info(new Info().title("Arena API").version("v1"))
                .components(new Components().addSecuritySchemes("bearer",
                        new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList("bearer"));
    }

    /** Tags @ApiNullable properties and lets them be null. */
    @Bean
    public PropertyCustomizer nullableProperties() {
        return (property, type) -> {
            boolean nullable = type.getCtxAnnotations() != null
                    && Arrays.stream(type.getCtxAnnotations()).anyMatch(a -> a instanceof ApiNullable);
            if (!nullable || property == null) return property;
            Schema<?> result = property;
            if (property.get$ref() != null) {
                // A $ref can't carry siblings reliably: express "Ref | null" as anyOf.
                Schema<Object> wrapper = new Schema<>();
                wrapper.setAnyOf(new ArrayList<>(List.of(new Schema<>().$ref(property.get$ref()), nullSchema())));
                result = wrapper;
            } else if (property.getTypes() != null && !property.getTypes().isEmpty()) {
                Set<String> types = new LinkedHashSet<>(property.getTypes());
                types.add("null");
                property.setTypes(types);
            } else if (property.getType() != null) {
                property.setTypes(new LinkedHashSet<>(List.of(property.getType(), "null")));
            }
            result.addExtension(NULLABLE_MARK, true);
            return result;
        };
    }

    /** Marks every unmarked property of every component schema as required, then removes the marks. */
    @Bean
    public OpenApiCustomizer requiredByDefault() {
        return openApi -> {
            if (openApi.getComponents() == null || openApi.getComponents().getSchemas() == null) return;
            for (Schema<?> schema : openApi.getComponents().getSchemas().values()) {
                Map<String, Schema> properties = schema.getProperties();
                if (properties == null) continue;
                Set<String> required = new LinkedHashSet<>(schema.getRequired() == null ? List.of() : schema.getRequired());
                properties.forEach((name, property) -> {
                    boolean nullable = property.getExtensions() != null && property.getExtensions().containsKey(NULLABLE_MARK);
                    if (nullable) {
                        required.remove(name);
                        property.getExtensions().remove(NULLABLE_MARK);
                        if (property.getExtensions().isEmpty()) property.setExtensions(null);
                    } else {
                        required.add(name);
                    }
                });
                schema.setRequired(required.isEmpty() ? null : new ArrayList<>(required));
            }
        };
    }

    private static Schema<Object> nullSchema() {
        Schema<Object> s = new Schema<>();
        s.setTypes(new LinkedHashSet<>(List.of("null")));
        return s;
    }
}
