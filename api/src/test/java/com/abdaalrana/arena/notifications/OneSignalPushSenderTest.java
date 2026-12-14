package com.abdaalrana.arena.notifications;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** OneSignal rejects bare placeholder external ids such as "1", so Arena prefixes them. */
class OneSignalPushSenderTest {

    @Test
    void externalIdsArePrefixedSoTheFirstUserIsNotAPlaceholder() {
        assertThat(OneSignalPushSender.externalId(1L)).isEqualTo("arena-1");
        assertThat(OneSignalPushSender.externalId(42L)).isEqualTo("arena-42");
    }
}
