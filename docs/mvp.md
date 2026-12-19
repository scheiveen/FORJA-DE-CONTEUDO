# FORJA — MVP: como testar, usuário, env vars, API do Hermes e o que falta

## Estado

- Código em `main` (local, **sem push**). Nada na Vercel.
- Supabase `zrgwjulhhmkwcioylrdl` (us-west-2) com o schema aplicado (`supabase/migrations/2026121200000{1,2}_*.sql`), espaço **Rush** criado com as contas do Zernio (IG `6b009b666fca2fef697e4fa6`, YT `6b00cd5e79c49175beca1d76` — as mesmas que o Hermes usa hoje; confira em Espaços).
- Auth: cadastro público **desligado** (`disable_signup`), Site URL `http://localhost:3000`, redirect permitido para `localhost:3000` e `127.0.0.1:3000`.
- Token do Hermes gerado (valor só no `.env.local` como `FORJA_HERMES_TOKEN`, hash na tabela `api_tokens`). `CRON_SECRET` gerado no `.env.local`. `ZERNIO_API_KEY` vazia.

## 1. Criar o seu usuário (uma vez)

Ninguém criou senha por você. No dashboard do Supabase:

1. **Authentication → Users → Add user → Create new user**.
2. E-mail `erick@4-aii.com`, uma senha **escolhida por você**, marque **Auto Confirm User** → Create.
3. Na FORJA, entre com **Entrar com senha**, ou use **Receber link de acesso** (link mágico; abra no mesmo navegador em que pediu).

Outro e-mail não entra: o login recusa, o proxy desloga e a RLS não mostra nada (tabela `allowed_emails`). Para liberar alguém: adicione em `src/lib/allowlist.ts` **e** `insert into allowed_emails`.

> O e-mail do link mágico sai pelo SMTP padrão do Supabase (poucos envios por hora). Para um usuário é suficiente; senha não depende disso.

## 2. Rodar local

```bash
cd ~/Documents/FORJA-DE-CONTEUDO
npm install
npm run dev            # http://localhost:3000
npm run lint && npm test && npm run build
```

Roteiro de teste no celular (ou DevTools em 390px):

1. Entre. A **Fila** abre em Hoje. Sem peças: "Nada previsto".
2. Crie uma peça de teste pela API (curl abaixo) com data de hoje → aparece na Fila com o player/carrossel.
3. **Aprovar** numa peça **sem horário** → vai para **Aprovado** (não chama o Zernio) e aparece em Hoje → "Aprovadas sem horário"; ali, **Agendar** abre data/hora e "Postar agora". **Aprovar** numa peça com horário, sem `ZERNIO_API_KEY` → mensagem vermelha "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio." (nada quebra).
4. **Pedir ajuste** → escreva, Enviar → "Ajuste pedido. A peça voltou para Produção."; aparece em **Ajustes** e em `GET /api/hermes/ajustes`.
5. **Peças → Nova**: crie com upload de arquivo (vai para o bucket privado como `storage://…`).
6. **Resultados**: grave métricas com o curl `/metricas` e veja o card.
7. Com a chave do Zernio no `.env.local`: Aprovar agenda de verdade (use uma peça de teste e apague o post no Zernio depois, ou use Pedir ajuste, que cancela o post).

## 3. Variáveis de ambiente

| Variável | Onde | Para quê |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | app (Vercel) | URL do projeto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | app (Vercel) | chave pública (`sb_publishable_`) |
| `SUPABASE_SECRET_KEY` | app (Vercel, servidor) | API do Hermes, cron, signed URLs (`sb_secret_`) |
| `ZERNIO_API_KEY` | app (Vercel, servidor) | Chave do Zernio **dos espaços antigos** (`usa_chave_env = true`, ex.: Rush) que não cadastraram chave própria. Espaço novo usa a chave dele, cadastrada em Espaços → Integrações (Supabase Vault). |
| `CRON_SECRET` | app (Vercel) e Hermes | protege `/api/cron/metricas` e `/api/cron/saude` (a Vercel manda `Authorization: Bearer $CRON_SECRET`) |
| `SUPABASE_ACCESS_TOKEN` | só local | Management API (migrations, tipos). Não vai para a Vercel. |
| `FORJA_HERMES_TOKEN` | só Hermes/local | Bearer da API do Hermes. O app não lê; valida pelo sha256 em `api_tokens`. |

Trocar o token do Hermes: `openssl rand -hex 32` → `insert into api_tokens (name, token_hash) values ('hermes-v2', '<sha256 hex>')` → apagar a linha antiga.

## 4. API do Hermes

Base local `http://localhost:3000`. Todas exigem `Authorization: Bearer $FORJA_HERMES_TOKEN` (401 sem ele). Respostas em JSON; erro = `{"error": "..."}`.

```bash
set -a; source .env.local; set +a
B=http://localhost:3000; H="Authorization: Bearer $FORJA_HERMES_TOKEN"; J="Content-Type: application/json"
```

### Criar ou atualizar peça — `POST /api/hermes/pieces`

Upsert por `id`, ou por `space` + `external_id` (use o slug da peça do Hermes). Na criação, sem `stage`, entra em **Aguardando aprovação** se tiver mídia.

