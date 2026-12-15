-- Etapa "Aprovado" entre "Aguardando aprovação" e "Agendado": o Erick aprova e decide o horário depois.
-- Aditiva: nenhuma coluna nova (pieces.scheduled_at já aceita null, pieces.stage é texto livre);
-- só inclui a etapa na lista dos espaços e no padrão de espaços novos. Nenhuma peça muda de etapa.

alter table public.spaces
  alter column stages set default array['Pauta','Roteiro','Revisão','Produção','Aguardando aprovação','Aprovado','Agendado','Publicado'];

update public.spaces
set stages = case
  when array_position(stages, 'Agendado') is null then stages || array['Aprovado']
  else stages[1:array_position(stages, 'Agendado') - 1] || array['Aprovado'] || stages[array_position(stages, 'Agendado'):]
end
where not ('Aprovado' = any(stages));

-- lista do Hermes (GET /api/hermes/pieces?stage=Aprovado) e seção "Aprovadas sem horário" da tela Hoje
create index if not exists pieces_stage_idx on public.pieces (stage);
