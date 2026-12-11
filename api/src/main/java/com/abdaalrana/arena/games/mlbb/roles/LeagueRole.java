package com.abdaalrana.arena.games.mlbb.roles;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A wheel role in one league (Fighter, Tank, ...). Not to be confused with a user's role. */
@Entity
@Table(name = "roles")
@Getter
@Setter
@NoArgsConstructor
public class LeagueRole {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "league_id")
    private Long leagueId;

    private String name;

    @Column(name = "sort_order")
    private int sortOrder;

    private boolean active = true;

    private String color;

    private String icon;

    public LeagueRole(Long leagueId, String name, int sortOrder, String color, String icon) {
        this.leagueId = leagueId;
        this.name = name;
        this.sortOrder = sortOrder;
        this.color = color;
        this.icon = icon;
    }
}
