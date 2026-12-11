package com.abdaalrana.arena.games.mlbb.seed;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.core.io.ClassPathResource;

/** Reads the seed CSVs. They contain no quotes or embedded commas, so a plain split is enough. */
final class SeedCsv {

    private SeedCsv() {
    }

    /** Rows as header -> value maps, with their 1-based line number in the file. */
    record Row(int line, Map<String, String> values) {
        String get(String key) {
            String v = values.get(key);
            return v == null ? "" : v.trim();
        }
    }

    static List<Row> read(String classpathLocation) {
        ClassPathResource file = new ClassPathResource(classpathLocation);
        try (BufferedReader in = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String header = in.readLine();
            if (header == null) throw new IllegalStateException(classpathLocation + " is empty");
            String[] keys = header.replace("\uFEFF", "").split(",", -1);
            List<Row> rows = new ArrayList<>();
            String line;
            int number = 1;
            while ((line = in.readLine()) != null) {
                number++;
                if (line.isBlank()) continue;
                String[] values = line.split(",", -1);
                Map<String, String> map = new LinkedHashMap<>();
                for (int i = 0; i < keys.length; i++) map.put(keys[i].trim(), i < values.length ? values[i] : "");
                rows.add(new Row(number, map));
            }
            return rows;
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read " + classpathLocation, e);
        }
    }
}
