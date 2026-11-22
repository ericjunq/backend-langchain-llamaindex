## Estrutura (monorepo)

- `backend/`: API FastAPI (`/api/v1`). Regras de banco e de API abaixo.
- `frontend/`: Angular 22 + Tailwind. Regras específicas em `frontend/CLAUDE.md` (e boas práticas de Angular em `frontend/.claude/CLAUDE.md`).
- `CHECKLIST.md` (raiz): onde paramos, decisões e a **trilha de ideias do projeto inteiro**.

Uma mudança que atravessa API e tela vai num **commit só** (é o motivo de ser um repositório único).

**Comandos:**
- Backend (em `backend/`): testes `python -m pytest`; subir `uvicorn main:app --reload` (porta 8000, aplica as migrações).
- Frontend (em `frontend/`): testes `npx ng test --watch=false`; subir `npm start` (porta 4200, proxy `/api` → 8000).

## Stack (backend)

Python + FastAPI + SQLAlchemy 2 + Pydantic v2 + PostgreSQL. Relatórios com pandas; IA local com Ollama + langchain-core/langchain-ollama.

**Banco: migrações versionadas em SQL puro** (pasta `backend/migracoes/`, arquivos `VNNN__descricao.sql`, controle na tabela `schema_versao`, aplicadas ao subir a API ou com `python -m migracoes`). O ORM do SQLAlchemy é usado só para as consultas.
- Toda mudança de estrutura ou de dados = **novo arquivo** `VNNN`. **Nunca editar uma migração já aplicada** (o checksum recusa).
- Mudou um model → criar a migração correspondente. O teste `test_migracoes_produzem_exatamente_os_models` falha se os dois divergirem.
- Mudança incompatível com a API em uso → **expandir e contrair**: a migração adiciona o novo sem remover o velho; outra remove depois que a versão antiga da API sair.
- Apagar ou recriar banco, ou migração que remove dados, continua exigindo confirmação explícita do usuário.

**API versionada:** tudo sob `/api/v1`. Mudança incompatível → `/api/v2` só para as rotas afetadas; a v1 continua no ar com os cabeçalhos `Deprecation`/`Sunset` até a data de desligamento.

## Prioridades permanentes (valem para toda decisão, em qualquer parte do sistema)

1. **Desempenho sempre priorizado.** Toda proposta, consulta, endpoint, comando ou mudança de modelo é pensada primeiro pelo custo: quantas consultas ao banco, se usa índice, quanto cresce com o volume, quanto pesa a resposta. Quando houver troca entre simplicidade e desempenho, explicar a troca e recomendar.
2. **LGPD em tudo, não só em pontos específicos.** Todo dado pessoal (de usuário/funcionário, dono de empresa ou cliente final) segue os princípios da lei:
   - **finalidade e necessidade:** coletar e guardar só o que tem uso claro;
   - **mínima exposição:** cada rota mostra só o necessário para quem a chama;
   - **segurança:** hash, tokens com validade, HTTPS, nada pessoal em URL ou log;
   - **retenção:** apagar ou anonimizar o que perdeu a finalidade;
   - **direitos do titular:** acesso, correção e anonimização;
   - **transparência:** avisos por email quando algo muda.

   Em toda proposta, dizer como a LGPD foi considerada, mesmo quando o assunto não parece envolver dados pessoais.

3. **Trilha de ideias para outro chat.** A cada nova ideia, implementação, alteração ou decisão, registrar no `CHECKLIST.md` (raiz): na seção "📍 Onde paramos" e na **"🧵 Trilha de ideias"**, que guarda o histórico curto do raciocínio (o que foi pensado, decidido e por quê). Uma conversa nova precisa conseguir seguir a mesma linha de ideias só lendo os guias.

## Regras de desenvolvimento combinadas com o usuário

### Comunicação

- **Respostas curtas e diretas** por padrão.
- **Explicar mais** quando o usuário pedir detalhes, quando perceber que ele não entendeu, em debates de ideias (planejamento, arquitetura, brainstorming) e quando houver **risco**: dados importantes (recriar o banco, migrações que apagam dados, exclusões), decisões importantes de arquitetura ou API, ações difíceis de reverter. Nesses casos, explicar o porquê, as consequências e as alternativas.
- Escrever em português.

### Fluxo de trabalho

- **Plano antes de cada alteração:** antes de mexer em código, banco ou configuração, apresentar o plano de implementação (o que vai mudar, em quais arquivos, impacto em desempenho e LGPD) e só então executar.
- Ambiente local: PostgreSQL 18 em `localhost:5432`, banco `gestao` (credenciais no `.env`, fora do git). Testes usam um banco temporário separado (`gestao_teste`), apagado ao final.
- **Commits:** um commit a cada alteração concluída (com os testes passando), no formato `tipo: descrição` em português. Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. O CHECKLIST.md atualizado entra no mesmo commit da alteração. **Sem** a linha `Co-Authored-By` do Claude (nem outra atribuição ao Claude) em commits e PRs.
- **Rotas:** padrão REST (recursos no plural, verbo HTTP = ação). Dado pessoal nunca vai na URL: buscas por nome/email/CPF/telefone usam `POST …/busca`, com os filtros no corpo.
- **Testes:** backend `python -m pytest` (em `backend/tests/`); frontend `npx ng test --watch=false`. Toda alteração de comportamento vem com teste novo ou ajustado, e a suíte precisa passar antes de dar a tarefa por concluída.
