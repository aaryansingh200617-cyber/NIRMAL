-- BreatheWise schema. Every user table is protected by Row Level Security.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  created_at timestamptz not null default now()
);

create table public.preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 32768),
  updated_at timestamptz not null default now()
);

create table public.family_members (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 4096),
  created_at timestamptz not null default now()
);

create table public.chat_messages (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 8000),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.alerts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  body text not null check (char_length(body) <= 1000),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  mode text not null,
  baseline text not null,
  distance_km numeric not null check (distance_km > 0 and distance_km <= 2000),
  occupancy int not null default 1 check (occupancy between 1 and 20),
  created_at timestamptz not null default now()
);

create index on public.family_members (user_id);
create index on public.chat_messages (user_id, created_at);
create index on public.alerts (user_id, created_at);
create index on public.activity_logs (user_id, log_date);

alter table public.profiles enable row level security;
alter table public.preferences enable row level security;
alter table public.family_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.alerts enable row level security;
alter table public.activity_logs enable row level security;

create policy "own profile" on public.profiles
  for all to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own preferences" on public.preferences
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own family" on public.family_members
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own chat" on public.chat_messages
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own alerts" on public.alerts
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own activity" on public.activity_logs
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on
  public.profiles, public.preferences, public.family_members,
  public.chat_messages, public.alerts, public.activity_logs
to authenticated;

-- Create a profile row automatically for each new account.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
