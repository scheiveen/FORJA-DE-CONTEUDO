-- Pedido do tipo post (1 imagem no feed). Só amplia a lista.
alter table public.requests drop constraint if exists requests_tipo_check;
alter table public.requests add constraint requests_tipo_check check (tipo in ('reel_noticia', 'carrossel', 'post', '3d', 'react', 'copy', 'outro'));
