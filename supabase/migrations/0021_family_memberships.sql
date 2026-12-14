alter table public.profiles
  add column if not exists active_family_id uuid references auth.users(id) on delete set null;

create table if not exists public.family_members (
  family_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (family_id, member_id)
);

create index if not exists family_members_member_idx
  on public.family_members(member_id, family_id);

insert into public.family_members (family_id, member_id, role)
select id, id, 'owner'
from public.profiles
on conflict (family_id, member_id) do nothing;

insert into public.family_members (family_id, member_id, role)
select family_owner_id, id, 'member'
from public.profiles
where family_owner_id is not null and family_owner_id <> id
on conflict (family_id, member_id) do nothing;

update public.profiles
set active_family_id = coalesce(active_family_id, family_owner_id, id)
where active_family_id is null;

create or replace function public.is_current_family_member(target_family uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.family_members fm
    where fm.family_id = target_family
      and fm.member_id = auth.uid()
  );
$$;

revoke all on function public.is_current_family_member(uuid) from public;
grant execute on function public.is_current_family_member(uuid) to authenticated;

alter table public.family_members enable row level security;
drop policy if exists "family members read their own families" on public.family_members;
create policy "family members read their own families" on public.family_members
  for select to authenticated
  using (member_id = auth.uid() or public.is_current_family_member(family_id));
grant select on public.family_members to authenticated;

create or replace function public.sync_profile_family_memberships()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.family_members (family_id, member_id, role)
  values (new.id, new.id, 'owner')
  on conflict (family_id, member_id) do nothing;

  if new.family_owner_id is not null and new.family_owner_id <> new.id then
    insert into public.family_members (family_id, member_id, role)
    values (new.family_owner_id, new.id, 'member')
    on conflict (family_id, member_id) do nothing;
  end if;

  update public.profiles
  set active_family_id = coalesce(new.active_family_id, new.family_owner_id, new.id)
  where id = new.id and active_family_id is null;

  return new;
end;
$$;

drop trigger if exists profiles_create_family_memberships on public.profiles;
create trigger profiles_create_family_memberships
after insert on public.profiles
for each row execute function public.sync_profile_family_memberships();

create or replace function public.add_friend_to_family(target_family uuid, target_member uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null or target_family is null or target_member is null
    or target_member = viewer then
    raise exception 'Invalid family invitation';
  end if;

  if not exists (
    select 1 from public.family_members fm
    where fm.family_id = target_family
      and fm.member_id = viewer
      and fm.role = 'owner'
  ) then
    raise exception 'Only a family owner can add members';
  end if;

  if not exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and (
        (f.requester_id = viewer and f.addressee_id = target_member)
        or (f.addressee_id = viewer and f.requester_id = target_member)
      )
  ) then
    raise exception 'Family members can only be added from your accepted friends';
  end if;

  insert into public.family_members (family_id, member_id, role)
  values (target_family, target_member, 'member')
  on conflict (family_id, member_id) do nothing;

  update public.profiles
  set active_family_id = target_family
  where id = target_member;
end;
$$;

create or replace function public.switch_active_family(target_family uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null or target_family is null or not exists (
    select 1 from public.family_members fm
    where fm.family_id = target_family and fm.member_id = viewer
  ) then
    raise exception 'You are not a member of this family';
  end if;

  update public.profiles
  set active_family_id = target_family
  where id = viewer;
end;
$$;

revoke all on function public.add_friend_to_family(uuid, uuid) from public;
revoke all on function public.switch_active_family(uuid) from public;
grant execute on function public.add_friend_to_family(uuid, uuid) to authenticated;
grant execute on function public.switch_active_family(uuid) to authenticated;

drop policy if exists "family members read persons" on public.persons;
drop policy if exists "family members manage persons" on public.persons;
drop policy if exists "family members insert persons" on public.persons;
drop policy if exists "family members update persons" on public.persons;
drop policy if exists "album owners delete persons" on public.persons;
create policy "family members read persons" on public.persons
  for select using (public.is_current_family_member(user_id));
create policy "family members insert persons" on public.persons
  for insert with check (public.is_current_family_member(user_id));
create policy "family members update persons" on public.persons
  for update using (public.is_current_family_member(user_id))
  with check (public.is_current_family_member(user_id));
create policy "family members delete persons" on public.persons
  for delete using (public.is_current_family_member(user_id));

drop policy if exists "family members read events" on public.events;
drop policy if exists "family members manage events" on public.events;
create policy "family members read events" on public.events
  for select using (public.is_current_family_member(user_id));
create policy "family members insert events" on public.events
  for insert with check (public.is_current_family_member(user_id));
create policy "family members update events" on public.events
  for update using (public.is_current_family_member(user_id))
  with check (public.is_current_family_member(user_id));
create policy "family members delete events" on public.events
  for delete using (public.is_current_family_member(user_id));

drop policy if exists "photos visible" on public.photos;
drop policy if exists "photos visible to authenticated" on public.photos;
drop policy if exists "users manage own photos" on public.photos;
drop policy if exists "users can manage own photos" on public.photos;
create policy "family members read photos" on public.photos
  for select using (public.is_current_family_member(user_id));
create policy "family members manage photos" on public.photos
  for all using (public.is_current_family_member(user_id))
  with check (public.is_current_family_member(user_id));

notify pgrst, 'reload schema';
