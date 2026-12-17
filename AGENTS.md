<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# FORJA — regras do repo

- Produto e fluxo: `docs/produto.md`. Como testar, env vars e API do Hermes: `docs/mvp.md`.
- Stack: Next 16 (App Router, `cacheComponents`), `@supabase/ssr`, `src/proxy.ts`, Tailwind 4, vitest. UI e textos em português.
- Toda página lê sessão/dados dentro de `<Suspense>`; `createClient()` (server) chama `connection()` antes. `new Date()` só depois disso.
- Acesso: só a allowlist (`src/lib/allowlist.ts` + tabela `allowed_emails`, usada pela RLS). Mude os dois juntos.
- Schema: um arquivo por mudança em `supabase/migrations/`. Tabelas novas precisam de `GRANT` explícito para `authenticated`/`service_role` (o projeto não dá grant automático).
- Chave secreta (`SUPABASE_SECRET_KEY`) só em `/api/hermes/*`, `/api/cron/*`, signed URLs e `src/lib/integracoes-server.ts` (único lugar que lê segredo do Vault, via `integracao_segredo`). O painel usa a sessão (RLS).
- Chaves de clientes (Zernio, ElevenLabs, HeyGen, Higgsfield): só no Supabase Vault, por espaço (`space_integrations`). Nunca devolver o valor ao navegador nem gravar em log ou evento. Chave do Zernio: `zernioKeyFor`/`zernioKeys`, nunca `process.env.ZERNIO_API_KEY` direto. Não existe chave de IA: a IA é o Hermes.
- Payload do Zernio: só em `src/lib/zernio.ts`, coberto por `zernio.test.ts`. Mudou o formato, mude o teste.
- Antes de commitar: `npm run lint && npm test && npm run build`. Mobile-first: validar em 390px sem scroll horizontal.
- Nunca imprimir nem commitar valores do `.env.local`.
