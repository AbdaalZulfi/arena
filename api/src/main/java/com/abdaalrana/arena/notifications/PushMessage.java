package com.abdaalrana.arena.notifications;

import java.util.List;

/**
 * One push notification to some users (PLAN.md 3.10). userIds are Arena user ids, which the apps
 * register with OneSignal as their external id. path: where a tap opens, e.g. /tournaments/9.
 * appOnly: these users have the Android app with push on, so it goes to the app and not their browsers.
 */
public record PushMessage(List<Long> userIds, String heading, String body, String path, boolean appOnly) {
}
