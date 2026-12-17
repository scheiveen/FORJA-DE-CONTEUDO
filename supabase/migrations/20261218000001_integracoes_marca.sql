-- Vários clientes: integrações por espaço (chaves no Supabase Vault), regras da marca e auditoria. Só adiciona.
-- O segredo nunca sai por RLS: a tabela guarda só o id do segredo no Vault. Ler o valor é só para a chave secreta
-- (função integracao_segredo); cadastrar, trocar e remover passam por funções que conferem is_owner().

-- Espaços ---------------------------------------------------------------------
-- usa_chave_env: espaço que já existia continua usando ZERNIO_API_KEY quando não tem integração própria.
-- Espaço novo nasce false: sem Zernio conectado, não publica (nunca cai na conta do Erick por engano).
alter table public.spaces add column if not exists usa_chave_env boolean not null default false;
update public.spaces set usa_chave_env = true;

-- marca: {tom_de_voz, publico, cores[], fontes, palavras_proibidas[], temas_vetados[], cta_padrao, cases[{texto, link}], perfil, narracao, notas}
alter table public.spaces add column if not exists marca jsonb not null default '{}' check (jsonb_typeof(marca) = 'object');

update public.spaces set marca = jsonb_build_object(
  'tom_de_voz', 'Português natural. Legenda sóbria, sem visual cartoon. Fatos com fonte.',
  'publico', '',
  'cores', '[]'::jsonb,
  'fontes', '',
  'palavras_proibidas', '["aprov", "seu ok", "espera o", "Black", "série"]'::jsonb,
  'temas_vetados', '["IA falhando como tema"]'::jsonb,
  'cta_padrao', 'CTA de pergunta, nunca de venda nem "link da bio".',
  'cases', '[]'::jsonb,
  'perfil', '',
  'narracao', '',
  'notas', 'Gancho nos 2 primeiros segundos. Nada parado mais de 1,5 s. Nenhum quadro só com fundo.'
) where slug = 'rush' and marca = '{}'::jsonb;

-- Integrações -----------------------------------------------------------------
create table public.space_integrations (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  provider text not null check (provider in ('zernio', 'elevenlabs', 'heygen', 'higgsfield')),
  secret_id uuid not null, -- vault.secrets.id
  meta jsonb not null default '{}' check (jsonb_typeof(meta) = 'object'), -- sem segredo: final (últimos 4), voice_id…
  status text not null default 'pendente' check (status in ('pendente', 'conectado', 'erro')),
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, provider)
);
create trigger space_integrations_touch before update on public.space_integrations for each row execute function public.touch_updated_at();

-- Auditoria: quem, quando, provedor e o quê (nunca o valor)
create table public.integration_events (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  provider text not null,
  acao text not null check (acao in ('cadastro', 'troca', 'remocao', 'teste', 'leitura', 'meta')),
  ator text not null,
  ok boolean not null default true,
  detalhe text,
  created_at timestamptz not null default now()
);
create index integration_events_space_idx on public.integration_events (space_id, created_at desc);
create index integration_events_leitura_idx on public.integration_events (space_id, provider, created_at desc) where acao = 'leitura';

alter table public.space_integrations enable row level security;
alter table public.integration_events enable row level security;
create policy owner_select on public.space_integrations for select to authenticated using (public.is_owner());
create policy owner_update on public.space_integrations for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_select on public.integration_events for select to authenticated using (public.is_owner());
create policy owner_insert on public.integration_events for insert to authenticated with check (public.is_owner());

-- painel: lê, grava o resultado do teste e a meta; nunca insere/apaga direto (só pelas funções abaixo)
grant select on public.space_integrations to authenticated;
grant update (meta, status, last_tested_at, last_error) on public.space_integrations to authenticated;
grant select, insert on public.integration_events to authenticated;
grant select, insert, update, delete on public.space_integrations, public.integration_events to service_role;

