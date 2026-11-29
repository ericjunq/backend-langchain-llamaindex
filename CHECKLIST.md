# CHECKLIST — backend + frontend (monorepo)

## 🎯 Visão do produto (definida pelo usuário em 2026-11-17)

Sistema para empresas: um usuário **cria uma empresa** (vira dono) ou **entra numa empresa** como funcionário, por convite. A partir daí:

1. **Gestão**: estoque, produtos, clientes, vendas e funcionários (cargos `dono`, `admin` e `funcionario`).
2. **Relatórios** de vendas e produtos, com exportação (Excel).
3. **IA de previsão**: projeções de vendas e produtos (quantidades, preços, demanda, reposição de estoque).
4. **Agentes via chatbot**: o usuário escreve em linguagem natural e o agente executa ações no sistema (LangChain/LlamaIndex).
5. **Frontend em Angular**, bem acabado (consome esta API; o CORS já está liberado para `localhost:4200`).

Stack: FastAPI, SQLAlchemy 2 (só consultas), **migrações SQL versionadas** (`migracoes/`), Pydantic v2, PostgreSQL (psycopg 3), pandas, Ollama.

## 📍 Onde paramos

- **2026-11-17**: todas as correções da avaliação aplicadas (bloqueantes, segurança, desempenho e LGPD). Teste de fumaça ponta a ponta com 37 cenários passando (SQLite em memória, fora do repositório).
- **2026-11-18**: ambiente configurado. `.env` criado (Postgres local, `SECRET_KEY` aleatória). Banco `gestao` criado do zero (não existia; nenhum dado apagado), com as 8 tabelas e os índices. Teste de fumaça com 37 cenários passando **no Postgres** (banco temporário `gestao_teste`, apagado depois). API sobe sem erros (34 rotas). Subir com: `uvicorn main:app --reload` e abrir a documentação em `/docs`.
- **2026-11-18**: **testes automatizados** em `tests/` (pytest): 60 testes, ~22 s, todos passando. Rodar com `python -m pytest`. O banco `gestao_teste` é criado e apagado sozinho; o `gestao` nunca é tocado. Os testes pegam regressões: reintroduzir o bug do "convite sem cargo" derruba 5 deles.
- **2026-11-18**: rotas refeitas no **padrão REST** (ver "🗺️ Mapa de rotas"). Commits passam a ser feitos a cada alteração (`tipo: descrição`).
- **2026-11-18**: **relatório de produtos** pronto (`/relatorios/produtos` e `/exportar`). `itens_vendas` ganhou `custo_unitario` → banco `gestao` recriado (estava vazio). 72 testes passando.
- **2026-11-18**: **IA de previsão v1** (estatística, sem LLM): demanda por produto e sugestão de reposição. 80 testes passando.
- **2026-11-18**: Ollama 0.40.16 instalado + modelo `qwen3:8b` (5,2 GB, RTX 3050 6 GB). **Chat com 7 ferramentas de leitura** (`POST /chat`). Testado com o modelo real: ~9 s por resposta com o modelo já carregado (~19 s na primeira). 91 testes + 1 de integração (`OLLAMA_TESTE=1 python -m pytest -k integracao -s`).
- **2026-11-18**: **ações com confirmação no chat**: `registrar_venda` e `repor_estoque` só preparam (tabela `acoes_pendentes`, 10 min); o usuário confirma em `POST /chat/acoes/{id}/confirmar`. Ferramentas recebem produto/cliente **pelo nome**. Testado com o modelo real (~8 s por resposta). 102 testes + integração.
- **2026-11-18**: verificação de segurança do Ollama. Instalador oficial (GitHub, hash conferido pelo winget), assinatura **Ollama Inc./DigiCert** válida, Windows Defender sem ameaças (programa e modelo). Versão 0.40.16 sem as CVEs conhecidas de 2026. Escuta só em `127.0.0.1` + **regra no Firewall do Windows bloqueando a entrada na 11434** (acesso local segue funcionando).
- **2026-11-18**: **emails de aviso** (`services/email_service.py`): troca de senha, troca de email (para os dois endereços) e alerta de sessão comprometida. Backends `console` (dev, só loga o destinatário mascarado), `smtp` (em segundo plano, STARTTLS) e `memoria` (testes).
- **2026-11-18**: **exportar meus dados** (`GET /usuarios/me/dados`, sem cache): perfil completo, empresa, sessões ativas e resumo de atividade. Não inclui hashes nem dados de clientes (pertencem a eles).
- **2026-11-18**: **limite de tentativas de login** (`security/limite_tentativas.py`): 5 falhas em 15 min por **IP + email** → 429. Só pelo email, um atacante bloquearia contas alheias de propósito; só pelo IP, testaria muitas contas. Checado antes de consultar o banco (barra a força bruta sem custo).
- **2026-11-18**: **limpeza agendada**: tarefa em segundo plano no lifespan (sem dependência nova), roda numa thread do pool a cada 24 h. Com vários workers cada um roda a sua, o que é inofensivo (DELETE idempotente).
- **Pendente (decisão do usuário)**: (a) adotar migrações em SQL puro versionadas + prefixo `/api/v1` já, ou (b) só antes de produção; escopo e retenção da **auditoria**. A anonimização da conta e a auditoria esperam essa decisão (mudam o banco).
- **2026-11-18**: usuário aprovou as recomendações: **`/api/v1`** (feito), migrações SQL versionadas, anonimização da conta, auditoria (escritas + exportações + eventos de login; retenção de 1 ano para acesso e 5 anos para o resto) e cancelamento de venda pelo chat com motivo.
- **2026-11-18**: **migrações SQL versionadas** no lugar do `create_all`: `V001__estrutura_inicial.sql` (retrato dos models), executor com checksum, trava contra execução simultânea e transação por arquivo. Teste de paridade migrações × models. Banco `gestao` (vazio) recriado pelas migrações.
- **2026-11-18**: **anonimização da conta** (`V002`: CPF/telefone anuláveis — 1ª migração incremental, aplicada sem recriar o banco). Nome vira "Usuário anonimizado", email `anonimizado-{id}@anonimizado.invalid`, CPF/telefone apagados, senha aleatória, sessões e ações do chat removidas, desvinculado da empresa; vendas/clientes continuam apontando para o registro. Dono não pode (409). Bug achado pelo teste e corrigido: refresh de conta desativada disparava "alerta de reuso" por email.
- **2026-11-18**: **auditoria** (`V003`, `services/auditoria_service.py`, `GET /auditoria`): escritas de produtos, estoque, clientes, vendas (cancelamento com motivo), empresa, cargos, convites e conta; exportações; login/falha/logout geral/reuso de token. Registro na mesma transação da operação. Origem `api`/`chat`. 132 testes.
- **2026-11-18**: **cancelar venda pelo chat** (`cancelar_venda`): motivo **obrigatório** (3–60 caracteres; o modelo pergunta se faltar), mesmas regras da API já na preparação (funcionário só as próprias, outra empresa = não encontrada, já cancelada = erro), prévia com itens/valor/data, execução só na confirmação, auditoria com origem `chat`. Cadastro de clientes pelo chat: **não** (decisão do usuário: manual, mais atenção).
- **2026-11-18**: **frontend Angular** decidido: pasta irmã `../frontend-angular` (git próprio), **Tailwind** sob medida, sessão com **refresh token em cookie httpOnly**. Backend ajustado: login/refresh devolvem só o access token; o refresh vai no cookie `httpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`.
- **2026-11-18**: **frontend criado** em `frontend/` (criado como repositório próprio, `frontend-angular`; unido aqui em 2026-11-21): **Angular 22.3** (atualizado do 21 com o projeto ainda vazio: corrigiu as vulnerabilidades das ferramentas, `npm audit` = 0), Tailwind 4, Vitest, zoneless. Etapa F1 pronta: layout com menu lateral responsivo por cargo, lazy loading, título por página, 404, pt-BR. ~78 kB no carregamento inicial. Rodar: `npm start` no frontend + `uvicorn main:app --reload` no backend → http://localhost:4200.
- **2026-11-18**: **F2 autenticação** pronta no frontend: entrar, criar conta (com aviso de finalidade dos dados), bem-vindo (criar empresa / aceitar convite), sessão em memória + cookie httpOnly, renovação automática e única, guardas por login/empresa/cargo. 36 testes no frontend; fluxo verificado de ponta a ponta pelo proxy (banco temporário `gestao_e2e`, apagado).
- **2026-11-18**: **F3 painel** pronta: cartões por cargo, gráfico de 30 dias (CSS puro, com tabela acessível), reposição por necessidade com gasto estimado, estoque abaixo do mínimo, últimas vendas; itens do menu ainda sem tela mostram "em construção". 42 testes no frontend; verificado de ponta a ponta com o backend real.
- **2026-11-20**: **F4 produtos** pronta: lista paginada com filtros na URL, cadastro, edição (nome e estoque não editáveis: estoque só por reposição), repor estoque e excluir/desativar com confirmação; peças reutilizáveis (diálogo nativo, avisos, paginação). 52 testes no frontend.
  - Próximas etapas do frontend: ~~F2 autenticação~~ ✅ → ~~F3 painel~~ ✅ → ~~F4 produtos~~ ✅ → ~~F5 clientes~~ ✅ → ~~F6 vendas~~ ✅ → ~~F7 equipe~~ ✅ → ~~F8 relatórios/previsões/auditoria~~ ✅ → ~~F9 assistente~~ ✅ → ~~F10 minha conta~~ ✅ (**frontend completo**) → F4 produtos → F5 clientes → F6 vendas → F7 equipe → F8 relatórios/previsões/auditoria → F9 assistente → F10 minha conta.
