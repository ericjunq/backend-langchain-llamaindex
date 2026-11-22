# Frontend Angular — Gestão Comercial

Frontend do sistema de gestão (empresas, estoque, vendas, relatórios, previsões e assistente com IA).
A API fica em `../backend-langchain-llamaindex` (FastAPI, `/api/v1`).

**Contexto, decisões e a trilha de ideias do projeto inteiro ficam no backend:**
`../backend-langchain-llamaindex/CHECKLIST.md` e `../backend-langchain-llamaindex/CLAUDE.md`.
Leia os dois antes de começar. As regras abaixo complementam as de lá; as boas práticas de Angular
estão em `.claude/CLAUDE.md`.

## Stack

Angular 21 (standalone, signals, zoneless, OnPush), Tailwind CSS 4 (design próprio, tokens em
`src/styles.css`), Vitest. Em desenvolvimento, `npm start` usa `proxy.conf.json`
(`/api` → `http://localhost:8000`): o navegador vê frontend e API na mesma origem (sem CORS).

## Prioridades (as mesmas do backend)

1. **Desempenho:** rotas com lazy loading; paginação no servidor (`limite`/`offset`); buscas com
   debounce; nada de bibliotecas pesadas sem necessidade; respeitar os budgets do `angular.json`.
2. **LGPD em tudo:**
   - access token **só em memória**; o refresh token é um cookie httpOnly que o JS não lê;
   - nada pessoal em URL (buscas por nome/CPF/email/telefone usam `POST …/busca`), em `localStorage` ou em log;
   - histórico do chat só em memória, apagado no logout;
   - fontes e assets locais (nada de Google Fonts/CDNs que recebam o IP do usuário);
   - mostrar só o necessário (ex.: CPF mascarado).
3. **Trilha de ideias:** registrar ideias, decisões e o "onde paramos" no CHECKLIST do backend.

## Regras de trabalho

- Escrever em português (código de domínio, textos da interface e commits).
- **Plano antes de cada alteração**; **um commit por alteração** (`tipo: descrição`), com testes passando (`npm test`). **Sem** a linha `Co-Authored-By` do Claude (nem outra atribuição ao Claude) em commits e PRs.
- Valores projetados em dinheiro aparecem como **estimativa** ("gasto estimado").
- Acessibilidade: WCAG AA (contraste, foco visível, rótulos, navegação por teclado).
