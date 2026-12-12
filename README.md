# FORJA

Painel da máquina de conteúdo do Erick: fila do dia com preview, Aprovar (agenda no Zernio), Pedir ajuste, resultados 48h e API de ingestão para o Hermes.

- Produto: [docs/produto.md](docs/produto.md)
- Como testar, env vars e API: [docs/mvp.md](docs/mvp.md)
- Regras para agentes: [AGENTS.md](AGENTS.md)

```bash
npm install
cp .env.example .env.local   # preencha
npm run dev
npm run lint && npm test && npm run build
```