- **2026-11-18**: backend: **`GET /painel`** para a etapa F3 do frontend (1 chamada; 2 consultas para todos, +5 para gestores). Comparação de faturamento com o **mesmo período** do mês anterior (o mês atual está incompleto; comparar com o mês inteiro sempre pareceria queda).
- **2026-11-20**: usuário autorizou seguir com F4→F10 no frontend. Backend: **funcionário não recebe `preco_compra`** em `GET /produtos` e `GET /produtos/{id}` (o campo some da resposta; custo é informação sensível do negócio).
- **2026-11-20**: **F5 clientes** pronta: busca por nome/email/CPF/telefone **no corpo** (termo só em memória, fora da URL e do histórico), lista só com nome e data, cadastro manual, edição que só troca email/telefone se informados, exclusão com aviso de anonimização. 59 testes no frontend.
- **2026-11-20**: backend para a F6: a venda devolve `cliente_nome` (abreviado), `vendedor_nome` (primeiro nome) e `produto_nome` em cada item, carregados em lote (`selectinload`, 4 consultas extras por página, não por venda). `nome_curto` foi para `utils/lgpd.py`.
- **2026-11-20**: **F6 vendas** pronta: lista com filtros na URL, detalhe com itens nomeados, cancelamento com motivo obrigatório (respeitando quem pode cancelar), nova venda com carrinho limitado ao estoque, cliente opcional (busca no corpo), desconto validado; o servidor recalcula preços/totais e trava o estoque. 65 testes no frontend.
- **2026-11-20**: **F7 equipe** pronta: membros e cargos; dono troca cargo, remove, edita contatos da empresa e gera convite com link `/convite#codigo` (código no fragmento: não vai ao servidor nem a logs; a barra de endereço é limpa). 71 testes no frontend. Obs.: a API não guarda a data de entrada na empresa; a tela mostra "conta criada em".
- **2026-11-20**: **F8** pronta: relatórios (vendas só dono; produtos dono/admin) com exportação Excel, previsões (reposição por necessidade com gasto estimado, previsão detalhada por produto) e auditoria (só dono, ações em linguagem comum, origem assistente). Rankings em barras CSS (sem biblioteca de gráficos). 76 testes no frontend.
- **2026-11-20**: **F9 assistente** pronto: chat com a IA local, histórico só em memória (apagado ao sair, máx. 10 mensagens enviadas), ações em cartões "Aguardando sua confirmação" com estados feito/cancelada/expirada/erro, ferramentas consultadas em linguagem comum. Todos os itens do menu têm tela. 80 testes no frontend.
- **2026-11-20**: **F10 minha conta** pronta (editar dados, exportar JSON, sair de todos, anonimizar). **Frontend completo: todas as telas do menu funcionando.** 86 testes no frontend, 144 no backend.
- **2026-11-21**: **monorepo nesta mesma pasta/repositório** (pedido do usuário: manter o chat e o vínculo com o GitHub): backend movido para `backend/` com `git mv` (histórico preservado, **sem push forçado**) e frontend trazido para `frontend/` com o histórico completo. CLAUDE.md geral e CHECKLIST na raiz; `frontend/CLAUDE.md` com as regras do Angular.
- **2026-11-21**: **novo ciclo: previsões com machine learning** (pedido do usuário). Plano aprovado em 5 etapas:
  - **P1** filtros de tempo (+ semana e trimestre; datas específicas já existem) e **lucro bruto, margem % e markup % por produto** (desconto da venda rateado entre os itens). ✅ 2026-11-21
  - **P2** ✅ 2026-11-21 motor de previsão: faturamento, lucro bruto, nº de vendas, ticket médio, unidades por produto e crescimento de clientes; horizontes semana/mês/trimestre/semestre/ano; modelos concorrendo por backtest (método atual, Holt-Winters, gradient boosting global com feriados BR); erro médio exibido; cálculo de madrugada + botão "recalcular agora"; resultados guardados em tabela.
  - **P3** ✅ relatório de previsões (JSON + Excel: Resumo, Curva, Produtos, Clientes, Modelos, Notas). **P4** ✅ ferramentas do assistente para previsões (`previsao_negocio`, `previsao_lucro_produtos`, `previsao_clientes`; testado com o qwen3:8b real). **P5** ✅ frontend (abas em Previsões, gráfico de linha com faixa provável em SVG próprio).
