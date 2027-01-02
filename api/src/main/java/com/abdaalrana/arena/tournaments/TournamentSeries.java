package com.abdaalrana.arena.tournaments;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** One series of a tournament: first to winsNeeded between two players (PLAN.md 3.9). */
@Entity
@Table(name = "tournament_series")
@Getter
@Setter
@NoArgsConstructor
public class TournamentSeries {

    public static final String ROUND_ROBIN = "round_robin";
    public static final String QUALIFIER = "qualifier";
    public static final String CLIMB = "climb";
    public static final String DECIDER = "decider";
    /** Double elimination (user decision 2026-12-17): everyone plays everyone once, which sets the seeds. */
    public static final String GROUP = "group";
    public static final String UPPER = "upper";
    public static final String LOWER = "lower";
    public static final String GRAND = "grand";
    /** Lucky Lives (owner 2026-12-30): a round's game. */
    public static final String LIVES = "lives";
    /** King of the Hill (owner 2027-01-01): a game on the hill. Player 1 is the king, player 2 the challenger. */
    public static final String HILL = "hill";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "tournament_id")
    private Long tournamentId;

    private String stage;

    private int round;

    private int slot;

    private String role;

    @Column(name = "player1_id")
    private Long player1Id;

    @Column(name = "player2_id")
    private Long player2Id;

    @Column(name = "wins_needed")
    private int winsNeeded;

    @Column(name = "head_start1")
    private int headStart1;

    @Column(name = "head_start2")
    private int headStart2;

    public TournamentSeries(Long tournamentId, String stage, int round, int slot, String role, Long player1Id,
            Long player2Id, int winsNeeded) {
        this.tournamentId = tournamentId;
        this.stage = stage;
        this.round = round;
        this.slot = slot;
        this.role = role;
        this.player1Id = player1Id;
        this.player2Id = player2Id;
        this.winsNeeded = winsNeeded;
    }

    /** Series whose players depend on earlier results: the ladder, the decider, the knockout and the hill. */
    public boolean isDependent() {
        return CLIMB.equals(stage) || DECIDER.equals(stage) || UPPER.equals(stage) || LOWER.equals(stage) || GRAND.equals(stage)
                || HILL.equals(stage);
    }
}
