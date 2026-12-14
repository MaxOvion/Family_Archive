update public.profiles
set privacy = (coalesce(privacy, '{}'::jsonb)
  || jsonb_build_object('hide_posts', coalesce(privacy->'hide_posts', privacy->'hide_photos', 'false'::jsonb)))
  - 'hide_photos'
where privacy ? 'hide_photos'
   or not (coalesce(privacy, '{}'::jsonb) ? 'hide_posts');

create or replace function public.refresh_post_like_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_post_id bigint;
begin
  target_post_id := case when tg_op = 'DELETE' then old.post_id else new.post_id end;
  update public.posts
  set likes = (select count(*) from public.post_likes where post_id = target_post_id)
  where id = target_post_id;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists post_likes_refresh_count on public.post_likes;
create trigger post_likes_refresh_count
after insert or delete on public.post_likes
for each row execute function public.refresh_post_like_count();

update public.posts p
set likes = (select count(*) from public.post_likes l where l.post_id = p.id);

drop policy if exists "posts visible or public" on public.posts;
create policy "posts visible or public" on public.posts
  for select using (
    is_public
    or auth.uid() = user_id
    or exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = auth.uid() and f.addressee_id = posts.user_id)
          or (f.addressee_id = auth.uid() and f.requester_id = posts.user_id)
        )
    )
  );

create or replace function public.guard_recipient_message_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() = old.receiver_id and auth.uid() <> old.sender_id then
    if new.id is distinct from old.id
      or new.sender_id is distinct from old.sender_id
      or new.receiver_id is distinct from old.receiver_id
      or new.text is distinct from old.text
      or new.created_at is distinct from old.created_at
      or new.is_read is not true then
      raise exception 'Recipients may only mark messages as read';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_guard_recipient_update on public.messages;
create trigger messages_guard_recipient_update
before update on public.messages
for each row execute function public.guard_recipient_message_update();

drop policy if exists "recipients mark messages read" on public.messages;
create policy "recipients mark messages read" on public.messages
  for update using (auth.uid() = receiver_id)
  with check (auth.uid() = receiver_id);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'messages'
    ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