- **2026-11-21**: **P1 pronta**: períodos `semana` e `trimestre` (e "este mês" agora começa à meia-noite no fuso da empresa, não em UTC); relatório de produtos com faturamento líquido (desconto rateado), lucro bruto, margem % e markup % por produto e no resumo, e margem/markup pelos preços do cadastro (tabela do Excel, lista e formulário de produtos). 149 testes no backend, 86 no frontend.
- **2026-11-21**: **P2 pronta** (backend): pasta `backend/previsao/` (séries, modelos, motor), `V004` (tabelas `previsoes` e `previsoes_execucoes`), agenda às 03:00 + recalcular em segundo plano, rotas de resumo/produtos/clientes/estado. 162 testes. Achado no caminho: o executor de migrações quebrava com `%` no SQL (corrigido).
- **2026-11-21**: **P5 pronta — ciclo de ML concluído.** Tela Previsões com abas **Visão geral** (cartões de faturamento, lucro bruto, vendas, ticket médio e clientes novos: valor, faixa provável, variação vs. os N dias anteriores, confiança, modelo e erro; gráfico de linha com a faixa), **Produtos** (unidades, faturamento e lucro estimados, margem, markup, quanto o estoque dura; paginado), **Clientes** (só contagens) e **Reposição** (a tela antiga). Seletor de horizonte, "Atualizadas em…", **Recalcular** (acompanha o estado a cada 3 s até concluir; 409/429 mostram a explicação da API) e **Exportar Excel**. 94 testes no frontend.
- **2026-11-23**: **README.md** na raiz (pedido do usuário): instalação do zero (clone, banco, `.env`, backend, frontend, Ollama), uso tela a tela, cargos e permissões, testes, estrutura, variáveis, LGPD/segurança e problemas comuns. O `frontend/README.md` padrão do Angular virou um atalho para ele.
- **2026-11-28**: **aplicação completa em Docker** (pedido do usuário): `docker-compose.yml` com `db` (Postgres 18, volume), `api` (python:3.13-slim, usuário sem root), `web` (Angular compilado + Nginx sem root, `/api` na mesma origem) e `ollama` (GPU NVIDIA, **reusa os modelos do computador**: monta só `~/.ollama/models`, não as chaves). Subir: `docker compose --env-file .env.docker up -d --build` → http://localhost:8080. Testado: tela, rotas do Angular, API pelo Nginx, migrações V001–V004, Ollama com a RTX 3050 por CUDA.
- **2026-11-28**: **testes do backend no Docker** (pedido do usuário): etapa `testes` no Dockerfile (+ `requirements-dev.txt` com o pytest, fora da imagem da API) e serviço `testes` no compose (perfil próprio: não sobe com o `up`; código montado só leitura; banco `gestao_teste` no container do banco). `docker compose --env-file .env.docker run --rm testes` → 164 passed, 2 skipped. `Melhorias.txt` (anotações do usuário) no `.gitignore`.
- **2026-11-28**: **assistente: cliente da venda por nome, CPF, email ou telefone** (pedido do usuário, `Melhorias.txt`), com ou sem máscara (`123.456.789-09`, `(11) 98765-4321`, `+55 ...`). 166 testes no Docker + integração com o qwen3 real (CPF e telefone com máscara, ~8–12 s).
- **2026-11-28**: **tema escuro** (pedido do usuário, `Melhorias.txt`): botão no topo (sistema → claro → escuro), `core/tema.ts`, tokens redefinidos em `styles.css` e script no `index.html` (sem flash branco). 98 testes no frontend.
- **Próximos passos depois desse ciclo:** testar tudo no navegador com o usuário; teste ponta a ponta no navegador (Playwright); pendências de backend; preparação para produção.

## 🗺️ Mapa de rotas (REST)

**Todas as rotas ficam sob `/api/v1`** (ex.: `POST /api/v1/auth/login`). A tabela abaixo omite o prefixo.

