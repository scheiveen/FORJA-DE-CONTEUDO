-- Aprovar o roteiro antes de renderizar: plano da peça, ajuste de roteiro e configuração por espaço. Só adiciona.

-- plano que o Hermes manda com a peça em Roteiro: {gancho, legenda, roteiro, formato, duracao, storyboard[], referencias[], checklist[]}
alter table public.pieces add column if not exists plano jsonb check (plano is null or jsonb_typeof(plano) = 'object');
-- quando o Erick aprovou o roteiro (ou quando o espaço dispensa a aprovação); volta a null se o Hermes mandar um roteiro novo
alter table public.pieces add column if not exists roteiro_aprovado_em timestamptz;

-- "Mudar" no card do plano volta como ajuste com origem roteiro
alter table public.pieces drop constraint if exists pieces_adjustment_source_check;
alter table public.pieces add constraint pieces_adjustment_source_check check (adjustment_source in ('erick', 'revisor', 'roteiro'));

-- "Exigir aprovação de roteiro" (padrão ligado). Desligado: peça com plano vai direto para Produção.
alter table public.spaces add column if not exists require_script_approval boolean not null default true;

-- etapa Roteiro antes de Produção nos espaços que não têm (o padrão de espaços novos já tem)
update public.spaces
set stages = case
  when array_position(stages, 'Produção') is null then array['Roteiro'] || stages
  else stages[1:array_position(stages, 'Produção') - 1] || array['Roteiro'] || stages[array_position(stages, 'Produção'):]
end
where not ('Roteiro' = any(stages));

create index if not exists pieces_roteiro_idx on public.pieces (roteiro_aprovado_em) where plano is not null;