**Código do material:** toda peça ganha um `codigo` na criação, que não muda depois: `RE01` (reel), `CA01` (carrossel), `PO01` (post de 1 imagem), `SH01` (short), `ST01` (story), `3D01` e `RCT01`. Para 3D e React, mande `"material": "3d"` ou `"material": "react"` na criação (é ignorado em atualização). A numeração é por prefixo e nunca se repete; o `codigo` vem em todas as respostas de peça. Migration `20261213000006_codigos.sql`.

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces -d '{
  "space": "rush",
  "external_id": "2026-12-14-noticia-astra",
  "title": "GPT Astra mudou o preço",
  "format": "reel",
  "platforms": ["instagram", "youtube"],
  "mode": "trial",
  "scheduled_at": "2026-12-14T19:30",
  "caption": "Legenda...\n\nLink na bio.",
  "youtube_title": "O preço do GPT Astra mudou",
  "cover_url": "storage://rush/2026-12-14/abcd1234-capa.jpg",
  "media": ["https://cdn.exemplo.com/noticia-astra.mp4"]
}'
```

Campos: `space` (slug) ou `space_id`; `title`; `format` (`reel|carrossel|post|short|story`; `post` = 1 imagem no Instagram); `platforms` (`instagram`, `youtube`); `mode` (`feed|trial`); `scheduled_at` (opcional: hora local do espaço `YYYY-MM-DDTHH:mm` ou ISO com fuso; ausente ou `null` = peça **sem horário**, pode mandar depois num novo POST); `caption`; `youtube_title`; `cover_url`; `media` (lista de URLs `https://`/`storage://` ou `{url, type}` com `type` `video|image`, na ordem); `stage`; `notes`; `message` (texto do evento no histórico); `resolve_adjustment` (true = tira da lista de Ajustes); `plano` (objeto, ver **Roteiro** abaixo).

Reenvio após ajuste (atualiza só o que mandar):

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces -d '{"space":"rush","external_id":"2026-12-14-noticia-astra","media":["https://cdn.exemplo.com/noticia-astra-v2.mp4"],"stage":"Aguardando aprovação","resolve_adjustment":true,"message":"v2: gancho mais curto"}'
```

Se a peça já tem post no Zernio, a resposta traz `warning` (mudanças não alteram o post agendado).

**Versões:** todo envio que muda `media`, `caption` ou `cover_url` grava uma versão (`piece_versions`: `n`, mídia, capa, legenda e o `message` do envio) e a resposta traz `"version": N`. A criação com conteúdo é a v1; uma peça de antes do histórico ganha a v1 com o que tinha no primeiro envio que mudar algo. Mesmo conteúdo, ou campo não enviado, não cria versão. Só guarda as referências (`storage://`/`https://`); nada é apagado do Storage. No painel, o card mostra `vN · corrigido: <message>` e o detalhe da peça tem o seletor `v1 · v2 · v3`, que troca o player e a legenda para comparar.

### Roteiro — aprovar o plano antes de renderizar

O Hermes manda a peça em `stage: "Roteiro"` com o campo `plano`. O Erick vê o card **Plano** (Hoje e detalhe da peça) e escolhe **Aprovar roteiro** (peça vai para **Produção**) ou **Mudar** (texto ou ditado; volta como ajuste com `adjustment_source: "roteiro"` e a peça fica em Roteiro). Ele também pode editar gancho e legenda antes de aprovar (fica no histórico, evento `script_edited`). Só renderize o que vier em `status=aprovado`.

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces -d '{
  "space": "rush",
  "external_id": "2026-12-20-agenda-salao",
  "title": "Agenda do salão",
  "format": "reel",
  "stage": "Roteiro",
  "plano": {
    "gancho": "Sábado, 10h: a Dona Célia marcou unha e a Bia esqueceu de confirmar",
    "legenda": "Seu cliente reclama do mesmo atraso toda semana?\n\nComenta AGENDA.",
    "roteiro": "Cena 1 — celular vibrando no balcão.\nNarração: ...",
    "formato": "Reel 3D",
    "duracao": "38s",
    "storyboard": [
      {"n": 1, "texto_na_tela": "SÁBADO, 10H", "imagem": "storage://rush/2026-12-20/cena1.jpg", "observacao": "Balcão do salão, luz da manhã"},
      {"n": 2, "texto_na_tela": "A Bia esqueceu de confirmar", "observacao": "Corte seco para a agenda de papel"}
    ],
    "referencias": ["https://cdn.exemplo.com/ref1.jpg", "storage://rush/2026-12-20/ref2.jpg"],
    "checklist": [
      {"regra": "Gancho com dia e hora nos 2 primeiros segundos", "ok": true},
      {"regra": "Print real no lugar de mockup", "ok": false}
    ]
  }
}'
# 400 se o plano for inválido: não é objeto, sem gancho/roteiro/storyboard, mais de 4 referências,
#     imagem que não é https:// ou storage://, checklist sem "regra" ou com "ok" que não é true/false
```

`plano`: precisa de pelo menos `gancho`, `roteiro` ou `storyboard`; o resto é opcional (`gancho`, `legenda`, `roteiro`, `formato`, `duracao` em texto; `storyboard` = lista de `{n, texto_na_tela, imagem, observacao}`; `referencias` = até 4 imagens; `checklist` = lista de `{regra, ok}`). Imagens `storage://` são assinadas na hora de mostrar. `"plano": null` apaga o plano. Reenviar o `plano` de uma peça com ajuste de roteiro aberto resolve o ajuste sozinho (não precisa de `resolve_adjustment`) e ela volta a esperar o Erick.

```bash
# o que pode renderizar (aprovado, em Produção):
curl -s -H "$H" "$B/api/hermes/roteiros?status=aprovado"
# o que o Erick mandou mudar (refaça o plano e reenvie):
curl -s -H "$H" "$B/api/hermes/roteiros?status=ajuste"
# ainda esperando o Erick: ?status=pendente · sem status: os três · filtro opcional: space=rush
# {"roteiros":[{"id","external_id","codigo","title","stage","format","mode","platforms","scheduled_at","caption",
#   "plano":{...},"status":"aprovado"|"ajuste"|"pendente","adjustment_note","adjustment_requested_at",
#   "roteiro_aprovado_em","updated_at","space":{"slug","name","timezone"}}]}
# 400 status inválido
```

