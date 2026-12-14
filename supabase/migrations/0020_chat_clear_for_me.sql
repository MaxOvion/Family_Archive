create table if not exists public.chat_clears (
  user_id uuid not null references auth.users(id) on delete cascade,
  peer_id uuid not null references auth.users(id) on delete cascade,
  cleared_through_id bigint not null default 0 check (cleared_through_id >= 0),
  primary key (user_id, peer_id),
  check (user_id <> peer_id)
);

alter table public.chat_clears enable row level security;

drop policy if exists "users read own chat clears" on public.chat_clears;
create policy "users read own chat clears" on public.chat_clears
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "users write own chat clears" on public.chat_clears;
create policy "users write own chat clears" on public.chat_clears
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "users update own chat clears" on public.chat_clears;
create policy "users update own chat clears" on public.chat_clears
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.chat_clears to authenticated;

create or replace function public.clear_chat_for_me(target_peer uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
  cutoff bigint;
begin
  if viewer is null or target_peer is null or target_peer = viewer then
    raise exception 'Invalid chat participant';
  end if;

  select coalesce(max(m.id), 0)
    into cutoff
    from public.messages m
    where (m.sender_id = viewer and m.receiver_id = target_peer)
       or (m.sender_id = target_peer and m.receiver_id = viewer);

  insert into public.chat_clears as existing_clear (user_id, peer_id, cleared_through_id)
    values (viewer, target_peer, cutoff)
  on conflict (user_id, peer_id) do update
    set cleared_through_id = greatest(existing_clear.cleared_through_id, excluded.cleared_through_id);
end;
$$;

revoke all on function public.clear_chat_for_me(uuid) from public;
grant execute on function public.clear_chat_for_me(uuid) to authenticated;

notify pgrst, 'reload schema';
