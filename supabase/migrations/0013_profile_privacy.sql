alter table profiles
  add column if not exists privacy jsonb not null default '{}'::jsonb;
