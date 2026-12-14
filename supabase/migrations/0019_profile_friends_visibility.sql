alter table public.friendships enable row level security;

drop policy if exists "authenticated users can view accepted friendships" on public.friendships;
create policy "authenticated users can view accepted friendships" on public.friendships
  for select to authenticated
  using (status = 'accepted');

grant select on public.friendships to authenticated;
