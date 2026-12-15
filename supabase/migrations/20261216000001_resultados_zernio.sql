-- Resultados de todos os posts: peças importadas do Zernio, formato "post" e várias leituras de métrica por peça. Só adiciona.

-- de onde veio a peça: criada na FORJA ou importada do Zernio (GET /api/cron/importar-zernio)
alter table public.pieces add column if not exists origem text not null default 'forja' check (origem in ('forja', 'zernio'));

-- formato novo: post (1 imagem). Código PO01, PO02…
alter table public.pieces drop constraint if exists pieces_format_check;
alter table public.pieces add constraint pieces_format_check check (format in ('reel', 'carrossel', 'short', 'story', 'post'));

create or replace function public.material_prefixo(fmt text, mat text) returns text
language sql immutable as $$
  select case
    when mat = '3d' then '3D'
    when mat = 'react' then 'RCT'
    when fmt = 'carrossel' then 'CA'
    when fmt = 'short' then 'SH'
    when fmt = 'story' then 'ST'
    when fmt = 'post' then 'PO'
    else 'RE'
  end
$$;

-- métricas: uma linha por peça, plataforma e leitura (48h e 7d). As que já existem ficam como leitura de 48h.
alter table public.piece_metrics add column if not exists leitura text not null default '48h' check (leitura in ('48h', '7d'));
alter table public.piece_metrics add column if not exists lido_em timestamptz not null default now();
update public.piece_metrics set lido_em = fetched_at where lido_em <> fetched_at;

alter table public.piece_metrics drop constraint if exists piece_metrics_pkey;
alter table public.piece_metrics add primary key (piece_id, platform, leitura);