| Recurso | Rotas |
|---|---|
| Auth | `POST /auth/login` (form: username/password → `{access_token, expires_in}` + cookie httpOnly `refresh_token`) · `POST /auth/refresh` · `POST /auth/logout` · `POST /auth/logout-geral` (os três usam o cookie; sem corpo) |
| Usuários | `POST /usuarios` (cadastro) · `GET /usuarios/me` · `PATCH /usuarios/me` · `GET /usuarios/me/dados` (exportar meus dados) · `POST /usuarios/me/anonimizacao` (`{"senha"}`) · `POST /convites/aceitar` (`{"token"}`) |
| Empresa (a do usuário logado) | `POST /empresa` · `GET /empresa` · `PATCH /empresa` · `GET /empresa/funcionarios` · `POST /empresa/funcionarios/busca` · `PATCH /empresa/funcionarios/{id}` (cargo) · `DELETE /empresa/funcionarios/{id}` (desvincula) · `POST /empresa/convites` |
| Clientes | `POST /clientes` · `GET /clientes?usuario_id=&periodo=` · `POST /clientes/busca` (nome/email/cpf/telefone no corpo) · `GET/PATCH/DELETE /clientes/{id}` |
| Produtos | `POST /produtos` · `GET /produtos?nome=&codigo_produto=&abaixo_estoque_min=&periodo=` · `GET/PATCH/DELETE /produtos/{id}` · `POST /produtos/{id}/reposicao` |
| Vendas | `POST /vendas` · `GET /vendas?usuario_id=&cliente_id=&status=&forma_pagamento=&periodo=` · `GET /vendas/{id}` · `POST /vendas/{id}/cancelar` |
| Previsões (dono e admin) | `GET /previsoes/produtos/{id}?dias=30` · `GET /previsoes/reposicao?prazo_entrega=7&dias_cobertura=30&apenas_necessarios=true` · **ML:** `GET /previsoes/resumo?horizonte=semana|mes|trimestre|semestre|ano` · `GET /previsoes/produtos?horizonte=` · `GET /previsoes/clientes?horizonte=` · `GET /previsoes/estado` · `POST /previsoes/recalcular` (202, 1× a cada 10 min) |
| Assistente | `POST /chat` (`{"mensagem", "historico": [{"papel": "usuario"/"assistente", "conteudo"}]}` → `{"resposta", "ferramentas_usadas", "acoes_pendentes"}`) · `POST /chat/acoes/{id}/confirmar` · `DELETE /chat/acoes/{id}` (cancelar) |
| Painel | `GET /painel` (minhas vendas hoje/mês e últimas; gestor vê também faturamento × mesmo período do mês anterior, vendas por dia em 30 dias, estoque abaixo do mínimo e reposição) |
| Auditoria (só dono) | `GET /auditoria?categoria=&acao=&entidade=&entidade_id=&usuario_id=&origem=&periodo=` |
| Relatórios | `GET /relatorios/vendas` · `GET /relatorios/vendas/exportar` (só dono) · `GET /relatorios/produtos` · `GET /relatorios/produtos/exportar` (dono e admin) · `GET /relatorios/previsoes?horizonte=` · `GET /relatorios/previsoes/exportar` (dono e admin; 404 se ainda não calculado) |

Em todas as listagens: `?limite=50&offset=0` e filtro de data `?periodo=mes|semestre|ano` **ou** `?data_inicial=&data_final=`.

## ✅ Feito em 2026-11-17

- **Bloqueantes:** `sub` do JWT como string; relacionamentos dos models; `codigo_produto` (String "PROD-XXXXXXXX"); `criar_venda` (empresa/usuário, Decimal); convite (token, timezone); logout invertido; filtro de semestre/ano; schemas de resposta; filtros `Optional` obrigatórios; `buscar_produto`.
- **Filtro de data unificado** (`utils/data_filter.py`): `?periodo=mes|semestre|ano` **ou** `?data_inicial=&data_final=` (query params). Os dois ao mesmo tempo → 400.
- **Paginação** (`utils/paginacao.py`): `?limite=50&offset=0` (máx. 200) em todas as listagens, sem `COUNT` extra.
- **Permissões** centralizadas em `security/permissoes.py`.
- **Vendas:** quantidades > 0; cliente precisa ser da mesma empresa; itens repetidos agrupados; produtos lidos numa consulta só com `FOR UPDATE` ordenado por id (sem venda acima do estoque e sem deadlock); valores calculados no servidor (o cliente não manda mais `valor_total`/`valor_final`); funcionário só lista as próprias vendas.
- **Convite** agora define `cargo=funcionario`. Antes ficava `None`, e o funcionário passava nas checagens como se fosse admin.
- **Rotas em `def`** (não `async def`), porque o SQLAlchemy é síncrono e `async` travava o servidor.
- **Índices:** `(empresa_id, created_at)` em vendas, clientes e produtos; FKs de itens, clientes, vendas, tokens e convites; `expires_at`.
- **Preços** em `Numeric(10,2)`.
- **Refresh token:** SHA-256 em vez de Argon2; enviado no **corpo** (`{"refresh_token": ...}`), não no header. Rota nova `/usuario/me`.
- **Usuário:** email, CPF e telefone únicos no sistema todo; email em minúsculas; CPF, CNPJ e telefone salvos só com dígitos (aceita máscara na entrada); senha mínima de 8; trocar email/senha exige `senha_atual`; trocar a senha encerra as outras sessões.
- **Relatório:** rotas `GET /relatorios/vendas` e `GET /relatorios/vendas/exportar` (só dono). Agora são 4 consultas em vez de ~13. O faturamento respeita o filtro e usa `valor_final`; o ticket médio exclui canceladas. O Excel é gerado em memória.
- **Exclusões:** cliente com vendas é **anonimizado** (LGPD); produto com vendas é **desativado** (`ativo=False`).
- **Login:** sempre 401 e tempo constante (não revela se o email existe).
- **Retenção:** ao iniciar, apaga refresh tokens e convites vencidos.
- **Infra:** `requirements.txt` e `.env.example`; `FormaPagamento.dinheiro` adicionado; `editar_produto` virou PATCH.

## 🔜 Pendências conhecidas

