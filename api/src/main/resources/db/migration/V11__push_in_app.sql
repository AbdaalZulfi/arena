-- V11 (PLAN.md 3.10): when a user's Android app last said its push is on. While that's recent
-- (30 days), their pushes go to the app only, not also to a browser they once switched on.
alter table users add column push_app_at timestamptz;