- `aprovado` = peça em **Produção** com `roteiro_aprovado_em` preenchido. Sai da lista quando o Hermes move a peça (Revisão, Aguardando aprovação…). A legenda do plano é copiada para `caption` na aprovação, se a peça ainda não tinha legenda.
- **Exigir aprovação de roteiro** (Espaços, padrão ligado; coluna `spaces.require_script_approval`). Desligado, a peça enviada em Roteiro com plano vai direto para **Produção**, já como aprovada (evento `script_skipped`), e o resto do fluxo é o de sempre. Peça sem `plano` nunca é barrada.
- Os ajustes de roteiro também aparecem em `GET /api/hermes/ajustes` (`adjustment_source: "roteiro"`) e na tela Ajustes.
- Migration `20261216000002_roteiro.sql`: `pieces.plano`, `pieces.roteiro_aprovado_em`, `adjustment_source` aceita `roteiro`, `spaces.require_script_approval`, e a etapa **Roteiro** entra antes de Produção nos espaços que não tinham.

### Aprovar e agendar são passos separados

- Peça **com** `scheduled_at`: **Aprovar** no painel cria o post no Zernio e vai para **Agendado** (como sempre).
- Peça **sem** `scheduled_at` (o painel mostra "Sem horário"): **Aprovar** só muda a etapa para **Aprovado** (entre Aguardando aprovação e Agendado), sem chamar o Zernio. O Erick decide o horário depois: botão **Agendar** (data/hora ou "Postar agora") no card, no detalhe e em Hoje → "Aprovadas sem horário". Só aí o post é criado.
- O Hermes lista as aprovadas com `GET /api/hermes/pieces?stage=Aprovado` e agenda quando o Erick mandar com o endpoint abaixo. Mandar só `scheduled_at` no `POST /api/hermes/pieces` grava o horário, mas **não** cria o post: quem cria é o Agendar.
- Migration `20261215000001_stage_aprovado.sql` (inclui "Aprovado" nas etapas dos espaços; nenhuma coluna nova).

#### Agendar — `POST /api/hermes/pieces/:id/agendar`

Faz o mesmo que o botão Agendar. Só vale para peça em **Aprovado**.

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces/<id>/agendar -d '{"scheduled_at":"2026-12-16T19:30"}'
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces/<id>/agendar -d '{"agora":true}'   # posta já (publishNow no Zernio)
# 200 {"piece":{..., "stage":"Agendado","scheduled_at":"…","zernio_post_ids":{…}},"message":"Agendada no Zernio (instagram + youtube)."}
# corpo vazio = usa o scheduled_at que a peça já tem
# 400 sem horário / horário passado / os dois juntos / payload que o Zernio não aceita (sem mídia, conta faltando…)
# 404 peça não existe · 409 peça não está em Aprovado · 503 sem ZERNIO_API_KEY
# 502 erro do Zernio ou do upload (vem "piece" junto: plataformas que deram certo ficam gravadas; repetir a chamada só tenta as que faltam)
```

`scheduled_at` segue o formato do `POST /api/hermes/pieces`. Com `agora`, o `scheduled_at` da peça vira o instante da chamada.

### Subir arquivo para o Storage — `POST /api/hermes/upload-url`

```bash
R=$(curl -s -H "$H" -H "$J" -X POST $B/api/hermes/upload-url -d '{"filename":"capa.jpg","space":"rush"}')
curl -s -X PUT -H "Content-Type: image/jpeg" --data-binary @capa.jpg "$(echo $R | python3 -c 'import sys,json;print(json.load(sys.stdin)["upload_url"])')"
echo $R | python3 -c 'import sys,json;print(json.load(sys.stdin)["url"])'   # storage://rush/… → use em media/cover_url
```

### Listar peças — `GET /api/hermes/pieces`

```bash
curl -s -H "$H" "$B/api/hermes/pieces?space=rush&from=2026-12-14T00:00:00-03:00&to=2026-12-15T00:00:00-03:00"
# filtros: space, from, to, stage, external_id, codigo (ex.: codigo=RE03)
# aprovadas esperando horário: ?stage=Aprovado (as sem horário vêm por último; from/to só pegam peça com horário)
```

### Ajustes pendentes — `GET /api/hermes/ajustes`

```bash
curl -s -H "$H" $B/api/hermes/ajustes
# {"ajustes":[{"id","external_id","title","stage","adjustment_note","adjustment_requested_at",
#   "adjustment_source":"erick"|"revisor"|"roteiro","review_round":1,"space":{"slug","name","review_max_rounds":3},...}]}

# só os do revisor (o painel não mostra esses em Ajustes):
curl -s -H "$H" $B/api/hermes/ajustes | python3 -c 'import sys,json;[print(a["title"],a["review_round"]) for a in json.load(sys.stdin)["ajustes"] if a["adjustment_source"]=="revisor"]'
```

`adjustment_source`: `erick` = pedido no painel (Pedir ajuste); `revisor` = parecer reprovado; `roteiro` = o Erick pediu mudança no plano (a peça continua em Roteiro). `review_round` = quantas reprovações seguidas a peça já teve. Ajustes de antes desta mudança foram classificados pelo texto (parecer começa com "Revisor (").

### Marcar publicado — `POST /api/hermes/pieces/:id/publicado`

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces/<id>/publicado -d '{"published_at":"2026-12-14T22:30:00Z","urls":{"instagram":"https://www.instagram.com/reel/XXXX/"}}'
```

