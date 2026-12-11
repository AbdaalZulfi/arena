package com.abdaalrana.arena.users;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<UserAccount, Long> {

    Optional<UserAccount> findByUsername(String username);

    Optional<UserAccount> findByName(String name);

    Optional<UserAccount> findByNameIgnoreCase(String name);

    boolean existsByRole(UserRole role);

    long countByRoleAndDisabledAtIsNull(UserRole role);

    List<UserAccount> findAllByOrderByNameAsc();
}
