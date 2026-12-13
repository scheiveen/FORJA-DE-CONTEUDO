-- Código de material em toda peça: RE01, CA01, SH01, ST01, 3D01, RCT01. Só adiciona (e preenche as peças que já existem).
-- Prefixo: material (3d/react) se informado, senão o formato. Número sequencial por prefixo, para sempre (não reaproveita).
-- O código é dado na criação e não muda depois.

alter table public.pieces add column material text check (material in ('3d', 'react'));
alter table public.pieces add column codigo text unique; -- '' = "gere para mim" (o trigger troca antes de gravar)

create table public.material_counters (
  prefixo text primary key,
  ultimo integer not null default 0
);
alter table public.material_counters enable row level security;
create policy owner_all on public.material_counters for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.material_counters to authenticated;
grant select, insert, update on public.material_counters to service_role;

create or replace function public.material_prefixo(fmt text, mat text) returns text
language sql immutable as $$
  select case
    when mat = '3d' then '3D'
    when mat = 'react' then 'RCT'
    when fmt = 'carrossel' then 'CA'
    when fmt = 'short' then 'SH'
    when fmt = 'story' then 'ST'
    else 'RE'
  end
$$;

-- security definer: o painel (authenticated) não escreve direto no contador
create or replace function public.proximo_codigo(prefixo text) returns text
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into public.material_counters as c (prefixo, ultimo) values (proximo_codigo.prefixo, 1)
  on conflict on constraint material_counters_pkey do update set ultimo = c.ultimo + 1
  returning ultimo into n;
  return proximo_codigo.prefixo || lpad(n::text, 2, '0');
end $$;
revoke all on function public.proximo_codigo(text) from public;

create or replace function public.pieces_codigo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.codigo, '') = '' then
    new.codigo := public.proximo_codigo(public.material_prefixo(new.format, new.material));
  end if;
  return new;
end $$;
create trigger pieces_codigo before insert on public.pieces for each row execute function public.pieces_codigo();

-- peças que já existem: na ordem em que foram criadas, sem mexer no updated_at (versão do revisor e notificações)
alter table public.pieces disable trigger pieces_touch;
do $$
declare r record;
begin
  for r in select id, format, material from public.pieces where codigo is null order by created_at, id loop
    update public.pieces set codigo = public.proximo_codigo(public.material_prefixo(r.format, r.material)) where id = r.id;
  end loop;
end $$;

alter table public.pieces enable trigger pieces_touch;

alter table public.pieces alter column codigo set default '';
alter table public.pieces alter column codigo set not null;