### Gravar métricas — `POST /api/hermes/pieces/:id/metricas`

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces/<id>/metricas -d '{"platform":"instagram","views":1235,"reach":1061,"comments":4,"saves":12,"likes":43,"shares":0,"avg_watch_seconds":14.2}'
# ou {"metrics":[{...instagram},{...youtube}]}
# segunda leitura, aos 7 dias: acrescente "leitura":"7d" (padrão "48h"; outro valor = 400)
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces/<id>/metricas -d '{"platform":"instagram","leitura":"7d","views":2100,"reach":1680}'
```

Cada peça guarda uma linha por plataforma **e leitura** (`48h`, `7d`), com `lido_em`. Regravar a mesma leitura atualiza a linha; a de 7 dias não apaga a de 48h. Resultados mostra a mais recente, com o selo `48h` ou `7d`.

### Pedidos — `GET /api/hermes/requests`

Pedidos que o Erick faz no painel (Pedidos → + Novo pedido). Urgentes primeiro, depois os mais antigos. Cada um traz `space`, `messages` (conversa em ordem) e `anexos_urls` (signed URLs de 6h dos `anexos` `storage://`, na mesma ordem; `null` se o arquivo sumiu).

```bash
curl -s -H "$H" "$B/api/hermes/requests?status=na_fila"
# filtros: status (um ou vários: na_fila,em_producao), space (slug)
# {"requests":[{"id","workspace_id","tipo","titulo","briefing","links":[],"anexos":[],"anexos_urls":[],"horario_desejado","prioridade","status","piece_ids":[],"space":{"slug","name","timezone"},"messages":[{"autor","texto","created_at"}]}]}
```

`tipo`: `reel_noticia|carrossel|post|3d|react|copy|outro`. `prioridade`: `normal|urgente`. `status`: `na_fila → em_producao → aguardando_erick ⇄ em_producao → concluido` (ou `cancelado`). Quando o Erick responde um pedido em `aguardando_erick`, ele volta sozinho para `em_producao`.

### Mudar status do pedido — `POST /api/hermes/requests/:id/status`

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/requests/<id>/status -d '{"status":"em_producao"}'
# com mensagem junto (vai para a conversa como Hermes):
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/requests/<id>/status -d '{"status":"aguardando_erick","message":"Prefere comparar preço ou benchmark?"}'
# {"request":{...}} · 400 status inválido · 404 pedido não existe
```

### Mensagem no pedido — `POST /api/hermes/requests/:id/messages`

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/requests/<id>/messages -d '{"texto":"Fiz a v1, está na Fila."}'
# 201 {"message":{"id","request_id","autor":"hermes","texto","created_at"}}
```

### Vincular peça gerada — `POST /api/hermes/requests/:id/pieces`

Crie a peça antes (`POST /api/hermes/pieces`) e mande o `id` dela. A peça tem que ser do mesmo espaço do pedido (409 se não for). Repetir o mesmo `piece_id` não duplica.

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/requests/<id>/pieces -d '{"piece_id":"<id da peça>"}'
# {"request":{..., "piece_ids":["<id da peça>"]}}
```

### Revisor — parecer do Hermes antes da aprovação

A revisão roda **fora do app**, no servidor do Hermes. A FORJA só guarda o parecer, mostra e controla as etapas (nenhum provedor de IA no app, nenhuma chave de modelo).

- Peça criada ou atualizada pelo Hermes (`POST /api/hermes/pieces`, contrato igual) com `stage: "Revisão"` fica em **Revisão** esperando o parecer.
- Espaço com revisor desligado (Espaços → "Revisor ligado") → a peça pula direto para **Aguardando aprovação** (evento `review_skipped`).
- Parecer com nota ≥ mínimo do espaço → **Aguardando aprovação**. Mínimo padrão: 8 para espaços novos (os que já existiam mantêm o valor deles; Espaços → "Nota mínima").
- Abaixo do mínimo → **Produção**, como ajuste do revisor (`adjustment_source: "revisor"`, aparece em `GET /api/hermes/ajustes`) e `review_round` +1. Corrija e mande de novo com `stage: "Revisão"` e `resolve_adjustment: true`. No painel, esse ajuste **não** vai para a aba Ajustes nem conta na faixa "ajustes pendentes": a peça mostra "Hermes corrigindo (rodada N de 3)".
- Na última rodada (`review_max_rounds` do espaço, padrão 3; Espaços → "Rodadas do revisor") reprovada, a peça vai para **Aguardando aprovação** mesmo assim, com selo vermelho "Revisor não aprovou: <resumo>" e evento `review_exhausted` no histórico. Não volta para Produção.
- **Pedir ajuste** no painel grava `adjustment_source: "erick"` e zera `review_round`.
- **Revisar de novo** no painel devolve a peça para Revisão.
- Card da Fila e detalhe: selo "Nota X" (verde se aprovou; vermelho se está com o Erick sem ter passado no revisor; neutro enquanto o Hermes corrige). O detalhe tem a aba **Revisões** com todos os pareceres (nota, resumo, problemas com o segundo clicável que leva o player até o ponto, sugestões e medidas).

Peças esperando revisão (mídias com signed URL de 6h, legenda, critérios e nota mínima do espaço; `versao` = `updated_at` da peça):

```bash
curl -s -H "$H" "$B/api/hermes/revisoes/pendentes"
# filtro opcional: space=rush
# {"pieces":[{"id","title","format","mode","platforms","caption","youtube_title","scheduled_at","versao","media":[{"ref","type","url"}],"cover":{"ref","url"},"space":{"slug","name","timezone"},"criterios","nota_minima"}]}
```

Gravar o parecer e aplicar o fluxo:

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/pieces/<id>/review -d '{
  "versao": "<versao de /pendentes>",
  "nota": 6.5,
  "resumo": "Gancho fraco.",
  "problemas": [{"tipo": "gancho", "segundo": 0, "descricao": "Abre com o logo parado."}, {"tipo": "cta", "descricao": "Termina com link da bio."}],
  "sugestoes": ["Começar pelo número na tela."],
  "medidas": {"lufs": -14.2, "duracao": 42, "cortes_por_seg": 0.6, "quadros_vazios": 0, "silencio_max": 1.8, "palavras_proibidas": ["série"]},
  "revisor": "hermes-revisor"
}'
# 201 {"review":{...},"stage":"Produção","round":1}   (round = review_round depois do parecer)
# 400 payload inválido (nota fora de 0–10, problema sem descricao, segundo não numérico, medida não numérica…)
# 404 peça não existe · 409 a peça mudou depois de /pendentes (versao diferente)
```

