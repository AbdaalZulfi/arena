package com.abdaalrana.arena.accounts;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GameAccountRepository extends JpaRepository<GameAccount, Long> {

    List<GameAccount> findByStatusNot(String status);
}
