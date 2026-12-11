package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface CharacterRepository extends JpaRepository<CharacterEntity, Long> {

    List<CharacterEntity> findByGameIdOrderByNameAsc(String gameId);

    Optional<CharacterEntity> findByGameIdAndName(String gameId, String name);
}