- [x] Testes automatizados no repositório (60 testes)
- [ ] Teste de concorrência real (duas vendas simultâneas do último item). Hoje o `FOR UPDATE` só é coberto indiretamente
- [x] Limpeza de dados vencidos agendada (ao iniciar + a cada `LIMPEZA_INTERVALO_HORAS`, padrão 24 h)
- [x] Email de aviso: troca de senha, troca de email (antigo e novo) e sessão comprometida. Backend `console` em dev; SMTP via `.env`
- [x] Direitos do titular: exportar "meus dados" (`GET /usuarios/me/dados`)
- [x] Direitos do titular: anonimizar a própria conta (`POST /usuarios/me/anonimizacao`)
- [x] Chat: a frase ambígua do modelo ("venda registrada com sucesso" antes de confirmar) foi resolvida na interface: toda ação preparada aparece num cartão **"Aguardando sua confirmação"** com Confirmar/Cancelar (F9)
- [x] Ollama parou em 2026-11-18 porque o app foi **fechado manualmente** pelo usuário (não foi falha). Reiniciado com `ollama serve`, preso ao 127.0.0.1. Sem o Ollama, `POST /chat` responde 503 "Assistente indisponível" (esperado)
- [ ] Transferência de dono (hoje o dono não pode anonimizar a conta enquanto for dono)
- [x] Limite de login: 5 falhas em 15 min por (IP + email) → 429 com Retry-After
- [ ] Limite de login está em memória (por processo): com vários workers/servidores, trocar por Redis; atrás de proxy, `uvicorn --proxy-headers`
- [x] Relatório de produtos
- [x] Lucro por produto com o **desconto rateado** entre os itens da venda (P1, 2026-11-21)
- [ ] Empresa: desativar/excluir; transferência de dono
- [ ] Busca de produto por nome usa `LIKE '%x%'` (não usa índice). Se o volume crescer: `pg_trgm`
- [ ] Ollama: manter atualizado (`winget upgrade Ollama.Ollama`); **nunca expor a porta 11434** (sem `OLLAMA_HOST=0.0.0.0`). Em produção, rodar no mesmo servidor da API, preso ao localhost ou numa rede privada. A API do Ollama não tem autenticação (por projeto); as CVEs de 2026 (ex.: CVE-2026-7482 "Bleeding Llama") foram exploradas em servidores expostos

## 🧵 Trilha de ideias

- **2026-11-17**: avaliação completa do projeto. Contexto reconstruído e problemas classificados (bloqueante → segurança → desempenho → LGPD → infra). Decisão: estabilizar o núcleo antes de relatórios e IA, porque a IA vai consultar esses mesmos dados.
- **2026-11-17**: o CLAUDE.md tinha vindo de um projeto PHP/Laravel. Foi adaptado para Python (seção "Stack"; "aluno" virou usuário, dono e cliente).
- **2026-11-17**: decisão do usuário: **sem Alembic**. A estrutura fica só nos models (`create_all`). Alterar model = `drop_all` + `create_all` (apaga os dados → só com confirmação). Rever antes de produção.
- **2026-11-17**: visão do produto registrada (gestão + relatórios + IA de previsão + agentes via chatbot + Angular).
- **2026-11-17**: correções aplicadas. Decisões e porquês:
  - Exclusão de cliente com vendas → **anonimizar** em vez de apagar: o histórico financeiro precisa ficar, os dados pessoais não (LGPD).
  - Produto com vendas → **desativar**: preserva o histórico e os relatórios (base para a IA de previsão).
  - Paginação **sem total** (sem `COUNT`): um `COUNT` a mais por listagem custa caro em tabela grande. O frontend pode usar "carregar mais".
  - Relatório: agregação única por entidade, com os rankings feitos em pandas. Troca: traz uma linha por produto/funcionário/cliente que vendeu (volume pequeno) em vez de 10 consultas com `LIMIT 5`.
  - Funcionário só vê as próprias vendas (mínima exposição), seguindo a regra já usada em `listar_vendas_funcionario`.
  - Refresh token no corpo da requisição: facilita o interceptor do Angular e separa claramente do access token.
- **2026-11-18**: regra combinada: **apresentar o plano de implementação antes de cada alteração** (registrada no CLAUDE.md). Testes rodam num banco temporário separado para nunca sujar o `gestao`.
- **2026-11-18**: testes automatizados. Decisões:
  - **Postgres real**, não SQLite: `FOR UPDATE`, `FILTER`, enums e timezone só se comportam de verdade no Postgres.
  - Banco `<nome>_teste` derivado do `.env` (ou `TEST_DATABASE_URL`), com trava: o conftest se recusa a rodar se o nome não terminar em `_teste`.
  - `create_all` uma vez por execução e `TRUNCATE ... RESTART IDENTITY` entre testes (rápido).
  - `tests/fabrica.py` gera CPF, CNPJ e telefone válidos e fictícios (LGPD: nenhum dado real nos testes).
  - Organização por área: auth, empresa, produtos, clientes, vendas, **isolamento entre empresas**, relatórios e retenção.
- **2026-11-18**: rotas no padrão REST, a pedido do usuário. Decisões:
  - Recursos no plural, com o verbo HTTP indicando a ação. `/empresa` no singular porque cada usuário tem no máximo uma (é sempre "a minha").
  - Listar, buscar e "por funcionário" viraram **um GET com filtros** (`?usuario_id=`). Menos rotas para o Angular manter.
  - **Busca com dado pessoal (nome/email/CPF/telefone) via `POST …/busca`**, com os filtros no corpo: dado pessoal não vai para a URL nem para os logs (regra LGPD do CLAUDE.md). Produtos não têm dado pessoal, então os filtros ficam no GET.
  - Ações que não são CRUD viram sub-recursos: `POST /vendas/{id}/cancelar` (venda não se edita nem se apaga: é histórico financeiro) e `POST /produtos/{id}/reposicao`.
  - `/auth/*` reúne login e tokens. O token do convite vai no corpo, não na URL (é um segredo).
  - Novas: `GET /empresa` e `GET /vendas/{id}`; filtros `status`, `forma_pagamento` e `cliente_id` em vendas.
- **2026-11-18**: relatório de produtos, base para a IA de previsão. Decisões:
  - `custo_unitario` gravado em cada item da venda: a margem histórica não muda quando o preço de compra do produto muda.
  - **1 consulta** (produtos LEFT JOIN vendas agregadas por produto) e o resto em pandas. Troca: traz uma linha por produto (volume moderado) em vez de ~8 consultas.
  - Inclui produtos desativados que venderam no período, para o faturamento bater com o relatório de vendas. O resumo de estoque conta só os ativos.
  - Média diária = vendido ÷ dias do período (do filtro, ou da 1ª venda até agora). `dias_estoque` = estoque ÷ média: é a semente da previsão de reposição que a IA vai refinar.
  - JSON enxuto (resumo + top 10 + reposição); a tabela completa por produto só no Excel, para manter a resposta leve.
  - Dono e admin acessam (é operacional); o relatório de vendas continua só do dono (tem nomes de clientes e de funcionários).
  - LGPD: o relatório de produtos não tem dado pessoal.