-- Cadastrar ou trocar (segredo vazio = só atualiza a meta) ---------------------
create or replace function public.integracao_salvar(p_space uuid, p_provider text, p_secret text, p_meta jsonb)
returns void
language plpgsql security definer set search_path = public, vault as $$
declare
  v_row public.space_integrations;
  v_ator text := coalesce(auth.jwt() ->> 'email', 'desconhecido');
  v_secret text := nullif(trim(coalesce(p_secret, '')), '');
  v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
begin
  if not public.is_owner() then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_provider not in ('zernio', 'elevenlabs', 'heygen', 'higgsfield') then raise exception 'provedor inválido'; end if;
  if jsonb_typeof(v_meta) <> 'object' then raise exception 'meta deve ser objeto'; end if;
  if v_secret is not null and length(v_secret) < 8 then raise exception 'chave curta demais'; end if;

  select * into v_row from public.space_integrations where space_id = p_space and provider = p_provider for update;

  if v_row.id is null then
    if v_secret is null then raise exception 'informe a chave'; end if;
    insert into public.space_integrations (space_id, provider, secret_id, meta)
    values (p_space, p_provider,
      vault.create_secret(v_secret, 'forja_' || p_space || '_' || p_provider, 'FORJA: chave ' || p_provider || ' do espaço ' || p_space),
      v_meta || jsonb_build_object('final', right(v_secret, 4)));
    insert into public.integration_events (space_id, provider, acao, ator) values (p_space, p_provider, 'cadastro', v_ator);
  elsif v_secret is not null then
    perform vault.update_secret(v_row.secret_id, v_secret);
    update public.space_integrations
      set meta = v_meta || jsonb_build_object('final', right(v_secret, 4)), status = 'pendente', last_error = null, last_tested_at = null
      where id = v_row.id;
    insert into public.integration_events (space_id, provider, acao, ator) values (p_space, p_provider, 'troca', v_ator);
  else
    update public.space_integrations set meta = v_meta || jsonb_build_object('final', v_row.meta ->> 'final') where id = v_row.id;
    insert into public.integration_events (space_id, provider, acao, ator) values (p_space, p_provider, 'meta', v_ator);
  end if;
end;
$$;

create or replace function public.integracao_remover(p_space uuid, p_provider text)
returns void
language plpgsql security definer set search_path = public, vault as $$
declare
  v_row public.space_integrations;
begin
  if not public.is_owner() then raise exception 'sem permissão' using errcode = '42501'; end if;
  select * into v_row from public.space_integrations where space_id = p_space and provider = p_provider for update;
  if v_row.id is null then return; end if;
  delete from public.space_integrations where id = v_row.id;
  delete from vault.secrets where id = v_row.secret_id;
  insert into public.integration_events (space_id, provider, acao, ator)
  values (p_space, p_provider, 'remocao', coalesce(auth.jwt() ->> 'email', 'desconhecido'));
end;
$$;

-- Ler o valor: só a chave secreta (servidor: Aprovar/Agendar, crons e GET .../segredo do Hermes). null = sem integração.
create or replace function public.integracao_segredo(p_space uuid, p_provider text)
returns text
language sql stable security definer set search_path = public, vault as $$
  select d.decrypted_secret
  from public.space_integrations i
  join vault.decrypted_secrets d on d.id = i.secret_id
  where i.space_id = p_space and i.provider = p_provider;
$$;

revoke all on function public.integracao_salvar(uuid, text, text, jsonb) from public, anon;
revoke all on function public.integracao_remover(uuid, text) from public, anon;
revoke all on function public.integracao_segredo(uuid, text) from public, anon, authenticated;
grant execute on function public.integracao_salvar(uuid, text, text, jsonb) to authenticated;
grant execute on function public.integracao_remover(uuid, text) to authenticated;
grant execute on function public.integracao_segredo(uuid, text) to service_role;

-- Alertas: erro de integração de um espaço (chave inválida, Zernio fora) ------
alter table public.alerts drop constraint if exists alerts_tipo_check;
alter table public.alerts add constraint alerts_tipo_check check (tipo in ('conta_desconectada', 'post_falhou', 'post_atrasado', 'revisao_atrasada', 'integracao_erro'));
