package com.abdaalrana.arena.games.mlbb.avatars;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AvatarRepository extends JpaRepository<AvatarEntity, Long> {

    List<AvatarEntity> findByUserIdIn(Collection<Long> userIds);
}