`aprovado` é opcional (padrão: nota ≥ mínimo); `medidas.nota_copy` e `medidas.nota_execucao` (0–10, opcionais) aparecem na tela Hoje; a etapa segue a nota. `versao` é opcional, mas evita aplicar parecer de uma versão antiga. Peça já agendada no Zernio só registra o parecer, sem mudar de etapa.

### Alertas de saúde — `GET /api/cron/saude` e `/api/hermes/alertas`

`/api/cron/saude` (mesmo `CRON_SECRET` das métricas) consulta o Zernio e abre alertas por espaço:

- `conta_desconectada`: conta do Instagram/YouTube do espaço com `needsReconnect`, `canPost: false`, `status: "error"` ou que sumiu, em `GET /v1/accounts/health` (https://docs.zernio.com/accounts/get-all-accounts-health).
- `post_falhou`: `GET /v1/posts?status=failed&updatedSince=<24h atrás>` (https://docs.zernio.com/posts/list-posts).
- `post_atrasado`: `GET /v1/posts?status=scheduled&toDate=<agora>`, com horário passado há mais de 15 min e ainda não publicado.
- `integracao_erro`: a chave do Zernio do espaço falhou (cron de saúde, métricas ou importar). Um por espaço e provedor; resolve sozinho quando a chave volta a responder. Cada chave é consultada separadamente: o erro de um cliente não apaga nem abre alertas dos outros.
- `revisao_atrasada` (só banco, roda mesmo sem `ZERNIO_API_KEY`): peça em **Revisão**, ou em **Produção** com ajuste do revisor, a menos de 60 min do `scheduled_at` (ou com o horário passado há menos de 24h) e não publicada. `referencia` = `<piece_id>@<scheduled_at>`: um alerta por peça e horário, que não reabre depois de resolvido; se o horário mudar, vale um novo. Resolve sozinho quando a peça sai dessas etapas. Sem a chave do Zernio a resposta continua 503, mas esse alerta já foi aberto/resolvido (os números vêm junto: `{"error","opened","resolved","open","errors"}`).

Não abre dois alertas iguais (índice único por espaço + tipo + referência enquanto aberto) e marca `resolvido_em` sozinho quando a condição some. Se uma consulta ao Zernio falhar, os alertas daquele tipo ficam como estão. Os alertas abertos aparecem numa faixa vermelha no topo de todas as telas; o histórico fica em **Alertas** no menu.

**Agenda:** na Vercel Hobby o cron é diário, então o `vercel.json` chama `/api/cron/saude` 1x/dia (11:00 UTC) como garantia. Quem chama **de hora em hora é o Hermes**:

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" $B/api/cron/saude
# {"opened":1,"resolved":0,"open":1,"errors":[]}
```

Para o Hermes avisar no Telegram (token normal do Hermes):

```bash
curl -s -H "$H" "$B/api/hermes/alertas?notificado=false"
# {"alertas":[{"id","workspace_id","tipo","mensagem","referencia","piece_id","criado_em","resolvido_em","notificado":false,"space":{"slug","name"},"piece":{"title"}}]}
# filtro opcional: aberto=true|false

curl -s -H "$H" -X POST $B/api/hermes/alertas/<id>/notificado
# {"alerta":{..., "notificado":true}}
```

### Chat — `GET/POST /api/hermes/chat` e `POST /api/hermes/chat/lidas`

Conversa livre do Erick com o Hermes (tela **Hermes**), opcionalmente sobre uma peça ou um pedido. Sem tempo real: o Hermes consulta as não lidas (ex.: a cada 1 min), marca como lidas e responde. Enquanto a última mensagem do Erick não for lida, o painel mostra "Hermes vai responder em ~1–3 min". Tabela `chat_messages` (migration `20261213000005_chat.sql`).

```bash
# mensagens do Erick ainda não lidas, com o contexto (peça: título, etapa, legenda, mídias assinadas por 6h; pedido: título, status, briefing, links)
curl -s -H "$H" "$B/api/hermes/chat?nao_lidas=true"
# {"messages":[{"id","workspace_id","autor":"erick","texto","piece_id","request_id","anexos","anexos_urls","lida_pelo_hermes":false,"created_at",
#   "space":{"slug","name"},"piece":{"id","title","stage","format","caption","scheduled_at","media":[{"ref","type","url"}]}|null,"request":{"id","titulo","tipo","status","briefing","links"}|null}]}
# sem nao_lidas: as últimas 200 mensagens (as duas pontas). Filtro opcional: space=rush

curl -s -H "$H" -H "$J" -X POST $B/api/hermes/chat/lidas -d '{"ids":["<id>","<id>"]}'
# {"lidas":["<id>","<id>"]} · 400 ids vazios ou inválidos

curl -s -H "$H" -H "$J" -X POST $B/api/hermes/chat -d '{"texto":"Troquei o gancho, a v2 está na Fila.","piece_id":"<id da peça>"}'
# campos: texto (obrigatório), piece_id?, request_id?, workspace? (slug), anexos? (["storage://..."])
# espaço: workspace → o da peça/pedido → o primeiro espaço
# 201 {"message":{...,"autor":"hermes"}} · 400 texto vazio / id inválido · 404 peça, pedido ou espaço não existe
```

### Radar — `POST /api/hermes/radar` e `GET /api/hermes/radar/ideias`

Relatório do Hermes sobre o próprio perfil ou os concorrentes, com destaques e ideias (tela **Radar**; no celular fica em **Mais**). O Erick lê o resumo, e cada ideia vira pedido (abre o + Novo pedido preenchido: tipo pelo formato, briefing com título + cena + falta definir + origem) ou é descartada com um motivo curto. O menu mostra quantas ideias ainda estão `nova`. Tabelas `radar_reports` e `radar_ideas` (migration `20261214000001_radar.sql`).

```bash
curl -s -H "$H" -H "$J" -X POST $B/api/hermes/radar -d '{
  "workspace": "rush",
  "tipo": "concorrentes",
  "periodo_inicio": "2026-12-07",
  "periodo_fim": "2026-12-13",
  "titulo": "Concorrentes: semana 50",
  "resumo_md": "## O que funcionou\n- Reels com **número na tela** no primeiro segundo\n- Carrossel comparando ferramentas",
  "destaques": [{"perfil": "@concorrente", "formato": "reel", "tema": "Agente que responde DM", "curtidas": 1840, "comentarios": 96, "views": 52000, "url": "https://www.instagram.com/reel/XXXX/"}],
  "ideias": [
    {"titulo": "3 agentes que trabalham enquanto você dorme", "formato": "carrossel", "origem_url": "https://www.instagram.com/reel/XXXX/", "cena": "Slide 1 com o print do agente rodando às 3h", "falta_definir": "Quais 3 ferramentas", "ponto_fraco": "Tema já batido", "recomendada": true},
    {"titulo": "Reagindo ao agente de DM", "formato": "react"}
  ]
}'
# 201 {"id":"<relatório>","ideias":["<id>","<id>"],"url":"http://localhost:3000/radar/<relatório>"}
# tipo: perfil|concorrentes · datas AAAA-MM-DD (fim ≥ início) · titulo obrigatório (relatório e cada ideia)
# destaques/ideias opcionais (até 100/50); url/origem_url só http(s); números ausentes viram null
# espaço: workspace (slug) → o primeiro espaço · 400 payload inválido · 404 espaço não existe
```

Ideias já tratadas, para não repetir (mais recentes primeiro, pela data da ideia):

```bash
curl -s -H "$H" "$B/api/hermes/radar/ideias?status=descartada&dias=30"
curl -s -H "$H" "$B/api/hermes/radar/ideias?status=virou_pedido&dias=30"
# {"ideias":[{"id","report_id","workspace_id","titulo","formato","origem_url","cena","falta_definir","ponto_fraco","recomendada",
#   "status","motivo_descarte","request_id","created_at","report":{"id","tipo","titulo","periodo_inicio","periodo_fim"},"request":{"id","titulo","status"}|null}]}
# status: nova|virou_pedido|descartada (um ou vários, separados por vírgula; vazio = todos) · dias: 1–365, padrão 30
```

### Atualização e notificações do painel

O painel consulta `GET /api/painel/novidades` (sessão do Erick, não é do Hermes) a cada 10 s com a aba visível e a cada 30 s em segundo plano. Se algo mudou (etapa de peça, pedido, alerta, chat), a tela se atualiza sozinha. Com a aba em segundo plano, o aparelho mostra notificação de: roteiro para aprovar, peça em Aguardando aprovação, pedido em `aguardando_erick`, alerta novo e resposta do Hermes. Ativar em **Mais** (celular) ou no rodapé da barra lateral. No iPhone só funciona com a FORJA adicionada à Tela de Início. Com o app fechado não chega nada: isso precisaria de Web Push (chaves VAPID), que ainda não existe.

### Cron de métricas — `GET /api/cron/metricas`

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" $B/api/cron/metricas
# {"checked":N,"saved":M,"leituras":{"48h":X,"7d":Y},"capas":C}
```

Pega peças com post no Zernio previstas há 48h–30 dias; busca `GET /analytics?platform=…&fromDate&toDate` (paginado) e casa pelo id do post (`latePostId`). Grava a leitura **48h** quando a peça passa de 48h e a leitura **7d** quando passa de 7 dias (cada uma uma vez por plataforma; peça que já passou de 7 dias sem nenhuma leitura ganha só a de 7d). Na primeira leitura marca **Publicado** e salva o link. Sem `CRON_SECRET` certo → 401; sem `ZERNIO_API_KEY` → 503. `vercel.json` agenda 1x por dia às 12:00 UTC (09h em São Paulo).

Na mesma rodada copia a **capa do post como está na rede** (`thumbnailUrl` do analytics; Instagram primeiro, senão YouTube) para o bucket `midias` em `<espaço>/rede/<peça>-<plataforma>.jpg` e grava em `pieces.capa_rede` (até 40 peças sem capa por rodada, as mais novas primeiro). A capa do CDN do Instagram expira, por isso a cópia. Resultados mostra essa capa (senão a capa da peça ou a primeira mídia) no ranking e na grade **Como está no perfil**.

### Importar posts do Zernio — `GET /api/cron/importar-zernio`

Traz para a FORJA o que foi publicado direto pelo Zernio, para Resultados medir tudo. Protegida pelo `CRON_SECRET` (o Hermes chama; não está no `vercel.json`).

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" $B/api/cron/importar-zernio
# {"checked":42,"created":37,"skipped":5,"errors":[],"spaces":[{"slug":"rush","checked":42,"created":37,"skipped":5}]}
# 401 sem o segredo · 503 nenhum espaço com Zernio conectado (nem ZERNIO_API_KEY)
```

- Cada espaço usa a própria chave do Zernio (ver **Vários clientes**); erro de um espaço vira alerta `integracao_erro` dele e os outros seguem.
- Para cada espaço, busca `GET /posts?status=published&accountId=<conta do espaço>&fromDate&toDate` (100 por página, até 20 páginas) dos últimos 30 dias, nas contas de Instagram e YouTube do espaço.
- Post cujo id já está em `zernio_post_ids` de alguma peça é pulado. Os demais viram peça em **Publicado** com `origem = 'zernio'` e `external_id = zernio:<id do post>` (por isso rodar de novo não duplica).
- Campos: `title` = 1ª linha da legenda (até 60 caracteres); `caption`; `format` = `reel` se vídeo (`short` se o post é só do YouTube), `carrossel` se várias imagens, `post` se 1 imagem, `story` se `contentType: "story"`; `mode` = `trial` se o reel tem `platformSpecificData.trialParams`; `platforms`, `published_at` (= `scheduled_at`), `platform_urls`, `zernio_post_ids`, `media` e `cover_url` (thumbnail do Zernio; sem ela, a 1ª imagem).
- As métricas dessas peças chegam pelo cron de métricas, como as outras. Em Resultados, o filtro **origem** separa FORJA e Zernio.
- Migration `20261216000001_resultados_zernio.sql`: `pieces.origem` (`forja` padrão, `zernio`), formato `post` (código `PO01`), `piece_metrics.leitura` e `lido_em`, chave `(piece_id, platform, leitura)`. **Aplicar antes de subir o código**: o código novo lê essas colunas, e o antigo para de gravar métricas quando a chave muda.

## 4b. Vários clientes: um espaço por cliente

Cada cliente é um **espaço** com a própria marca e as próprias chaves. A IA continua sendo o Hermes (externo, `/api/hermes/*`): **não existe campo de chave de IA**.

### Onboarding de um espaço novo

1. **Espaços → + Novo espaço (cliente)**: nome, fuso, etapas, revisor → **Criar espaço**. Abre o espaço na aba **Marca**.
2. **Marca**: tom de voz, público, cores (hex), fontes, palavras proibidas, temas vetados, CTA padrão, cases permitidos (`texto | link`, um por linha), @ do perfil, voz/estilo de narração e regras livres → **Salvar marca**.
3. **Integrações**: para cada provedor, cole a chave → **Salvar e testar**.
   - **Zernio** (obrigatório): chave + **Buscar contas** (lista as contas que a chave enxerga) e escolha o Instagram e o YouTube.
   - **ElevenLabs**: chave + `voice_id`. **HeyGen** e **Higgsfield**: opcionais (Higgsfield não tem teste automático).
   - Cada card mostra só `•••• últimos 4`, o status (**Conectado**, **Erro**, **Não testado**) e a hora do último teste, com **Testar conexão**, **Trocar** (pede confirmação) e **Remover** (pede confirmação; apaga a chave do Vault).
4. **Pronto**: checklist do que falta (marca, Zernio conectado, conta escolhida, voz). Na lista de Espaços cada um aparece como **Pronto** ou **Configurar** (o link já abre a aba que falta).

Sem Zernio conectado (sem chave, chave com erro no teste ou sem conta escolhida), **Aprovar** de peça com horário e **Agendar** ficam desabilitados nos cards (Hoje, Fila, Peça) com o aviso "<espaço> não tem o Zernio conectado" e o link para Espaços. Aprovar peça sem horário continua liberado (só muda a etapa, não publica).

### Onde a chave fica e quem lê

- Valor no **Supabase Vault** (`vault.create_secret`/`update_secret`); a tabela `space_integrations` guarda só `secret_id`, `meta` sem segredo (`final` = últimos 4, `voice_id`), `status`, `last_tested_at`, `last_error`. Uma por espaço e provedor.
- Cadastrar, trocar e remover passam pelas funções `integracao_salvar` e `integracao_remover` (conferem `is_owner()`). O painel não consegue inserir/apagar direto nem ler o valor.
- Ler o valor: função `integracao_segredo`, só `service_role`. No app, só `src/lib/integracoes-server.ts` (Aprovar/Agendar, editar agendada, cancelar, excluir, crons, Testar conexão, Buscar contas) e a rota do Hermes abaixo.
- Auditoria em `integration_events`: `cadastro`, `troca`, `remocao`, `meta`, `teste` (com ok/erro) e `leitura` (Hermes), com quem (`ator` = e-mail do painel ou `api:<token>`) e quando. Nunca o valor.

### Chave do Zernio por espaço

Tudo que usava `ZERNIO_API_KEY` agora usa a chave do espaço da peça: Aprovar/Agendar (painel e `POST /api/hermes/pieces/:id/agendar`), Pedir ajuste (cancelar), editar peça agendada, Excluir peça/pedido, métricas, importar-zernio e saúde.

- Ordem: integração `zernio` do espaço → se não houver e o espaço for antigo (`spaces.usa_chave_env = true`, todos os que existiam antes da migration), `ZERNIO_API_KEY`. Espaço novo nasce com `usa_chave_env = false`: sem chave própria, não publica (nunca usa a conta do Erick por engano).
- Crons: percorrem todos os espaços, uma consulta por chave (espaços na mesma chave consultam uma vez). Erro de uma chave abre o alerta **`integracao_erro`** (referência = provedor) só nos espaços dela, marca a integração como **Erro** e os outros espaços seguem. Quando a chave volta a funcionar (cron ou Testar conexão), o alerta resolve sozinho.
- Resposta 503 dos crons agora = nenhum espaço com Zernio (nem `ZERNIO_API_KEY`). `metricas` devolve `errors` por espaço e `semChave` (peças de espaço sem Zernio).

### API do Hermes

```bash
# espaço completo: marca, revisor, contas, etapas e resumo das integrações (sem segredo)
curl -s -H "Authorization: Bearer $FORJA_HERMES_TOKEN" $B/api/hermes/spaces/rush
# {"space":{"id","slug","name","timezone","stages","zernio":{"instagram_account_id","youtube_account_id"},
#   "revisor":{"ligado","criterios","nota_minima","rodadas"},"exige_aprovacao_roteiro",
#   "marca":{"tom_de_voz","publico","cores":["#…"],"fontes","palavras_proibidas":[],"temas_vetados":[],"cta_padrao",
#            "cases":[{"texto","link"}],"perfil":"@…","narracao","notas"},
#   "integracoes":[{"provider","status","meta","last_tested_at","last_error"}]}}
# 404 espaço não existe

# integrações do espaço: status e meta, nunca o valor
curl -s -H "Authorization: Bearer $FORJA_HERMES_TOKEN" $B/api/hermes/spaces/rush/integracoes
# {"integracoes":[{"provider":"zernio","conectado":true,"status":"chave_do_servidor"|"conectado"|"pendente"|"erro"|"ausente",
#   "meta":{"final":"a1b2","instagram_account_id","youtube_account_id"},"last_tested_at","last_error"}, …elevenlabs, heygen, higgsfield]}

# a chave do cliente, para gerar voz/vídeo na conta dele (cada leitura é auditada)
curl -s -H "Authorization: Bearer $FORJA_HERMES_TOKEN" $B/api/hermes/spaces/cliente-x/integracoes/elevenlabs/segredo
# {"provider":"elevenlabs","segredo":"sk_…","meta":{"final":"…","voice_id":"…"}}   (Cache-Control: no-store)
# 400 provedor inválido · 404 espaço não existe ou sem a integração · 429 mais de 30 leituras/min por espaço e provedor (Retry-After: 60)
```

O Hermes deve ler a chave uma vez por trabalho e guardar em memória (não em disco nem em log). A `ZERNIO_API_KEY` do servidor não sai por essa rota: para o Zernio do Rush o Hermes segue com a chave dele.

### Migration `20261218000001_integracoes_marca.sql`

Só adiciona: `spaces.marca` (jsonb; o Rush vem com as regras que já estavam nos critérios do revisor), `spaces.usa_chave_env` (true para os espaços que já existem), tabelas `space_integrations` e `integration_events` (RLS + `GRANT`), funções `integracao_salvar`, `integracao_remover`, `integracao_segredo` e o tipo de alerta `integracao_erro`. **Aplicar antes de subir o código.** Se o código subir antes, as telas funcionam como hoje (espaço sem a coluna conta como antigo), mas cadastrar chave e as rotas novas do Hermes falham até aplicar.

## 5. Verificado nesta entrega

- `npm run lint` limpo, `npm test` (vitest) verde, `npm run build` ok.
- API testada contra o banco real: 401 sem token/token errado, criar, upsert por `external_id`, validação (400), listar, upload assinado + PUT (200), publicado, métricas, ajustes; cron 401 sem segredo e 503 sem chave do Zernio. Dados de teste apagados depois.
- UI logada validada com preview temporária (Chrome headless, iframe 390px): Fila (Hoje/Semana), Ajustes, Peças, Peça, Nova peça, Resultados, Espaços e Login com `scrollWidth = 390` (sem scroll horizontal). Por CDP a 390×844: swipe do carrossel (1/3 → 2/3), Aprovar sem chave (erro claro), Pedir ajuste (peça foi para Produção, evento gravado). Preview removida antes do commit.

## 6. O que falta / decisões

- **Vercel**: qual time/escopo, nome do projeto e domínio (ex.: `forja.4-aii.com`). Depois: env vars da tabela acima, e no Supabase Auth trocar Site URL e incluir `https://<domínio>/**` nos redirects.
- **Cron**: no plano Hobby só roda 1x/dia (métricas chegam entre 48h e 72h). Para "exatamente 48h" precisa de cron por hora (Pro) ou o Hermes chamar `/api/cron/metricas` de hora em hora.
- Editar no painel uma peça já agendada (legenda, horário, capa, mídia, título, formato, feed/teste) atualiza cada post no Zernio com `PUT /posts/{id}` e o corpo completo (`platforms[]` com `accountId` e `platformSpecificData`). Mídia nova sobe pelo mesmo fluxo do Aprovar; a que já foi enviada é reaproveitada (evento `zernio_media`). Se o payload for inválido ou o upload falhar, nada é salvo. Trocar espaço ou plataformas continua exigindo Pedir ajuste e aprovar de novo. A API do Hermes (`POST /api/hermes/pieces`) não mudou: segue só avisando (`warning`).
- Retenção do YouTube (`averageViewDuration`) não vem no `/analytics` de lista; hoje fica "—". Instagram usa `igReelsAvgWatchTime`.
- Conferir no Zernio se as contas seedadas do Rush são as certas.
- E-mail do link mágico com SMTP padrão do Supabase (limite baixo). SMTP próprio se precisar.

## Mídia no Zernio (Aprovar)

Ao aprovar, cada mídia `storage://` (vídeo, imagens do carrossel e capa) é copiada para o Zernio pelo upload presignado (`POST /media/presign` + `PUT`) e o post usa a `publicUrl` dele (`media.zernio.com`, não expira). URLs `https://` externas vão como estão — se o Hermes já subiu a mídia no Zernio, mande a `publicUrl` direto em `media`/`cover_url` e o Aprovar não copia nada.

- A cópia é no servidor, por streaming (signed URL de 15 min do Storage → `PUT` com `Content-Length`), sem passar pelo navegador nem carregar o vídeo inteiro na memória; se o destino recusar o streaming, tenta de novo com o arquivo inteiro. Arquivos da peça sobem em paralelo.
- As páginas com o botão Aprovar (`/` e `/pecas/[id]`) têm `maxDuration = 60` (máximo do Hobby). Testado: 40–70 KB em ~3–4 s do Mac; um vídeo de 60 MB entre Supabase e Zernio deve caber, mas se der timeout, suba a mídia para o Zernio no Hermes e mande a URL pronta.
- O payload é validado antes do upload (horário passado, conta faltando etc. não gastam upload). As URLs geradas ficam no histórico (evento `zernio_media`).
- Código: `src/lib/zernio-media.ts` (+ `zernio-media.test.ts`), usado em `src/lib/approve.ts`.
