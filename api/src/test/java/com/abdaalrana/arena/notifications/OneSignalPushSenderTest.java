package com.abdaalrana.arena.notifications;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** OneSignal rejects bare placeholder external ids such as "1", so Arena prefixes them. */
class OneSignalPushSenderTest {

    @Test
    void externalIdsArePrefixedSoTheFirstUserIsNotAPlaceholder() {
        assertThat(OneSignalPushSender.externalId(1L)).isEqualTo("arena-1");
        assertThat(OneSignalPushSender.externalId(42L)).isEqualTo("arena-42");
    }

    @Test
    void onlyATroubleThatMayPassIsRetried() {
        assertThat(OneSignalPushSender.worthRetrying(503)).isTrue();
        assertThat(OneSignalPushSender.worthRetrying(429)).isTrue();
        assertThat(OneSignalPushSender.worthRetrying(400)).isFalse();
        assertThat(OneSignalPushSender.worthRetrying(401)).isFalse();
    }

    @Test
    void a200WithAnEmptyIdReachedNobody() {
        JsonMapper json = JsonMapper.builder().build();
        var none = OneSignalPushSender.read(json, "{\"id\":\"\",\"errors\":[\"All included players are not subscribed\"]}");
        assertThat(none.reached()).isFalse();
        assertThat(none.problem()).contains("not subscribed");
        var some = OneSignalPushSender.read(json, "{\"id\":\"abc\",\"errors\":{\"invalid_aliases\":{\"external_id\":[\"arena-3\"]}}}");
        assertThat(some.reached()).isTrue();
        assertThat(some.problem()).contains("arena-3");
        assertThat(OneSignalPushSender.read(json, "{\"id\":\"abc\"}").problem()).isNull();
    }
}
