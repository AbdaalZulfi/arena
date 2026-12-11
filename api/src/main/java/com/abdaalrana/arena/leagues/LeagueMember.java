package com.abdaalrana.arena.leagues;

import java.io.Serializable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Who plays in a league, and in what order (also chart series order, PLAN.md 9.3). */
@Entity
@Table(name = "league_members")
@IdClass(LeagueMember.Key.class)
@Getter
@Setter
@NoArgsConstructor
public class LeagueMember {

    @Id
    @Column(name = "league_id")
    private Long leagueId;

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "sort_order")
    private int sortOrder;

    private boolean active = true;

    public LeagueMember(Long leagueId, Long userId, int sortOrder) {
        this.leagueId = leagueId;
        this.userId = userId;
        this.sortOrder = sortOrder;
    }

    public record Key(Long leagueId, Long userId) implements Serializable {
        public Key() {
            this(null, null);
        }
    }
}
