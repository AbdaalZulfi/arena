-- V13 (PLAN.md 3.10): every reminder sent to a person, so each goes out once (also across restarts)
-- and nobody gets more than two a day. subject: what it was about (a date, a series, a match).
create table reminders (
  id         bigserial   primary key,
  league_id  bigint      not null references leagues(id),
  user_id    bigint      not null references users(id),
  kind       text        not null check (kind in ('nightly', 'pick', 'quiet', 'recap', 'danger')),
  subject    text        not null,
  sent_at    timestamptz not null,
  unique (league_id, user_id, kind, subject)
);
create index reminders_user on reminders (user_id, sent_at);
