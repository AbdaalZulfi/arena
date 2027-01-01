package com.abdaalrana.arena.games.mlbb.heroes;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.games.mlbb.heroes.VersusFrame.Face;

/**
 * Where each hero's face is in Moonton's painting, measured by hand (seed/mlbb/faces.csv; the app's copy for the
 * hero cards is faceSpots.ts). A hero that isn't in it, such as a new one, gets the usual place.
 */
@Component
class FaceSpots {

    private static final String FILE = "seed/mlbb/faces.csv";

    private final Map<String, Face> faces = new HashMap<>();

    FaceSpots() {
        try (BufferedReader in = new BufferedReader(new InputStreamReader(new ClassPathResource(FILE).getInputStream(), StandardCharsets.UTF_8))) {
            in.readLine(); // name,x,y,tall
            for (String line = in.readLine(); line != null; line = in.readLine()) {
                if (line.isBlank()) continue;
                String[] v = line.split(",");
                faces.put(v[0], new Face(Double.parseDouble(v[1]), Double.parseDouble(v[2]), Double.parseDouble(v[3])));
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read " + FILE, e);
        }
    }

    Face of(String hero) {
        return faces.getOrDefault(hero, Face.DEFAULT);
    }
}