- **2026-11-18**: previsão v1. Decisões:
  - **Sem LLM e sem biblioteca pesada** (Prophet/statsmodels): pandas resolve, é rápido, explicável e testável. LangChain/LlamaIndex ficam para os agentes, onde há linguagem natural.
  - Método: média móvel de 7 dias (tira o ciclo semanal) + média exponencial com meia-vida de 14 dias (o recente pesa mais) × fator do dia da semana (só com ≥ 28 dias de histórico). Incerteza pelo desvio-padrão diário: intervalo de ~80% e estoque de segurança de ~95%.
  - O histórico termina **ontem** (hoje está incompleto e puxaria a previsão para baixo). Dias antes de o produto existir valem "sem dado" (NaN), não "zero venda".
  - "Dia" no fuso da empresa (`FUSO_HORARIO`, padrão America/Sao_Paulo). O filtro do SQL usa `created_at` puro (aproveita o índice) e a conversão de fuso só no GROUP BY.
  - **2 consultas**, qualquer que seja o nº de produtos; cálculo vetorizado (~0,1 s com 2.000 produtos, ~0,5 s com 10.000).
  - Reposição: compra = demanda(prazo + cobertura) + segurança − estoque, nunca abaixo do mínimo; urgência `comprar_agora` / `em_breve` / `ok`; ordenada pela ruptura mais próxima.
  - `confianca` (baixa/média/alta) por dias de histórico e volume: o frontend deve mostrar isso junto com o número.
  - Dono e admin (envolve custo de compra). LGPD: só quantidades e datas.
- **2026-11-18**: pedido do usuário: valor de reposição **não pode parecer exato** (o preço de compra varia). O resumo da reposição passou a priorizar o **nível de necessidade** (`por_necessidade`: quantos produtos em `comprar_agora` / `em_breve` / `ok`); o campo `urgencia` virou `necessidade`; o total virou `gasto_estimado_reposicao`. Regra geral: todo valor projetado em dinheiro é rotulado como estimativa (também nas respostas do chat).
- **2026-11-18**: assistente via chat. Decisões:
  - **Ollama local** (escolha do usuário; "se ficar ruim, a gente troca"). Com o modelo local, nenhum dado sai da máquina. Trocar de modelo = `OLLAMA_MODELO` no `.env`.
  - **Laço de ferramentas próprio** com `langchain-core` + `langchain-ollama` (sem LangGraph): controle de passos (máx. 5), erros e tempo; o modelo é injetado como dependência, então os testes usam um **modelo roteirizado** (`tests/modelo_falso.py`).
  - `qwen3` com `reasoning=False` (sem modo pensamento: muito mais rápido), `temperature=0`, `keep_alive=30m`.
  - Ferramentas chamam os services **com o usuário logado** → permissões e isolamento valem no chat. Erros (permissão, 404, argumento inválido) voltam ao modelo como `{"erro": ...}` para ele explicar.
  - **Histórico no frontend** (o servidor não guarda conversas), no máximo 10 mensagens.
  - **Lição do teste real:** formato "colunas + linhas" fez o qwen3:8b desalinhar valores ("comprar 1" em vez de 4). Ferramentas usam **objetos com chaves curtas**; campo sem valor (ex.: sem data de ruptura) é **omitido** para o modelo não inventar.
  - LGPD: ferramentas nunca entregam CPF/email/telefone; cliente aparece como "Maria S."; o conteúdo das mensagens não é logado.
- **2026-11-18**: ações de escrita no chat. Decisões:
  - O modelo **nunca executa**: a ferramenta valida, mostra uma prévia ("Venda: 3× Café (R$ 76,50) · pix · total R$ 75,00") e cria uma ação pendente. A **execução é determinística** (rota de confirmação → service), sem passar pelo modelo.
  - Só quem pediu confirma (nem o dono da mesma empresa). Validade de 10 min; expirada → 410 e apagada; a rotina de retenção limpa as vencidas.
  - A ação é apagada **na mesma transação** da execução: se falhar (ex.: estoque mudou → 409), ela continua e dá para cancelar; se der certo, não executa duas vezes (`FOR UPDATE` contra duplo clique).
  - As permissões são checadas de novo na confirmação (quem perdeu o cargo no meio recebe 403).
  - **Lição do teste real nº 2:** o qwen3:8b inventou um `produto_id` em vez de buscar antes. As ferramentas passaram a receber **nome (ou código) do produto e nome do cliente** e resolvem por dentro. Nome ambíguo → erro com as opções, para o modelo perguntar ao usuário.
  - **Lição nº 3:** citar o botão "Confirmar" no prompt fazia o modelo mencioná-lo até em consultas. A instrução de confirmação só vem na resposta da ferramenta de escrita (`situacao`).
- **2026-11-18**: segurança do Ollama. A falta de senha na API não é um bug "a corrigir": é de projeto. A proteção é a configuração (escutar só no localhost) + o firewall como segunda camada. O Angular nunca fala direto com o Ollama, só com o backend.
- **2026-11-18**: discussão de próximos passos com o usuário:
  - Cadastro de clientes fica **manual** (mais atenção, menos risco). Cancelar venda pelo chat: sim, com **motivo obrigatório** e confirmação.
  - **Auditoria**: registrar escritas (criar/editar/excluir, vendas, estoque, cargos, convites, conta). GETs não, **exceto**: exportações (Excel e "meus dados": saída de dado pessoal em massa) e eventos de segurança (login, falha de login, reuso de token). O log também é dado pessoal: guardar quem/o quê/quando/origem/campos alterados (CPF/email/telefone/senha só como "alterado"); retenção proposta: 1 ano (acesso) e 5 anos (vendas, possível exigência fiscal); só o dono consulta; ninguém edita/apaga.
  - **Migrações**: o usuário propôs SQL puro versionado (estrutura e dados) e versionamento da API (v1 → v2 com período de transição). Proposta: arquivos `V001__x.sql` + tabela `schema_versao` (estilo Flyway), ORM só para as consultas, teste que compara o banco migrado com os models; `/api/v1` agora; mudanças incompatíveis no padrão **expandir e contrair** (a v1 recebe os cabeçalhos `Deprecation`/`Sunset` até sair).
