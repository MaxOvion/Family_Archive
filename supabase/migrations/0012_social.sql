-- family-archive: дружба, лайки постов, чтение профилей (социальная часть)
-- Применить в редакторе SQL Supabase (SQL Editor).

-- ===== Дружба (запросы на подтверждение) =====
create table if not exists friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid references auth.users(id) on delete cascade not null,
  addressee_id uuid references auth.users(id) on delete cascade not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','blocked')),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (requester_id, addressee_id)
);

alter table friendships enable row level security;

drop policy if exists "friendships visible to participants" on friendships;
create policy "friendships visible to participants" on friendships
  for select using ( auth.uid() = requester_id or auth.uid() = addressee_id );

drop policy if exists "users can send friend requests" on friendships;
create policy "users can send friend requests" on friendships
  for insert with check ( auth.uid() = requester_id );

drop policy if exists "addressee can accept or decline" on friendships;
create policy "addressee can accept or decline" on friendships
  for update using ( auth.uid() = addressee_id )
  with check ( auth.uid() = addressee_id );

drop policy if exists "participants can delete friendship" on friendships;
create policy "participants can delete friendship" on friendships
  for delete using ( auth.uid() = requester_id or auth.uid() = addressee_id );

-- ===== Лайки постов =====
create table if not exists post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id integer references posts(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  created_at timestamptz default now(),
  unique (post_id, user_id)
);

alter table post_likes enable row level security;

drop policy if exists "post likes visible to all" on post_likes;
create policy "post likes visible to all" on post_likes
  for select using ( true );

drop policy if exists "users can manage own post likes" on post_likes;
create policy "users can manage own post likes" on post_likes
  for all using ( auth.uid() = user_id ) with check ( auth.uid() = user_id );

-- ===== Профили: базовые поля видны любому авторизованному пользователю (поиск по соцсети) =====
alter table profiles enable row level security;

drop policy if exists "profiles basic fields visible to authenticated" on profiles;
create policy "profiles basic fields visible to authenticated" on profiles
  for select using ( auth.role() = 'authenticated' );

-- ===== Сообщения: видеть и отправлять могут только участники диалога =====
alter table messages enable row level security;

drop policy if exists "messages visible to participants" on messages;
create policy "messages visible to participants" on messages
  for select using ( auth.uid() = sender_id or auth.uid() = receiver_id );

drop policy if exists "users can insert own messages" on messages;
create policy "users can insert own messages" on messages
  for insert with check ( auth.uid() = sender_id );

drop policy if exists "participants can delete messages in own chats" on messages;
create policy "participants can delete messages in own chats" on messages
  for delete using ( auth.uid() = sender_id );

-- ===== Фотографии: читать может любой авторизованный (отображение в профилях) =====
alter table photos enable row level security;

drop policy if exists "photos visible to authenticated" on photos;
create policy "photos visible to authenticated" on photos
  for select using ( auth.role() = 'authenticated' );

drop policy if exists "users can manage own photos" on photos;
create policy "users can manage own photos" on photos
  for all using ( auth.uid() = user_id ) with check ( auth.uid() = user_id );

-- ===== Индексы =====
create index if not exists friendships_requester_idx on friendships(requester_id);
create index if not exists friendships_addressee_idx on friendships(addressee_id);
create index if not exists friendships_status_idx on friendships(status);
create index if not exists post_likes_post_idx on post_likes(post_id);
create index if not exists messages_receiver_unread_idx on messages(receiver_id, is_read) where is_read = false;
