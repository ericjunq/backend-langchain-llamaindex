# Gestão Comercial

Sistema web de gestão para pequenas empresas: estoque, produtos, clientes, vendas, equipe, relatórios em Excel, **previsões com machine learning** e um **assistente com IA local** que entende português e executa ações (com sua confirmação).

Uma pessoa cria a conta, **cria a empresa** (vira dona) e **convida a equipe**. Cada um vê só o que o cargo permite.

---

## Sumário

1. [O que o sistema faz](#o-que-o-sistema-faz)
2. [Tecnologias](#tecnologias)
3. [Pré-requisitos](#pré-requisitos)
4. [Rodando com Docker (jeito rápido)](#rodando-com-docker-jeito-rápido)
5. [Instalação passo a passo (sem Docker)](#instalação-passo-a-passo-sem-docker)
6. [Assistente com IA (opcional)](#assistente-com-ia-opcional)
7. [Como usar](#como-usar)
8. [Cargos e permissões](#cargos-e-permissões)
9. [Testes](#testes)
10. [Estrutura do repositório](#estrutura-do-repositório)
11. [Configuração (.env)](#configuração-env)
12. [Privacidade (LGPD) e segurança](#privacidade-lgpd-e-segurança)
13. [Problemas comuns](#problemas-comuns)

---

## O que o sistema faz

| Área | Recursos |
|---|---|
| **Painel** | Vendas do dia e do mês, gráfico dos últimos 30 dias, estoque abaixo do mínimo, o que precisa ser reposto. |
| **Produtos e estoque** | Cadastro, preço de compra e de venda com **margem e markup**, reposição de estoque, desativação. |
| **Clientes** | Cadastro manual, busca por nome, email, CPF ou telefone (sem expor dados na URL), anonimização. |
| **Vendas** | Carrinho limitado ao estoque, desconto, cliente opcional, cancelamento com **motivo obrigatório**. |
| **Equipe** | Convites por link, troca de cargo, remoção de membros. |
| **Relatórios** | Vendas e produtos por período (semana, mês, trimestre, semestre, ano ou datas específicas), com lucro bruto, margem e markup. **Exportação para Excel.** |
| **Previsões (ML)** | Faturamento, lucro bruto, nº de vendas, ticket médio, unidades por produto e crescimento de clientes para 7 dias, 30 dias, 3, 6 ou 12 meses, com **faixa provável** e **nível de confiança**. Sugestão de reposição por nível de necessidade. Exportação para Excel. |
| **Assistente** | Chat em português com IA rodando **no seu computador** (Ollama). Responde sobre vendas, estoque e previsões; prepara vendas, reposições e cancelamentos que só acontecem depois que você confirma. |
| **Auditoria** | Quem fez o quê e quando (inclusive pelo assistente). |
| **Tema escuro** | Botão no topo alterna entre *do sistema* (padrão, segue o Windows/celular), *claro* e *escuro*. |
| **Minha conta** | Editar dados, baixar todos os seus dados (JSON), sair de todos os aparelhos, anonimizar a conta. |

> Valores de previsão são **estimativas**. "Lucro" é **lucro bruto** (vendas − custo das mercadorias); despesas como aluguel e salários não entram.

---

## Tecnologias

- **Backend** (`backend/`): Python, FastAPI, SQLAlchemy 2, Pydantic v2, PostgreSQL (psycopg 3), pandas e openpyxl (Excel), scikit-learn, statsmodels e holidays (previsões), LangChain + Ollama (assistente).
- **Frontend** (`frontend/`): Angular 22 (standalone, signals, zoneless), Tailwind CSS 4, Vitest.
- **Banco**: migrações em **SQL puro versionadas** (`backend/migracoes/`), aplicadas automaticamente quando a API sobe.
- **API**: REST, toda sob `/api/v1`. A documentação interativa fica em `http://localhost:8000/docs`.

---

## Pré-requisitos

Instale antes de começar (versões usadas no desenvolvimento entre parênteses):

| Programa | Para quê | Download |
|---|---|---|
| **Git** | baixar o projeto | https://git-scm.com |
| **Python 3.12 ou mais novo** (3.13) | backend | https://www.python.org/downloads |
| **Node.js 22 ou mais novo** (24, com npm 11) | frontend | https://nodejs.org |
| **PostgreSQL 16 ou mais novo** (18) | banco de dados | https://www.postgresql.org/download |
| **Ollama** *(opcional)* | assistente com IA | https://ollama.com/download |

Confira no terminal:

```bash
git --version
python --version
node --version
psql --version
```

> No Windows, se `python` não for encontrado, tente `py`. Marque "Add Python to PATH" ao instalar.

---

## Rodando com Docker (jeito rápido)

Sobe **tudo** (banco, API, tela e IA) com um comando, sem instalar Python, Node nem PostgreSQL. Precisa só do **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** (no Windows, com WSL2) e do Git.

```bash
git clone https://github.com/ericjunq/backend-langchain-llamaindex.git
cd backend-langchain-llamaindex

# 1. configuração (senha do banco, chave secreta e pasta dos modelos da IA)
cp .env.docker.example .env.docker        # Windows PowerShell: Copy-Item .env.docker.example .env.docker
python -c "import secrets; print(secrets.token_urlsafe(48))"   # rode duas vezes: POSTGRES_PASSWORD e SECRET_KEY
# edite o .env.docker e cole os valores; ajuste OLLAMA_MODELOS para a sua pasta ~/.ollama/models

# 2. modelo da IA (uma vez só; fica na pasta do seu computador e o container reaproveita)
ollama pull qwen3:8b

# 3. subir
docker compose --env-file .env.docker up -d --build
```

Abra **http://localhost:8080**. A documentação da API fica em http://localhost:8080/docs.

| Comando | Para quê |
|---|---|
| `docker compose --env-file .env.docker ps` | ver se está tudo de pé |
| `docker compose --env-file .env.docker logs -f api` | acompanhar os logs da API |
| `docker compose --env-file .env.docker down` | parar (os dados **continuam** no volume) |
| `docker compose --env-file .env.docker up -d --build` | atualizar depois de um `git pull` |

**Como os containers ficam:**

| Serviço | O que é | Acesso |
|---|---|---|
| `web` | Nginx com o Angular compilado; repassa `/api` para a API | `127.0.0.1:8080` (só o seu computador) |
| `api` | FastAPI; aplica as migrações ao subir | rede interna |
| `db` | PostgreSQL 18; dados no volume `dados-postgres` | rede interna, sem internet |
| `ollama` | IA local com GPU NVIDIA; usa os modelos da sua pasta | rede interna, sem internet |

- O banco do Docker é **separado** de um PostgreSQL instalado no computador (começa vazio).
- Sem placa NVIDIA, apague o bloco `deploy:` do serviço `ollama` no `docker-compose.yml` (a IA roda no processador, mais devagar). Sem a IA, só o assistente fica indisponível.
- ⚠️ `docker compose down -v` **apaga o volume do banco** (todos os dados). Não use `-v` sem querer isso.

---

## Instalação passo a passo (sem Docker)

### 1. Baixar o projeto

```bash
git clone https://github.com/ericjunq/backend-langchain-llamaindex.git
cd backend-langchain-llamaindex
```

### 2. Criar o banco de dados

Com o PostgreSQL instalado e rodando, crie um banco vazio chamado `gestao`:

```bash
psql -U postgres -c "CREATE DATABASE gestao;"
```

(Ou crie pelo pgAdmin: botão direito em *Databases → Create → Database*, nome `gestao`.)

As tabelas **não** precisam ser criadas à mão: a API faz isso sozinha na primeira vez que sobe.

### 3. Configurar o backend

```bash
cd backend

# ambiente virtual (isola as bibliotecas do projeto)
python -m venv .venv

# ativar o ambiente
#   Windows (PowerShell):  .venv\Scripts\Activate.ps1
#   Windows (cmd):         .venv\Scripts\activate.bat
#   Linux / macOS:         source .venv/bin/activate

pip install -r requirements.txt
```

Crie o arquivo de configuração a partir do modelo:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
# Linux / macOS
cp .env.example .env
```

Abra o `.env` e ajuste **pelo menos** estas duas linhas:

```ini
# troque usuario e senha pelos do seu PostgreSQL (ex.: postgres / postgres)
DATABASE_URL=postgresql+psycopg://postgres:SUA_SENHA@localhost:5432/gestao

# chave secreta: gere uma com o comando abaixo e cole aqui
SECRET_KEY=cole-aqui-a-chave-gerada
```

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

> ⚠️ O `.env` tem senhas e a chave secreta. **Nunca** o envie para o Git (ele já está no `.gitignore`).

### 4. Subir o backend

Ainda na pasta `backend/`, com o ambiente virtual ativo:

```bash
uvicorn main:app --reload
```

Na primeira vez, a API aplica as migrações e cria as tabelas. Quando aparecer `Application startup complete`, ela está pronta em **http://localhost:8000** (documentação em **http://localhost:8000/docs**).

Deixe esse terminal aberto.

### 5. Configurar e subir o frontend

Em **outro terminal**, a partir da raiz do projeto:

```bash
cd frontend
npm ci        # instala as dependências exatamente como no package-lock.json
npm start     # sobe em http://localhost:4200
```

Abra **http://localhost:4200** no navegador. Pronto!

O frontend repassa as chamadas `/api` para o backend na porta 8000 (arquivo `proxy.conf.json`), por isso **os dois precisam estar rodando**.

### Resumo do dia a dia

Depois da instalação, para usar de novo basta:

```bash
# terminal 1
cd backend
.venv\Scripts\Activate.ps1      # (ou source .venv/bin/activate)
uvicorn main:app --reload

# terminal 2
cd frontend
npm start
```

---

## Assistente com IA (opcional)

O assistente usa um modelo de linguagem que roda **no seu próprio computador** via Ollama: nenhuma conversa ou dado da empresa vai para serviços externos. Sem o Ollama, todo o resto do sistema funciona normalmente; só a tela *Assistente* avisa que ele está indisponível.

1. Instale o Ollama: https://ollama.com/download
2. Baixe o modelo (cerca de 5 GB):
   ```bash
   ollama pull qwen3:8b
   ```
3. Deixe o Ollama rodando (o aplicativo inicia sozinho; ou rode `ollama serve`).

Recomendações:
- Uma placa de vídeo com **6 GB ou mais** deixa as respostas em ~10 s. Só com processador funciona, mas fica bem mais lento.
- Para máquinas mais modestas, use um modelo menor e ajuste no `.env`: `OLLAMA_MODELO=qwen3:4b` (depois de `ollama pull qwen3:4b`).
- **Segurança:** o Ollama escuta só em `127.0.0.1:11434`. **Não** configure `OLLAMA_HOST=0.0.0.0` nem libere a porta 11434 no firewall: isso deixaria qualquer pessoa da rede usar o seu modelo.

---

## Como usar

### 1. Criar sua conta e sua empresa

1. Em http://localhost:4200, clique em **Criar conta** e preencha nome, email e senha.
2. Na tela de boas-vindas, escolha **Criar empresa**. Você vira o **dono**.

### 2. Montar a equipe

1. Vá em **Equipe → Gerar convite**, escolha o cargo (`admin` ou `funcionario`) e copie o link.
2. Envie o link para a pessoa. Ela cria a conta e, ao abrir o link, entra na sua empresa.
3. Em **Equipe**, o dono pode trocar cargos ou remover membros.

### 3. Cadastrar produtos

1. **Produtos → Novo produto**: nome, código, preço de compra, preço de venda, estoque inicial e estoque mínimo.
2. A tela já mostra a **margem** (lucro ÷ preço de venda) e o **markup** (lucro ÷ custo).
3. Para dar entrada de mercadoria, use **Repor estoque** no produto (o estoque não é editado direto, para manter o histórico correto).

### 4. Cadastrar clientes (opcional)

**Clientes → Novo cliente**. Para encontrar alguém, use a busca (por nome, email, CPF ou telefone). Os dados de busca não aparecem na URL nem no histórico do navegador.

### 5. Registrar vendas

1. **Vendas → Nova venda**: adicione os produtos (a quantidade é limitada ao estoque), escolha a forma de pagamento, um cliente (opcional) e um desconto (opcional).
2. O servidor confere preços e totais e baixa o estoque.
3. Para cancelar: abra a venda → **Cancelar** e informe o **motivo** (obrigatório). O estoque volta.

### 6. Relatórios

**Relatórios** (dono e admin): escolha o período e a aba.
- **Vendas** (só dono): faturamento, ticket médio, cancelamentos, rankings de produtos, vendedores e clientes.
- **Produtos**: valor do estoque, faturamento, lucro bruto, margem, markup, mais vendidos, maior e menor lucro, produtos parados.

Use **Exportar Excel** para baixar o relatório.

### 7. Previsões

**Previsões** (dono e admin). As previsões são recalculadas **automaticamente toda madrugada (03:00)**. Na primeira vez, ou depois de muitas vendas novas, clique em **Recalcular**; leva alguns segundos.

- **Visão geral**: faturamento, lucro bruto, vendas, ticket médio e clientes novos previstos, com a faixa provável, a comparação com o período anterior e a confiança, além de um gráfico.
- **Produtos**: quantas unidades de cada produto devem sair, o lucro estimado e por quantos dias o estoque dura.
- **Clientes**: quanto a base deve crescer.
- **Reposição**: o que comprar e quando, separado por nível de necessidade (*comprar agora*, *em breve*, *ok*), com o gasto estimado.

Escolha o horizonte (7 dias a 12 meses) no topo e use **Exportar Excel** para baixar o relatório de previsões.

> **Sobre a qualidade:** o sistema testa vários modelos (média recente, Holt-Winters e gradient boosting com feriados do Brasil) nas últimas 4 semanas e fica com o que errou menos. Com pouco histórico (menos de ~2 meses de vendas), a confiança aparece como **baixa**: use os números com cautela.

### 8. Assistente

**Assistente**: escreva em português, por exemplo:

- "Quanto vendi esta semana?"
- "Quais produtos estão acabando?"
- "Quanto devo faturar nos próximos 3 meses?"
- "Quais produtos vão dar mais lucro no próximo mês?"
- "Registra uma venda de 2 cafés 500g no pix"
- "Repõe 10 unidades de filtro de papel"
- "Cancela a venda 15, o cliente desistiu"

Ações (vender, repor, cancelar) **nunca acontecem sozinhas**: o assistente mostra um cartão "Aguardando sua confirmação" e só executa quando você clica em **Confirmar** (o cartão expira em 10 minutos). O histórico da conversa fica só na memória do navegador e é apagado ao sair.

### 9. Auditoria e sua conta

- **Auditoria** (só dono): histórico de cadastros, alterações, vendas, cancelamentos com motivo, exportações e acessos, indicando quando a ação veio do assistente.
- **Minha conta**: editar dados, **baixar meus dados**, **sair de todos os aparelhos** e **anonimizar a conta** (não disponível para o dono enquanto ele for dono da empresa).

---

## Cargos e permissões

| Recurso | Dono | Admin | Funcionário |
|---|:-:|:-:|:-:|
| Painel, vendas, produtos, clientes, assistente | ✅ | ✅ | ✅ |
| Ver preço de compra / custo | ✅ | ✅ | ❌ |
| Cancelar vendas | todas | todas | só as próprias |
| Relatório de produtos e previsões | ✅ | ✅ | ❌ |
| Relatório de vendas (tem nomes de clientes e vendedores) | ✅ | ❌ | ❌ |
| Convites, cargos e dados da empresa | ✅ | ❌ | ❌ |
| Auditoria | ✅ | ❌ | ❌ |

O assistente respeita as mesmas permissões de quem está conversando.

---

## Testes

**Backend no Docker** (não precisa de Python nem de PostgreSQL instalados; o banco temporário `gestao_teste` é criado no container do banco e apagado no fim):

```bash
docker compose --env-file .env.docker run --rm testes
```

**Backend sem Docker** (em `backend/`, com o ambiente virtual ativo e `pip install -r requirements-dev.txt`):

```bash
python -m pytest
```

Os testes criam e apagam sozinhos um banco temporário (`gestao_teste`); o banco `gestao` nunca é tocado. O usuário do `.env` precisa ter permissão para criar bancos.

Teste de integração com a IA real (precisa do Ollama rodando):

```bash
# Windows (PowerShell)
$env:OLLAMA_TESTE=1; python -m pytest -k integracao -s
# Linux / macOS
OLLAMA_TESTE=1 python -m pytest -k integracao -s
```

**Frontend** (em `frontend/`):

```bash
npx ng test --watch=false
npx ng build          # confere se compila para produção
```

---

## Estrutura do repositório

```
.
├── backend/
│   ├── main.py              # cria a API, aplica migrações, agenda limpezas e previsões
│   ├── migracoes/           # V001__..., V002__... (SQL puro, versionado)
│   ├── models/              # tabelas (SQLAlchemy, usado só para consultas)
│   ├── schemas/             # entrada e saída da API (Pydantic)
│   ├── routers/             # rotas /api/v1/...
│   ├── services/            # regras de negócio, relatórios, chat
│   ├── previsao/            # séries, modelos de ML e motor de previsões
│   ├── security/            # login, tokens, permissões, configurações
│   ├── utils/               # períodos, LGPD, enums
│   └── tests/               # pytest
├── frontend/
│   ├── src/app/core/        # sessão, autenticação, erros
│   ├── src/app/compartilhado/  # componentes reutilizáveis (gráficos, diálogos, avisos...)
│   ├── src/app/paginas/     # uma pasta por tela
│   └── proxy.conf.json      # /api → localhost:8000 em desenvolvimento
├── CHECKLIST.md             # onde paramos, decisões e histórico de ideias
└── CLAUDE.md                # regras de desenvolvimento do projeto
```

### Mudando o banco de dados

Nunca altere tabelas à mão nem edite uma migração já aplicada. Crie um novo arquivo `backend/migracoes/VNNN__descricao.sql` (próximo número da sequência) e ajuste o model correspondente. Ele é aplicado ao subir a API, ou manualmente com:

```bash
python -m migracoes
```

---

## Configuração (.env)

Principais variáveis (o `backend/.env.example` traz todas, comentadas):

| Variável | Padrão | Descrição |
|---|---|---|
| `DATABASE_URL` | — | Conexão com o PostgreSQL. |
| `SECRET_KEY` | — | Chave para assinar os tokens. Longa e aleatória. |
| `ACCESS_TOKEN_EXPIRES_MINUTES` | 15 | Validade do token de acesso. |
| `REFRESH_TOKEN_EXPIRES_DAYS` | 7 | Validade da sessão (cookie). |
| `CORS_ORIGINS` | `["http://localhost:4200"]` | Origens autorizadas a chamar a API. |
| `FUSO_HORARIO` | `America/Sao_Paulo` | Fuso usado em "hoje", "este mês" etc. |
| `OLLAMA_URL` / `OLLAMA_MODELO` | `http://localhost:11434` / `qwen3:8b` | Assistente. |
| `EMAIL_BACKEND` | `console` | `console` (só registra no log) ou `smtp` (envia de verdade; preencha `SMTP_*`). |
| `PREVISOES_HORA` | 3 | Hora do recálculo diário das previsões. |
| `PREVISOES_AUTOMATICAS` | true | Liga ou desliga o recálculo diário. |
| `COOKIE_SECURE` | true | Cookie de sessão só por HTTPS (o navegador aceita `http://localhost`). |
| `AUDITORIA_RETENCAO_*_DIAS` | 365 / 1825 | Por quanto tempo a auditoria é guardada. |

---

## Privacidade (LGPD) e segurança

- **Senhas** com hash Argon2. **Sessão**: token de acesso só na memória do navegador e renovação por cookie `httpOnly` (o JavaScript não lê), com rotação e detecção de roubo.
- **Limite de login**: 5 tentativas erradas em 15 min por IP + email.
- **Nada pessoal em URL ou log**: buscas por nome, CPF, email e telefone vão no corpo da requisição; emails aparecem mascarados nos logs.
- **Mínima exposição**: cada tela recebe só o necessário (CPF mascarado, funcionário não vê custos, previsões de clientes só com contagens).
- **Direitos do titular**: baixar os próprios dados, corrigir e anonimizar a conta; clientes podem ser anonimizados.
- **Retenção**: limpeza automática diária de sessões vencidas, ações expiradas e auditoria antiga.
- **Transparência**: avisos por email na troca de senha ou de email e em suspeita de sessão roubada.
- **IA local**: o assistente e as previsões rodam no seu servidor; nenhum dado vai para serviços de IA externos.

### Antes de colocar em produção

- Sirva tudo por **HTTPS** (o cookie de sessão exige isso fora do `localhost`).
- Use uma `SECRET_KEY` exclusiva e um usuário do PostgreSQL com permissões mínimas.
- Configure `EMAIL_BACKEND=smtp` e `CORS_ORIGINS` com o domínio real.
- Gere o frontend com `npx ng build` e sirva a pasta `frontend/dist/` pelo mesmo domínio da API (ou por um proxy reverso que encaminhe `/api` para o backend).
- Rode a API com mais de um processo, por exemplo `uvicorn main:app --workers 4`, atrás de um proxy (Nginx, Caddy).

---

## Problemas comuns

| Sintoma | Causa provável e solução |
|---|---|
| `connection refused` / erro de senha ao subir a API | PostgreSQL parado ou `DATABASE_URL` errada no `.env`. |
| `database "gestao" does not exist` | Faltou o passo 2 (criar o banco). |
| Tela mostra "Sem conexão com o servidor" | O backend (porta 8000) não está rodando. |
| Login funciona e "cai" ao recarregar a página | Acesse por `http://localhost:4200` (não pelo IP da máquina); fora do localhost o cookie exige HTTPS. |
| Assistente diz "indisponível no momento" | Ollama fechado ou modelo não baixado (`ollama pull qwen3:8b`). |
| Previsões dizem "ainda não calculadas" | Clique em **Recalcular**. Com poucas vendas, a confiança fica baixa. |
| "As previsões foram calculadas há pouco" | O recálculo manual tem intervalo mínimo de 10 minutos. |
| `checksum` diferente ao subir a API | Uma migração já aplicada foi editada. Desfaça a edição e crie uma migração nova. |
| `python` não reconhecido no Windows | Use `py` ou reinstale marcando "Add Python to PATH". |
| `Activate.ps1 cannot be loaded` no PowerShell | Rode uma vez: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
