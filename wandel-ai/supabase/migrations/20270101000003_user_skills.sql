create table if not exists public.user_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '' check (char_length(description) <= 200),
  instructions text not null check (char_length(instructions) between 1 and 6000),
  category text not null default 'custom' check (category in ('custom', 'app', 'photo', 'video')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists user_skills_user_created_idx
  on public.user_skills(user_id, created_at desc);

alter table public.user_skills enable row level security;

drop policy if exists "Users manage own skills" on public.user_skills;
create policy "Users manage own skills" on public.user_skills
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_skills to authenticated;
