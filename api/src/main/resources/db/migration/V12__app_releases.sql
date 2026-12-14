-- V12 (PLAN.md 3.10): Android app versions, by their runtime version (the fingerprint of the
-- native code; a new APK has a new one). An admin announces a new one from the app they've just
-- installed; older apps then show an Install banner, and Android phones get a push.
create table app_releases (
  id               bigserial   primary key,
  platform         text        not null check (platform in ('android')),
  runtime_version  text        not null,
  released_at      timestamptz not null,
  released_by      bigint      references users(id),
  unique (platform, runtime_version)
);

-- APK build 6 (2026-12-14), the first with push and app updates on this runtime: the starting point.
insert into app_releases (platform, runtime_version, released_at)
values ('android', '91a089c8be44dc1da1bf79c30aa5bc4f20f098e1', '2026-12-14T12:26:00Z');
