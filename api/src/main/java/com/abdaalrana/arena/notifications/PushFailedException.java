package com.abdaalrana.arena.notifications;

/** A push that didn't go out but may on another try: OneSignal unreachable, busy or rate limiting. */
public class PushFailedException extends RuntimeException {

    public PushFailedException(String reason) {
        super(reason);
    }
}
