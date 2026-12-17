-- Logo de cada espaço (cliente): storage://<caminho> no bucket midias ou https://. Só adiciona.
alter table public.spaces add column if not exists logo_url text;
