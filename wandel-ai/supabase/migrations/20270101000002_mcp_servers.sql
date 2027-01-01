create table if not exists public.mcp_servers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  server_url text not null check (char_length(server_url) <= 2048),
  connected boolean not null default false,
  protocol_version text,
  credentials_encrypted text,
  oauth_pending_encrypted text,
  oauth_state_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcp_servers_user_created_idx
  on public.mcp_servers (user_id, created_at);

alter table public.mcp_servers enable row level security;

drop policy if exists "Users manage their own MCP servers" on public.mcp_servers;
create policy "Users manage their own MCP servers"
  on public.mcp_servers
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.mcp_servers to authenticated;
