-- Radar: relatórios do Hermes sobre o perfil e os concorrentes, com ideias que o Erick vira pedido ou descarta. Só adiciona.
-- destaques: [{perfil, formato, tema, curtidas, comentarios, views, url}]. request_id: pedido criado a partir da ideia.

create table public.radar_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.spaces(id) on delete cascade,
  tipo text not null check (tipo in ('perfil', 'concorrentes')),
  periodo_inicio date not null,
  periodo_fim date not null,
  titulo text not null check (length(trim(titulo)) > 0),
  resumo_md text not null default '',
  destaques jsonb not null default '[]' check (jsonb_typeof(destaques) = 'array'),
  created_at timestamptz not null default now(),
  check (periodo_fim >= periodo_inicio)
);
create index radar_reports_created_idx on public.radar_reports (created_at desc);

create table public.radar_ideas (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.radar_reports(id) on delete cascade,
  workspace_id uuid not null references public.spaces(id) on delete cascade,
  titulo text not null check (length(trim(titulo)) > 0),
  formato text not null default '',
  origem_url text,
  cena text not null default '',
  falta_definir text not null default '',
  ponto_fraco text not null default '',
  recomendada boolean not null default false,
  status text not null default 'nova' check (status in ('nova', 'virou_pedido', 'descartada')),
  motivo_descarte text,
  request_id uuid references public.requests(id) on delete set null,
  created_at timestamptz not null default now()
);
create index radar_ideas_report_idx on public.radar_ideas (report_id, created_at);
create index radar_ideas_status_idx on public.radar_ideas (status, created_at);

-- RLS: mesma allowlist das outras tabelas; a API do Hermes usa a chave secreta (ignora RLS)
alter table public.radar_reports enable row level security;
alter table public.radar_ideas enable row level security;
create policy owner_all on public.radar_reports for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.radar_ideas for all to authenticated using (public.is_owner()) with check (public.is_owner());

grant select, insert, update, delete on public.radar_reports, public.radar_ideas to authenticated;
grant select, insert, update, delete on public.radar_reports, public.radar_ideas to service_role;