- **2026-11-18**: migrações. Decisões:
  - Executor próprio (~100 linhas) em vez de Flyway/Alembic: SQL puro como o usuário pediu, sem dependência nova.
  - Checksum SHA-256 com quebras de linha normalizadas (o git no Windows troca `
` por `

`).
  - `pg_advisory_lock`: dois servidores subindo juntos não migram ao mesmo tempo.
  - Cada arquivo roda numa transação (o Postgres desfaz até DDL): uma falha não deixa o banco pela metade.
  - Recusa banco "criado sem migrações" (tem tabelas e não tem `schema_versao`) em vez de tentar adivinhar o estado.
  - O `V001` foi gerado uma vez pelo DDL dos models. A paridade é garantida por teste: cria um banco pelos models, outro pelas migrações, e compara colunas, tipos, nulos, índices, unicidades e FKs.
- **2026-11-18**: auditoria. Decisões:
  - `registrar()` só faz `db.add()`: entra na **mesma transação** da operação (falhou → sem log; deu certo → os dois juntos). Custo: 1 INSERT por escrita.
  - **Categorias** definem a retenção: `acesso` (login, falhas, exportações, conta) = 1 ano; `operacao` e `venda` = 5 anos. DELETE pelo índice `(categoria, created_at)` na limpeza diária.
  - LGPD: em entidades pessoais (usuário, cliente) os campos alterados aparecem só como "alterado"; senha nunca. **IP só em eventos de acesso** e **fora da resposta da API**. Falha de login com email inexistente **não guarda o email digitado**.
  - Origem `chat` via `ContextVar` na confirmação das ações: os services não precisaram mudar de assinatura.
  - Dinheiro guardado como texto (`"30.00"`), não float.
  - Só o dono consulta (admin não); nenhuma rota edita ou apaga a trilha.
