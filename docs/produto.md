# FORJA — produto

Painel da máquina de conteúdo do Erick. O Hermes produz as peças (vídeo, carrossel, legenda, capa) e manda para a FORJA pela API. O Erick abre no celular, vê a fila do dia com o preview real, aprova (vai agendado para o Zernio) ou pede ajuste (volta para o Hermes). 48h depois de publicar (e de novo aos 7 dias), as métricas aparecem em Resultados, inclusive dos posts que saíram direto pelo Zernio, com a capa como está no Instagram.

## Quem usa

- **Erick** — único usuário do painel (`erick@4-aii.com`). Usa no celular.
- **Hermes** — agente que cria/atualiza peças, lê ajustes pedidos, marca publicado e grava métricas pela API `/api/hermes/*`.

## Conceitos

- **Espaço** — um cliente: marca/perfil (seed: **Rush**). Tem lista ordenada de etapas, regras da marca, as próprias chaves (Zernio, ElevenLabs, HeyGen, Higgsfield), contas do Zernio (Instagram e YouTube) e fuso horário. Sem Zernio conectado, o espaço não publica. Datas da peça são mostradas e enviadas ao Zernio no fuso do espaço.
- **Etapas padrão** — Pauta → Roteiro → Revisão → Produção → Aguardando aprovação → Aprovado → Agendado → Publicado. Editáveis por espaço. **Aprovado** = o Erick aprovou uma peça sem horário; falta **Agendar** (data/hora ou "Postar agora"), e só aí o post vai para o Zernio.
- **Etapa Roteiro** — o Hermes manda o **plano** (gancho, legenda, roteiro, storyboard, referências, checklist de regras) e espera o Erick aprovar antes de renderizar. Dá para desligar por espaço (**Exigir aprovação de roteiro**).
- **Peça** — título, formato (reel, carrossel, post, short, story), plataformas (Instagram/YouTube), feed ou teste (trial reel), data/hora prevista, legenda, título do YouTube, capa, mídias em ordem, etapa, notas, histórico e ids dos posts no Zernio.
- **Código** — toda peça tem um código curto que não muda: RE01 (reel), CA01 (carrossel), PO01 (post), SH01 (short), ST01 (story), 3D01 e RCT01 (React). Aparece na Fila, Peças, Semana, Ajustes, Resultados, pedido, chat e notificações, e o Hermes busca por ele (`codigo=RE03`).
- **Mídia** — URL `https://` externa ou arquivo no bucket privado `midias` do Supabase, gravado como `storage://<caminho>` e trocado por signed URL na hora de mostrar (1h) ou de mandar ao Zernio (7 dias).

## Telas

Layout por tamanho: celular (< 768px) uma coluna e menu inferior; tablet (768–1023px) menu inferior e 2 colunas onde cabe (Fila, Peça, Ajustes); desktop (≥ 1024px) barra lateral fixa com o espaço ativo no topo e conteúdo até 1200px. Vídeo e carrossel nunca passam de 70vh e mantêm 9:16 ou 4:5. Resultados vira tabela no desktop. Sem scroll horizontal em nenhum tamanho (`overflow-x: clip`).

**Espaço ativo (multi-cliente):** um seletor único com a logo e o nome do cliente fica abaixo da logo da FORJA (desktop) ou no topo da tela (celular). Tudo mostra e cria só no espaço ativo (cookie `forja_espaco`): Hoje, Fila, Semana, Pedidos, Peças, Ajustes, Radar, Hermes, Resultados, Alertas, contadores e notificações. Os formulários (+ Pedido, Novo pedido, peça, chat) não têm mais seletor de espaço. Criar um espaço já o deixa ativo. Logo do espaço em Espaços → espaço → Geral (PNG, JPG ou WebP até 1 MB, no bucket privado).

Menu inferior no celular: **Hoje, Pedidos, Radar, Hermes** e **Mais** (Fila, Semana, Ajustes, Peças, Resultados, Alertas, Espaços). Botão flutuante **+ Pedido** em todas as telas (menos no chat e no formulário completo): o que quer (com ditado), link ou anexo e horário opcionais; vira pedido do tipo Outro no primeiro espaço (ou no escolhido).

No topo das telas (menos na Hoje, que já mostra isso no corpo): **X aguardando aprovação hoje** (etapa Aguardando aprovação com data de hoje) e **Y ajustes pendentes**. Peça não aprovada com horário em menos de 2h (ou que já passou) ganha selo vermelho ⏰ na Fila, na Peça, na Semana e em Peças.

