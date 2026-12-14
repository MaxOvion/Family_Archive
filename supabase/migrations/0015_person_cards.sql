alter table public.persons
  add column if not exists media jsonb not null default '[]'::jsonb,
  drop column if exists is_me,
  drop column if exists linked_user_id,
  drop column if exists birth_place,
  drop column if exists death_date,
  drop column if exists city;

comment on column public.persons.user_id is
  'Family album owner; this does not identify the person represented by the card.';

update public.persons
set birth_date = left(birth_date, 4)
where birth_date ~ '^[0-9]{4}(-|$)';

create or replace function public.prevent_person_album_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'A person card cannot be moved to another family album';
  end if;
  return new;
end;
$$;

drop trigger if exists persons_album_owner_immutable on public.persons;
create trigger persons_album_owner_immutable
before update of user_id on public.persons
for each row execute function public.prevent_person_album_change();

drop policy if exists "family members read persons" on public.persons;
drop policy if exists "family members manage persons" on public.persons;

create policy "family members read persons" on public.persons
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.family_owner_id = persons.user_id
    )
  );

create policy "family members insert persons" on public.persons
  for insert with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.family_owner_id = persons.user_id
    )
  );

create policy "family members update persons" on public.persons
  for update using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.family_owner_id = persons.user_id
    )
  )
  with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.family_owner_id = persons.user_id
    )
  );

create policy "album owners delete persons" on public.persons
  for delete using (auth.uid() = user_id);
