alter table public.profiles
  add column if not exists public_id text;

create unique index if not exists profiles_public_id_unique_idx
  on public.profiles(public_id)
  where public_id is not null;

create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('contact', 'message')),
  target_user_id uuid references auth.users(id) on delete cascade,
  target_id bigint,
  other_user_id uuid references auth.users(id) on delete cascade,
  label text,
  created_at timestamptz not null default now()
);

alter table public.favorites
  add column if not exists type text not null default 'message',
  add column if not exists target_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists target_id bigint,
  add column if not exists other_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists label text,
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.favorites'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (user_id, type, target_user_id)'
  ) then
    alter table public.favorites
      add constraint favorites_user_type_target_user_key
      unique (user_id, type, target_user_id);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.favorites'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (user_id, type, target_id)'
  ) then
    alter table public.favorites
      add constraint favorites_user_type_target_id_key
      unique (user_id, type, target_id);
  end if;
end;
$$;

create index if not exists favorites_user_idx
  on public.favorites(user_id);

alter table public.favorites enable row level security;

drop policy if exists "users manage own favorites" on public.favorites;
create policy "users manage own favorites" on public.favorites
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.favorites to authenticated;

notify pgrst, 'reload schema';
