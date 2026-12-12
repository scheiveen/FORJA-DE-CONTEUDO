-- FORJA MVP: espaços, peças, eventos, métricas, tokens da API do Hermes e bucket de mídias.
-- Acesso pelo app: só e-mails da tabela allowed_emails (RLS). A API do Hermes e o cron usam a chave secreta (ignora RLS).

create extension if not exists pgcrypto;

-- Quem pode entrar no painel ------------------------------------------------
create table public.allowed_emails (
  email text primary key check (email = lower(email))
);
insert into public.allowed_emails (email) values ('erick@4-aii.com');
alter table public.allowed_emails enable row level security;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.allowed_emails a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to authenticated;

-- Espaços -------------------------------------------------------------------
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  timezone text not null default 'America/Sao_Paulo',
  stages text[] not null default array['Pauta','Roteiro','Revisão','Produção','Aguardando aprovação','Agendado','Publicado'],
  zernio_instagram_account_id text,
  zernio_youtube_account_id text,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- Peças ---------------------------------------------------------------------
create table public.pieces (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  external_id text,
  title text not null check (length(trim(title)) > 0),
  format text not null default 'reel' check (format in ('reel','carrossel','short','story')),
  platforms text[] not null default array['instagram'] check (platforms <@ array['instagram','youtube']),
  mode text not null default 'feed' check (mode in ('feed','trial')),
  scheduled_at timestamptz,
  caption text not null default '',
  youtube_title text,
  cover_url text,
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  stage text not null default 'Pauta',
  notes text,
  zernio_post_ids jsonb not null default '{}'::jsonb check (jsonb_typeof(zernio_post_ids) = 'object'),
  platform_urls jsonb not null default '{}'::jsonb check (jsonb_typeof(platform_urls) = 'object'),
  adjustment_requested_at timestamptz,
  adjustment_note text,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, external_id)
);
create index pieces_scheduled_idx on public.pieces (scheduled_at);
create index pieces_adjustment_idx on public.pieces (adjustment_requested_at) where adjustment_requested_at is not null;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger pieces_touch before update on public.pieces
  for each row execute function public.touch_updated_at();

-- Histórico -----------------------------------------------------------------
create table public.piece_events (
  id uuid primary key default gen_random_uuid(),
  piece_id uuid not null references public.pieces(id) on delete cascade,
  kind text not null,
  message text,
  data jsonb not null default '{}'::jsonb,
  actor text not null default 'erick',
  created_at timestamptz not null default now()
);
create index piece_events_piece_idx on public.piece_events (piece_id, created_at desc);

-- Métricas (uma linha por peça e plataforma) --------------------------------
create table public.piece_metrics (
  piece_id uuid not null references public.pieces(id) on delete cascade,
  platform text not null check (platform in ('instagram','youtube')),
  views int,
  reach int,
  likes int,
  comments int,
  saves int,
  shares int,
  avg_watch_seconds numeric,
  completion_rate numeric,
  engagement_rate numeric,
  source text not null default 'zernio',
  raw jsonb,
  fetched_at timestamptz not null default now(),
  primary key (piece_id, platform)
);

-- Tokens da API do Hermes (só o hash sha256) --------------------------------
create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.api_tokens enable row level security; -- sem policy: só a chave secreta lê

-- RLS: o dono faz tudo; ninguém mais vê nada --------------------------------
alter table public.spaces enable row level security;
alter table public.pieces enable row level security;
alter table public.piece_events enable row level security;
alter table public.piece_metrics enable row level security;

create policy owner_all on public.spaces for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.pieces for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.piece_events for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.piece_metrics for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Storage: bucket privado de mídias -----------------------------------------
insert into storage.buckets (id, name, public) values ('midias', 'midias', false)
on conflict (id) do nothing;

create policy forja_midias_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'midias' and public.is_owner());
create policy forja_midias_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'midias' and public.is_owner());
create policy forja_midias_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'midias' and public.is_owner());
create policy forja_midias_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'midias' and public.is_owner());

-- Seed: espaço Rush ----------------------------------------------------------
insert into public.spaces (name, slug, timezone, zernio_instagram_account_id, zernio_youtube_account_id, position)
values ('Rush', 'rush', 'America/Sao_Paulo', '6b009b666fca2fef697e4fa6', '6b00cd5e79c49175beca1d76', 0);
