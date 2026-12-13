-- Revisor: parecer de um segundo modelo de IA antes da aprovação. Só adiciona.

alter table public.spaces add column if not exists review_criteria text;
alter table public.spaces add column if not exists review_min_score numeric(3,1) not null default 7 check (review_min_score between 0 and 10);

-- critérios padrão do Rush (só se ainda não houver)
update public.spaces set review_criteria = $$- Gancho nos 2 primeiros segundos.
- Ritmo: nada parado mais de 1,5 s.
- Legenda legível e sóbria, sem visual cartoon.
- Nenhum quadro só com fundo.
- Fatos e números com fonte.
- CTA de interação (pergunta), nunca de venda nem "link da bio".
- Palavras proibidas: aprov, seu ok, espera o, Black, série.
- Nada de IA falhando como tema.
- Português natural, sem cara de IA.$$
where slug = 'rush' and review_criteria is null;

create table public.piece_reviews (
  id uuid primary key default gen_random_uuid(),
  piece_id uuid not null references public.pieces(id) on delete cascade,
  status text not null check (status in ('ok', 'erro')),
  nota numeric(3,1) check (nota between 0 and 10),
  aprovado boolean,
  problemas jsonb not null default '[]'::jsonb, -- [{tipo, descricao}]
  sugestoes jsonb not null default '[]'::jsonb, -- [texto]
  resumo text,
  erro text,
  min_score numeric(3,1),
  criteria text,
  provider text not null,
  model text not null,
  usage jsonb not null default '{}'::jsonb, -- tokens informados pelo provedor
  provider_files jsonb not null default '{}'::jsonb, -- arquivos já enviados ao provedor (reuso em "Revisar de novo")
  duration_ms int,
  created_at timestamptz not null default now()
);
create index piece_reviews_piece_idx on public.piece_reviews (piece_id, created_at desc);

alter table public.piece_reviews enable row level security;
create policy owner_all on public.piece_reviews for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update, delete on public.piece_reviews to authenticated;
grant select, insert, update, delete on public.piece_reviews to service_role;
