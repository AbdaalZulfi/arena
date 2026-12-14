-- V10 (PLAN.md 3.10, push notifications): the "entries close in an hour" push goes out once.
alter table tournaments add column reminder_sent_at timestamptz;
