package com.abdaalrana.arena.cards;

import java.time.Instant;
import java.util.List;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.CardPower;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.common.ApiNullable;

public final class CardDtos {

    /**
     * One of your packs: the tournament it came from, the card it's for, and once scratched (openedAt)
     * whether the card was inside (won) and as which copy you hold it now (rarity: rare or legendary).
     */
    public record PackDto(Long id, Long tournamentId, String title, CardRefDto card, Instant createdAt, @ApiNullable Instant openedAt,
            @ApiNullable Boolean won, @ApiNullable String rarity) {
    }

    private CardDtos() {
    }

    /**
     * A power card of the deck (PLAN.md 3.9). Never who holds it (user decision 2026-12-17: nobody knows
     * your cards). taken: somebody in the league holds it (owner 2026-12-30: every card exists once, so the
     * library says which are taken, never by whom). kind: luck, rival, role or guard; rarity: always
     * rare, the look a card has where it is nobody's copy (a copy's own is on MyCardDto and on a play); cooldown: tournament, season, week, final or title_fight; play: how it's played.
     */
    public record CardDto(Long id, String key, String name, String kind, String rarity, Long titleId, String title,
            String description, String cooldown, PlayDto play, boolean taken) {
    }

    /**
     * How a card is played, from its power. timing: game (in a game, before you pick), answer (only as an
     * answer to a card played on you) or outside (from your cards, outside a game). In a game: target
     * (self, opponent, or both: the game for both of you), choose (nothing, their_hero, role or option;
     * a role or an option is declared as the card is played, a hero is pointed at after it has landed),
     * mirrorable. Outside: prompt, the question
     * its choices answer. An answer: stops, it stops the card it answers (Leech doesn't: theirs stands).
     * options: what a card that chooses "option" chooses from (the battle spells), else empty. inMatch: a card
     * that's used (timing outside) is used from your cards in a match, not from My power cards.
     */
    public record PlayDto(String timing, @ApiNullable String target, @ApiNullable String choose, boolean mirrorable,
            @ApiNullable String prompt, boolean stops, List<String> options, boolean inMatch) {

        static PlayDto of(CardPower power) {
            return switch (power) {
                case GamePower g -> new PlayDto("game", g.target().name().toLowerCase(), g.choose().name().toLowerCase(), g.mirrorable(), null, false, g.options(), false);
                case OutsidePower o -> new PlayDto("outside", null, null, false, o.prompt(), false, List.of(), o.inMatch());
                case AnswerPower a -> new PlayDto("answer", null, null, false, null, a.undoes(), List.of(), false);
                default -> new PlayDto(power.timing().name().toLowerCase(), null, null, false, null, false, List.of(), false);
            };
        }
    }

    /** One of your own cards: your copy's rarity (rare or legendary), since when, and where you won it (null: given at release). */
    public record MyCardDto(Long cardId, String rarity, Instant since, @ApiNullable Long wonInTournamentId, @ApiNullable String wonIn) {
    }

    /** A card named on a tournament: the one on the line. */
    public record CardRefDto(Long id, String key, String name, String kind) {
    }
}
