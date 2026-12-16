-- Capa do post como aparece na rede (Instagram/YouTube), copiada do Zernio para o Storage pelo cron de métricas. Só adiciona.
-- storage://<espaço>/rede/<peça>-<plataforma>.jpg
alter table public.pieces add column if not exists capa_rede text;