- **2026-11-18**: sessão por cookie (escolha do usuário). Decisões:
  - Refresh token **inacessível ao JavaScript** (httpOnly): um XSS não rouba a sessão. Access token só em memória no frontend (curto, 15 min).
  - `SameSite=Strict` = proteção contra CSRF (o cookie não vai em requisições originadas em outros sites); `Path=/api/v1/auth` = o cookie só trafega nas rotas de sessão.
  - Mudança incompatível na v1, mas **a v1 ainda não tinha consumidores** → ajustada sem criar v2. A partir do frontend publicado, mudanças assim seguem a regra v1/v2.
  - Logout é idempotente (sem cookie ou com cookie inválido, só apaga o cookie).
  - `COOKIE_SECURE=false` só nos testes automatizados (cliente http://).
- **2026-11-18**: frontend. Decisões:
  - Ícones: pacote `lucide` (ISC, sem framework) + componente próprio, porque o `lucide-angular` ainda não declara suporte ao Angular 22 (forçar com `--legacy-peer-deps` seria arriscado).
  - npm 11 bloqueia scripts de instalação por padrão (esbuild, lmdb…): mantidos **bloqueados**, já que o build funciona sem eles (menos superfície para pacote malicioso).
  - O frontend tem CLAUDE.md próprio, mas a trilha de ideias do projeto inteiro continua **neste** CHECKLIST.
- **2026-11-18**: F2 (autenticação no frontend). Decisões:
  - Access token **só em memória** (signal): recarregar a página → `POST /auth/refresh` com o cookie recupera a sessão (no `provideAppInitializer`, antes da primeira tela).
  - **Renovação única** (`shareReplay`): vários 401 ao mesmo tempo → 1 refresh. Sem isso, dois refresh com o mesmo cookie disparariam a "detecção de reuso" da API e derrubariam todas as sessões do usuário.
  - Renovação **agendada** 1 min antes do vencimento (o usuário não vê 401).
  - `?voltar=` só com caminho interno (`/x`, nunca `//x` ou `https://`): evita open redirect.
  - Código do convite colado no formulário (vai no corpo); quando a tela de convites existir (F7), o link usará `#fragmento` (não vai ao servidor nem aos logs).
- **2026-11-18**: o usuário **não quer coautoria do Claude** nos commits. Histórico reescrito nos dois repositórios (só a linha `Co-Authored-By` removida; autor, datas e código iguais; backup local no branch `backup-antes-de-reescrever`) e push forçado no backend. Regra no CLAUDE.md e na memória.
- **2026-11-18**: F3 (painel). Decisões:
  - Uma rota agregadora no backend (`GET /painel`) em vez de várias chamadas da tela: menos idas e voltas e nada de listas inteiras trafegando.
  - Gráfico em CSS puro (sem biblioteca) para o painel abrir leve; biblioteca de gráficos só se a etapa de relatórios precisar.
  - `httpResource` (signals) para os dados da tela. Nos testes, o `whenStable` do Angular 22 espera requisições pendentes: usar `TestBed.tick()` antes de responder.
- **2026-11-20**: F4 (produtos). Decisões:
  - Paginação "Anterior/Próxima" pedindo **1 item a mais** (21) para saber se há próxima página: a API não precisa de `COUNT` (caro em tabela grande).
  - Filtros de produto **na URL** (não é dado pessoal): voltar e compartilhar o link funcionam. Busca com espera de 300 ms (não consulta a cada tecla).
  - `<dialog>` nativo para confirmações: foco preso, Esc e fundo inerte sem biblioteca.
  - Estoque só muda por **reposição** (ou venda): o formulário de edição não deixa alterar a quantidade (a auditoria registra reposições com quantidade e estoque final).
- **2026-11-21**: monorepo. Decisão: o usuário trabalha sozinho num produto só e quase toda mudança atravessa API e tela (painel, cookie de sessão, nomes nas vendas, custo escondido): com dois repositórios isso virava dois commits que precisavam andar juntos. Agora é um commit só, um CHECKLIST e um CLAUDE.md. Feito **no repositório que já estava no GitHub** (backend com `git mv` → push normal); o frontend, que só existia localmente, entrou com o histórico reescrito para `frontend/` (`git filter-repo`) e merge sem histórico comum. Deploy separado continua possível (pastas independentes).
- **2026-11-21**: previsões com ML. Decisões do usuário (todas as recomendadas):
  - **"% de lucro" = margem E markup**, cada um com o nome: margem = lucro ÷ preço de venda; markup = lucro ÷ custo. Sempre pelo custo da época da venda e com **desconto rateado** entre os itens (sem isso o lucro por produto sai inflado).
  - **"Lucro" é lucro BRUTO** (vendas − custo das mercadorias): o sistema não conhece despesas (aluguel, salários, impostos). Lucro líquido exigiria um módulo de despesas (ideia futura).
  - Bibliotecas: **scikit-learn, statsmodels, holidays**. Tudo roda no servidor; os modelos usam só números agregados (LGPD).
  - Previsões **calculadas de madrugada** e guardadas (telas e assistente leem pronto) + botão "recalcular agora".
  - Honestidade: com pouco histórico o ML não vence a estatística simples; o backtest escolhe e a tela mostra o erro e a confiança.
- **2026-11-21**: P2 (motor de previsão). Decisões:
  - **Séries diárias no fuso da empresa**, até 730 dias, a partir do primeiro dia com dados; produto só conta a partir de quando existe (antes é "sem dado", não zero).
  - **Três modelos** (base v1, Holt-Winters amortecido com sazonalidade 7, gradient boosting por quantis 10/50/90 com calendário, feriados BR, tendência e nível de 28 dias defasado 28 dias — assim prevê 4 semanas sem precisar de valores futuros). **Backtest** nas últimas 28 dias (WAPE); empate → o mais simples. < 56 dias de histórico → base e confiança baixa.
  - **Produtos: gradient boosting GLOBAL** (todos juntos aprendem padrões em comum; bom para itens com poucas vendas) contra o base; escolha única por empresa pelo WAPE somado. 300 produtos ≈ 2–3 s.
  - **Faixa do total** = raiz da soma dos quadrados das meias-faixas diárias (somar as faixas exageraria).
  - **Guardar pronto**: totais por horizonte (7/30/90/180/365) + curva diária das séries da empresa; a cada cálculo as linhas da empresa são substituídas numa transação (quem lê nunca vê metade). Produtos só totais (tabela não explode).
  - Lucro e faturamento **por produto** = unidades previstas × preço e lucro unitário praticados nos últimos 90 dias (sem vendas recentes: preços do cadastro). Explicável e consistente com a P1.
  - Agenda 03:00 com `pg_try_advisory_lock` (vários servidores não duplicam); recalcular manual em `BackgroundTasks` (responde 202), limite de 10 min, registrado na auditoria. Falha guarda só o tipo do erro (sem detalhe interno).
  - Comparação "vs. período anterior" = os mesmos N dias que acabaram ontem.
- **2026-11-21**: P5 (tela). Decisões:
  - **Gráfico de linha em SVG próprio** (sem biblioteca de gráficos: a tela continua leve, ~9 kB comprimidos) com tabela equivalente escondida para leitores de tela.
  - Aba e horizonte na **URL** (dá para compartilhar o link; nada pessoal). A aba Reposição não usa horizonte (tem prazos próprios).
  - Recalcular: em vez de manter conexão aberta, a tela consulta `/previsoes/estado` (uma consulta leve) a cada 3 s só enquanto o status é "rodando"; ao concluir, as abas buscam de novo.
  - Clientes: só números agregados chegam à tela (LGPD: mínima exposição).
- **2026-11-28**: Docker. Decisões:
  - **Só o `web` publica porta, em `127.0.0.1`**; `db` e `ollama` numa rede `internal` (sem internet e sem porta). O Ollama fica mais protegido que no Windows. A API fica nas duas redes (pode precisar sair para SMTP no futuro).
  - Segredos em `.env.docker` (fora do git, gerado com `secrets`); `.env.docker.example` documenta.
  - **LGPD**: log de acesso desligado no Nginx e no uvicorn (guardariam IPs). `X-Forwarded-For` é **substituído** pelo Nginx (o cliente não forja) e a API confia nele (`--proxy-headers`): o limite de login por IP+email continua valendo atrás do proxy.
  - **Desempenho**: arquivos com hash em cache "para sempre" + gzip; `index.html` sempre revalidado; 1 processo na API (agenda da madrugada já tem trava). Banco do Docker separado do Postgres do Windows (este não foi tocado).
- **2026-11-28**: cliente por contato no chat. Decisões:
  - O tipo é detectado pelo formato: tem "@" → email; só dígitos e separadores → CPF (se o dígito verificador bater) e/ou telefone (10–11 dígitos, tira o +55). Um celular que por acaso passe no verificador de CPF é tentado como CPF e depois como telefone.
  - **Igualdade exata** (nunca "parecido"): não dá para sondar a base digitando pedaços. CPF e telefone usam o índice; email compara sem diferenciar maiúsculas.
  - **LGPD**: erros e resumos nunca repetem o contato ("Nenhum cliente com esse CPF"); a prévia mostra "cliente Maria S."; a ação pendente guarda só o `cliente_id`; o prompt proíbe repetir CPF/email/telefone. Nome ambíguo → o assistente pode sugerir que o usuário informe um contato. Telefone compartilhado por 2 clientes → lista os nomes abreviados para escolher.
- **2026-11-28**: tema escuro. Decisões:
  - **Só tokens** (`data-tema="escuro"` no `<html>` redefine fundo, superfície, texto, marca, sucesso, alerta e perigo): as telas não mudaram. Contraste AA calculado para cada par (texto 14,7:1; texto-suave 7,6:1; link 8,7:1; botão 6,1:1; perigo 6,0:1).
  - Tons com dois papéis (fundo com texto branco E texto) ganharam a variante `dark:`: links usam `marca-300`; ações destrutivas viraram o utilitário `botao-perigo` (no escuro, contorno tingido: branco sobre vermelho claro não passa no AA); sobreposições usam `bg-black/50`.
  - Preferência no `localStorage` (`claro`/`escuro`; "sistema" não grava nada): é uma preferência visual, não dado pessoal, e não vai ao servidor. "Sistema" acompanha a troca do Windows ao vivo.
- **2026-11-18**: regra combinada: **um commit por alteração**, no formato `tipo: descrição` (feat, fix, refactor, test, docs, chore).
