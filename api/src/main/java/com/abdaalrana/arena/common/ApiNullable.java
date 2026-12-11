package com.abdaalrana.arena.common;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a DTO field that may be null or absent. Every other field is required in the OpenAPI spec
 * (see OpenApiConfig), so the generated TypeScript types say exactly what can be missing.
 */
@Target({ElementType.FIELD, ElementType.METHOD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ApiNullable {
}
