package com.abdaalrana.arena.people;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GameAccountRepository extends JpaRepository<GameAccount, Long> {

    List<GameAccount> findByStatusNot(String status);
}
