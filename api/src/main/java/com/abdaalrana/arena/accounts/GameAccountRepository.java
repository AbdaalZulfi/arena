package com.abdaalrana.arena.accounts;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GameAccountRepository extends JpaRepository<GameAccount, Long> {

    List<GameAccount> findByStatusNot(String status);

    java.util.Optional<GameAccount> findByUserIdAndGameId(Long userId, String gameId);

    java.util.Optional<GameAccount> findByGameIdAndExternalId(String gameId, String externalId);
}
