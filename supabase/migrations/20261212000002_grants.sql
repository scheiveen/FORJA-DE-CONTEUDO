-- Projetos novos do Supabase não dão GRANT automático nas tabelas criadas por SQL.
-- authenticated: só as tabelas do painel (RLS continua valendo). service_role: tudo (API do Hermes e cron).
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on public.spaces, public.pieces, public.piece_events, public.piece_metrics to authenticated;
grant select, insert, update, delete on public.spaces, public.pieces, public.piece_events, public.piece_metrics, public.api_tokens, public.allowed_emails to service_role;
