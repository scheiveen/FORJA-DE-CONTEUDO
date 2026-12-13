-- Pedidos: ponto de entrada de trabalho para o Hermes. Só adiciona (nada é alterado ou apagado).
-- workspace_id = espaço (tabela spaces). piece_ids = peças geradas a partir do pedido.

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.spaces(id) on delete cascade,
  tipo text not null check (tipo in ('reel_noticia', 'carrossel', '3d', 'react', 'copy', 'outro')),
  titulo text not null check (length(trim(titulo)) > 0),
  briefing text not null default '',
  links text[] not null default '{}',
  anexos text[] not null default '{}' check (array_position(anexos, null) is null),
  horario_desejado timestamptz,
  prioridade text not null default 'normal' check (prioridade in ('normal', 'urgente')),
  status text not null default 'na_fila' check (status in ('na_fila', 'em_producao', 'aguardando_erick', 'concluido', 'cancelado')),
  piece_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index requests_status_idx on public.requests (status, created_at);
create index requests_workspace_idx on public.requests (workspace_id);
create trigger requests_touch before update on public.requests
  for each row execute function public.touch_updated_at();

create table public.request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  autor text not null check (autor in ('erick', 'hermes')),
  texto text not null check (length(trim(texto)) > 0),
  created_at timestamptz not null default now()
);
create index request_messages_request_idx on public.request_messages (request_id, created_at);

-- RLS: mesma allowlist das outras tabelas; a API do Hermes usa a chave secreta (ignora RLS)
alter table public.requests enable row level security;
alter table public.request_messages enable row level security;
create policy owner_all on public.requests for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.request_messages for all to authenticated using (public.is_owner()) with check (public.is_owner());

grant select, insert, update, delete on public.requests, public.request_messages to authenticated;
grant select, insert, update, delete on public.requests, public.request_messages to service_role;
