package com.abdaalrana.arena;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.TreeSet;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import com.abdaalrana.arena.support.IntegrationTest;

/**
 * Writes the OpenAPI spec to packages/shared/openapi.json on every build. The TypeScript client is
 * generated from that file (pnpm --filter @arena/shared gen:api), and CI fails if the committed copy
 * is stale, so the app can't drift from the API.
 */
class OpenApiSpecExportTest extends IntegrationTest {

    private static final Path SPEC = Path.of("..", "packages", "shared", "openapi.json");

    @Test
    void exportsTheSpec() throws IOException {
        MvcTestResult result = get("/v3/api-docs", null);
        assertThat(result).hasStatusOk();
        JsonNode spec = read(result);
        assertThat(spec.get("paths").has("/v1/auth/login")).isTrue();
        assertThat(spec.get("paths").has("/v1/mlbb/leagues/{leagueId}/bootstrap")).isTrue();

        // Stable output: drop the server URL (test host), sort every object's keys, pretty-print.
        ((ObjectNode) spec).remove("servers");
        String pretty = json.rebuild().enable(SerializationFeature.INDENT_OUTPUT).build()
                .writeValueAsString(sorted(spec)).replace("\r\n", "\n") + "\n"; // LF on every OS
        Files.writeString(SPEC, pretty, StandardCharsets.UTF_8);
    }

    private JsonNode sorted(JsonNode node) {
        if (node.isObject()) {
            ObjectNode out = json.createObjectNode();
            new TreeSet<>(node.propertyNames()).forEach(name -> out.set(name, sorted(node.get(name))));
            return out;
        }
        if (node.isArray()) {
            ArrayNode out = json.createArrayNode();
            node.forEach(child -> out.add(sorted(child)));
            return out;
        }
        return node;
    }
}