| Tela | O que faz |
| --- | --- |
| **Hoje** (home, `/`) | Uma tela para o celular. Seções separadas, na ordem do que pede decisão: alertas, **Roteiros para aprovar** (card Plano com **Aprovar roteiro** e **Mudar**), **Para aprovar** (peças em Aguardando aprovação) e **Hermes perguntou** (pedidos em `aguardando_erick`, responder ali, com ditado). Cada peça vem com **Aprovar** e **Ajustar** no card (Ajustar abre o texto com microfone pt-BR e envia direto). Tocar na miniatura abre a peça em tela cheia: player 9:16 (carrossel com swipe), legenda logo abaixo e **Copiar legenda**. **Em produção agora**: peças em Produção/Revisão e pedidos `em_producao` com a última mensagem do Hermes, a barra Peguei → Roteiro → Render → Revisão → Pronto e as notas Copy/Execução quando o revisor manda. **Aprovadas sem horário**: peças em Aprovado, com **Agendar** no card. **Agendado hoje e amanhã**: lista compacta com horário. |
| **Fila** (`/fila`) | Peças com data no período (Hoje, Amanhã, Semana), filtro por espaço. Card por horário com player de vídeo ou carrossel com swipe, legenda (com **Copiar legenda**), **Aprovar** e **Ajustar** (com ditado). |
| **Semana** | 7 dias a partir de hoje (← → navega), peças de todos os espaços. Cor por etapa, ícone por formato e feed/teste; tocar abre a peça. Grade dia × hora a partir de 768px, lista por dia no celular. Alerta quando dois posts do mesmo Instagram ficam a menos de 1h. |
| **Pedidos** | Trabalho para o Hermes: **+ Novo pedido** (tipo, espaço, briefing, links, anexos no Storage, horário desejado, urgente). Lista por status (Aguardando Erick primeiro; concluídos e cancelados recolhidos). Detalhe com a conversa com o Hermes, campo de resposta, mudança de status, **Excluir pedido** (em qualquer status, com confirmação; também pela lixeira na lista; some com a conversa; se tiver peças, escolhe **com as peças** ou **só o pedido**; a ideia do Radar volta para nova) e link para as peças geradas. Badge no menu com os pedidos em `aguardando_erick`. |
| **Hermes** | Chat em tela cheia com o Hermes: texto e anexo. **Conversar sobre esta peça** (card da Fila e detalhe da peça) e **Conversar sobre este pedido** abrem o chat com um chip do contexto. "Hermes vai responder em ~1–3 min" enquanto ele não leu. Badge no menu com respostas novas. |
| **Radar** | Relatórios do Hermes sobre o perfil e os concorrentes (filtro perfil / concorrentes / todos, mais recente primeiro). Detalhe com o resumo, os destaques (cards no celular, tabela no desktop) e as ideias, com selo na recomendada. Qualquer coisa vira pedido: a ideia (mesmo descartada; a que já virou pedido ganha **Outro pedido**), cada destaque (post de referência no briefing e nos links) e o relatório inteiro (resumo e destaques no briefing). **Virar pedido** abre o + Novo pedido preenchido e marca a ideia; **Descartar** pede um motivo curto, que o Hermes lê para não repetir. Badge no menu com as ideias novas. |
| **Ajustes** | Ajustes pedidos e ainda não resolvidos (o mesmo que o Hermes lê em `GET /api/hermes/ajustes`). |
| **Peças** | Lista por espaço, criar e editar peça (com upload para o Storage), histórico. **Excluir peça** em qualquer etapa (no detalhe e pela lixeira nos cards de Hoje): agendada e não publicada é cancelada no Zernio antes (se o Zernio falhar, não apaga); publicada some só da FORJA, o post fica na rede. |
| **Resultados** | Filtro por espaço, período (7, 14, 30 dias) e origem (todas, FORJA, Zernio). Mediana de views por formato (Reel feed, Reel teste, Carrossel, Post, Short). Ranking por views (soma IG + YT) com miniatura, alcance, comentários, salvamentos, compartilhamentos, tempo médio e link do post; selo verde "N× a mediana" (2× ou mais) e vermelho "abaixo de metade da mediana"; selo da leitura (`48h` ou `7d`). **Teste × Feed** compara o mesmo vídeo quando saiu como teste e no feed. Peças publicadas sem métrica ficam em "Sem métricas ainda". |
| **Espaços** | Um espaço por cliente. Lista com **Pronto**/**Configurar**; cada espaço tem as abas **Geral** (nome, fuso, etapas, revisor, exigir aprovação de roteiro), **Marca** (tom de voz, público, cores, fontes, palavras proibidas, temas vetados, CTA, cases, @, narração; o Hermes lê), **Integrações** (Zernio com Buscar contas, ElevenLabs com voice_id, HeyGen e Higgsfield opcionais; chave no Vault, só `•••• últimos 4`; Testar conexão, Trocar, Remover) e **Pronto** (checklist). Criar espaço abre o onboarding Marca → Integrações → Pronto. Botão Sair. |

## Pedidos (entrada de trabalho)

Erick cria o pedido → `na_fila`. Hermes lê `GET /api/hermes/requests?status=na_fila`, muda para `em_producao`, pergunta o que precisar (`aguardando_erick` + mensagem), cria a peça pela API de peças e vincula com `/pieces`, e fecha com `concluido`. Resposta do Erick em `aguardando_erick` devolve o pedido para `em_producao`. Tabelas `requests` e `request_messages` (migration `20261213000001_pedidos.sql`, RLS pela allowlist).

## Revisor

O Hermes revisa no servidor dele (fora do app) as peças em **Revisão**, com os critérios do espaço, e manda o parecer: nota, problemas com o segundo do vídeo, sugestões e medidas (LUFS, duração, cortes por segundo, quadros vazios, silêncio máximo, palavras proibidas). Nota ≥ mínimo (padrão 7) → Aguardando aprovação; abaixo → volta para Produção com os problemas no histórico. Em Espaços dá para editar os critérios e a nota mínima, e ligar ou desligar o revisor (desligado, a peça pula a revisão). No card da Fila e no detalhe, clicar no segundo de um problema pula o vídeo para aquele ponto; **Revisar de novo** devolve a peça para Revisão. Reprovada, a peça volta para o Hermes corrigir sozinho ("Hermes corrigindo, rodada N de 3"), sem entrar em Ajustes; na última rodada vai para aprovação com selo vermelho "Revisor não aprovou". O detalhe da peça tem as abas Editar, Revisões e Histórico, e o seletor de versões (v1, v2, v3) para comparar o que o Hermes mudou. Peça ainda em revisão a menos de 1h do horário abre o alerta "Revisão atrasada".

## Alertas de saúde

De hora em hora (Hermes) e 1x/dia (Vercel) a FORJA confere no Zernio as contas conectadas, os posts que falharam nas últimas 24h e os agendados atrasados há mais de 15 min. Alerta aberto aparece numa faixa vermelha no topo de todas as telas, com link para a peça ou para Espaços; o histórico fica em **Alertas**. O alerta se resolve sozinho quando o problema some, e o Hermes avisa no Telegram.

## Tempo real e notificações

As telas se atualizam sozinhas a cada 10 s (etapas, pedidos, alertas, chat), sem recarregar. Com a FORJA aberta em segundo plano, o aparelho notifica: peça aguardando aprovação, pedido esperando o Erick, alerta novo e resposta do Hermes (ativar em Mais).

## Fluxo

0. (Com aprovação de roteiro ligada) Hermes manda a peça em **Roteiro** com o `plano`; Erick aprova (vai para **Produção**, o Hermes lê em `GET /api/hermes/roteiros?status=aprovado` e renderiza) ou pede mudança (o Hermes lê em `?status=ajuste` e reenvia o plano).
1. Hermes cria a peça (`POST /api/hermes/pieces`) com mídias → etapa **Aguardando aprovação**.
2. Erick abre a Hoje (ou a Fila) e:
   - **Aprovar** → um post no Zernio por plataforma (idempotente, `x-request-id = <peça>-<plataforma>`), grava os ids e vai para **Agendado**. Peça **sem horário**: Aprovar só leva para **Aprovado**; o post é criado depois, no **Agendar**.
   - **Ajustar** → escreve o que mudar; a peça volta para **Produção** e entra em Ajustes. Se já estava agendada, o post é cancelado no Zernio.
3. Hermes lê `GET /api/hermes/ajustes`, refaz e reenvia a peça com `resolve_adjustment: true`.
4. Depois de publicado: o cron diário grava as métricas 48h depois (e marca **Publicado** com o link) e de novo aos 7 dias, ou o Hermes usa `/publicado` e `/metricas`.

## Regras do Zernio (vêm da operação real)

- Instagram reel: capa em `instagramThumbnail`; teste (trial) leva `trialParams: {graduationStrategy: "MANUAL"}`. Trial só vale para reel.
- Carrossel: imagens em ordem, sem `platformSpecificData`. Post: exatamente 1 imagem, só Instagram. Story: `contentType: "story"`.
- YouTube: exatamente 1 vídeo, capa em `mediaItems[0].thumbnail`, `title` (≤100, `#shorts` nos Shorts), público, não infantil.
- `scheduledFor` em hora local sem fuso + `timezone` do espaço.
