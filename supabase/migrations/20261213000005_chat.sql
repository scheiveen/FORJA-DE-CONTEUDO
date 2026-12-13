-- Chat com o Hermes: conversa livre, opcionalmente sobre uma peça ou um pedido. Só adiciona.
-- lida_pelo_hermes: o Hermes marca em POST /api/hermes/chat/lidas. lida_pelo_erick: badge "resposta nova" no menu.

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.spaces(id) on delete cascade,
  autor text not null check (autor in ('erick', 'hermes')),
  texto text not null check (length(trim(texto)) > 0),
  piece_id uuid references public.pieces(id) on delete set null,
  request_id uuid references public.requests(id) on delete set null,
  anexos text[] not null default '{}' check (array_position(anexos, null) is null),
  lida_pelo_hermes boolean not null default false,
  lida_pelo_erick boolean not null default false,
  created_at timestamptz not null default now()
);
create index chat_messages_created_idx on public.chat_messages (created_at);
create index chat_messages_nao_lidas_idx on public.chat_messages (created_at) where not lida_pelo_hermes and autor = 'erick';

alter table public.chat_messages enable row level security;
create policy owner_all on public.chat_messages for all to authenticated using (public.is_owner()) with check (public.is_owner());

grant select, insert, update, delete on public.chat_messages to authenticated;
grant select, insert, update, delete on public.chat_messages to service_role;
