-- Alertas de saúde da publicação (contas do Zernio, posts que falharam ou atrasaram). Só adiciona.

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.spaces(id) on delete cascade,
  tipo text not null check (tipo in ('conta_desconectada', 'post_falhou', 'post_atrasado')),
  mensagem text not null,
  referencia text not null, -- accountId do Zernio (conta) ou _id do post no Zernio
  piece_id uuid references public.pieces(id) on delete set null,
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz,
  notificado boolean not null default false
);
-- no máximo um alerta aberto por espaço, tipo e referência
create unique index alerts_open_uniq on public.alerts (workspace_id, tipo, referencia) where resolvido_em is null;
create index alerts_criado_idx on public.alerts (criado_em desc);

alter table public.alerts enable row level security;
create policy owner_all on public.alerts for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update, delete on public.alerts to authenticated;
grant select, insert, update, delete on public.alerts to service_role;
