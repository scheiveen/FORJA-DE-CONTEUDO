-- Revisor feito pelo Hermes fora do app: a FORJA só guarda o parecer e controla as etapas. Só adiciona.

alter table public.spaces add column if not exists review_enabled boolean not null default true;

alter table public.piece_reviews add column if not exists versao text; -- updated_at da peça quando o Hermes a revisou
alter table public.piece_reviews add column if not exists medidas jsonb not null default '{}'::jsonb; -- lufs, duracao, cortes_por_seg, quadros_vazios, silencio_max, palavras_proibidas
alter table public.piece_reviews add column if not exists revisor text; -- ex.: hermes-revisor
-- colunas da versão anterior (provedor no app) ganham padrão para o parecer do Hermes não precisar delas
alter table public.piece_reviews alter column status set default 'ok';
alter table public.piece_reviews alter column provider set default 'hermes';
alter table public.piece_reviews alter column model set default '';

-- critérios padrão do Rush, versão do Hermes (só troca se ainda estiver no texto padrão anterior)
update public.spaces set review_criteria = $$- Gancho nos 2 primeiros segundos.
- Nada parado mais de 1,5 s.
- Legenda sóbria, sem visual cartoon.
- Nenhum quadro só com fundo.
- Fatos com fonte.
- CTA de pergunta, nunca de venda nem "link da bio".
- Palavras proibidas: aprov, seu ok, espera o, Black, série.
- Nada de IA falhando como tema.
- Português natural.$$
where slug = 'rush' and (review_criteria is null or review_criteria like '- Gancho nos 2 primeiros segundos.%Português natural, sem cara de IA.');
