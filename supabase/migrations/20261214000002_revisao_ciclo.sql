-- Ciclo de revisão: origem do ajuste, rodadas do revisor, versões da peça e alerta de revisão atrasada. Só adiciona.

-- quem pediu o ajuste aberto: o Erick (painel) ou o revisor (parecer reprovado)
alter table public.pieces add column if not exists adjustment_source text check (adjustment_source in ('erick', 'revisor'));
-- reprovações seguidas do revisor; zera quando o Erick pede ajuste
alter table public.pieces add column if not exists review_round int not null default 0 check (review_round >= 0);

-- ajustes já abertos: o texto do parecer começa com "Revisor (" (ver reviewNote em src/lib/revisor.ts)
update public.pieces
set adjustment_source = case when adjustment_note like 'Revisor (%' then 'revisor' else 'erick' end
where adjustment_requested_at is not null and adjustment_source is null;

-- rodadas máximas antes de a peça ir para o Erick mesmo reprovada; nota mínima 8 para espaços novos
alter table public.spaces add column if not exists review_max_rounds int not null default 3 check (review_max_rounds between 1 and 10);
alter table public.spaces alter column review_min_score set default 8;

-- versões: uma linha a cada envio do Hermes que muda mídia, legenda ou capa. Só referências (storage:// ou https://).
create table public.piece_versions (
  id uuid primary key default gen_random_uuid(),
  piece_id uuid not null references public.pieces(id) on delete cascade,
  n int not null check (n >= 1),
  media jsonb not null default '[]'::jsonb,
  cover_url text,
  caption text not null default '',
  message text,
  created_at timestamptz not null default now(),
  unique (piece_id, n)
);

alter table public.piece_versions enable row level security;
create policy owner_all on public.piece_versions for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update, delete on public.piece_versions to authenticated;
grant select, insert, update, delete on public.piece_versions to service_role;

-- alerta novo: peça ainda em revisão/correção a menos de 60 min do horário (referencia = <piece_id>@<scheduled_at>)
alter table public.alerts drop constraint if exists alerts_tipo_check;
alter table public.alerts add constraint alerts_tipo_check check (tipo in ('conta_desconectada', 'post_falhou', 'post_atrasado', 'revisao_atrasada'));
