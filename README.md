# Aceito!

Sistema web para o casal organizar o **orçamento, os fornecedores, as despesas parceladas e a lista de convidados** do casamento num só lugar. O painel mostra a qualquer momento quanto foi planejado, contratado e pago, o que vence nos próximos dias e quantas pessoas confirmaram presença.

> Projeto Integrador Transdisciplinar em Engenharia de Software II · Lucas Batista Simioni
> Documento de planejamento: [`documento-de-planejamento.pdf`](docs/situacao-1-planejamento/documento-de-planejamento.pdf)

## Funcionalidades

- Conta com login e logout; senha guardada só como hash; **esqueci a senha** por link no e-mail (vale 1 hora, uso único) e opção de manter conectado.
- Dados do casamento e **oito categorias de gasto** criadas automaticamente.
- Orçamento por categoria com situação **Dentro do planejado / Atenção / Acima do planejado**.
- Fornecedores com status, **comparação de orçamentos** e destaque do menor valor.
- Despesas com **parcelamento automático** (1 a 24 parcelas, centavos na 1ª parcela, vencimento no último dia do mês quando necessário) e pré-visualização antes de salvar.
- Pagamento e **estorno** de parcelas, com filtros (pendentes, atrasadas, pagas, próximos 30 dias).
- **Painel** com contagem regressiva, totais, gráfico por categoria, alertas e próximas parcelas.
- Convidados com grupo, acompanhantes, **RSVP com um clique** e custo por convidado.
- Exportação de convidados e parcelas em **CSV** (abre direto no Excel).

## Tecnologias

Python 3.12 · Flask 3 · GSAP · three.js (WebGL) · View Transitions · Flask-SQLAlchemy · Flask-Migrate · Flask-Login · Flask-WTF · Jinja2 · HTML5/CSS3/JavaScript · Chart.js · PostgreSQL (produção) · SQLite (desenvolvimento e testes) · pytest · pytest-cov · Gunicorn · Render.

## Como executar localmente

Pré-requisito: Python 3.12 ou superior (testado também com 3.13).

Resultado atual: **180 testes passando**, cobertura de **98% em `app/services`** (mínimo exigido: 80%, RNF11). Relatórios em [`docs/situacao-2-desenvolvimento/testes/`](docs/situacao-2-desenvolvimento/testes/).

### Credenciais e variáveis de ambiente

As credenciais nunca ficam no código. A aplicação lê tudo de variáveis de ambiente ([`config.py`](config.py)):

- **No computador:** num arquivo `.env` na raiz do projeto, criado a partir do modelo [`.env.example`](.env.example). O `.gitignore` impede que qualquer `.env` vá para o GitHub; só o modelo, sem valores, é versionado.

| Variável | Uso |
|---|---|
| `APP_ENV` | `development` (padrão) ou `production` |
| `SECRET_KEY` | assina sessão e tokens CSRF; em produção é obrigatória, com pelo menos 32 caracteres |
| `DATABASE_URL` | PostgreSQL (Neon/Supabase); em branco no desenvolvimento = SQLite local |
| `RESEND_API_KEY` ou `MAIL_SERVER`… | envio do e-mail de redefinição de senha; em branco no desenvolvimento = link no terminal |
| `MAIL_REMETENTE` | remetente dos e-mails, por exemplo `Aceito! <nao-responda@seudominio.com.br>` |

Em produção a aplicação **não sobe** sem `SECRET_KEY` forte e sem `DATABASE_URL`, para nunca rodar com a chave de desenvolvimento.

## Estrutura

```
app/
├── __init__.py        create_app(): configura extensões, blueprints e erros
├── models/            MODEL — 7 classes SQLAlchemy (uma por tabela)
├── controllers/       CONTROLLER — blueprints (auth, painel, casamento, categorias,
│                      fornecedores, despesas, parcelas, convidados)
├── services/          REGRAS DE NEGÓCIO — parcelamento, orçamento, convidados, painel…
├── forms/             Flask-WTF (validação e CSRF)
├── templates/         VIEW — Jinja2
└── static/            css/, js/, img/
migrations/            Flask-Migrate (Alembic)
tests/unit/            regras de negócio isoladas (TU01–TU13 e mais)
tests/integration/     HTTP + banco (TI01–TI07, isolamento, segurança, desempenho)
docs/                  documentação das três situações da disciplina
```

## Front-end animado (telas de acesso)

As telas de entrar, criar conta e esqueci a senha têm uma cena 3D (three.js) e uma entrada coreografada (GSAP).
O código-fonte fica em [`front/src/`](front/src/) e o resultado compilado em `app/static/js/acesso.min.js`,
que é versionado: o deploy no Render continua só com Python. Para alterar a animação:

```bash
cd front
npm install
npm run build      # ou npm run dev para recompilar a cada alteração
```

Tudo é melhoria progressiva: sem JavaScript ou sem WebGL os formulários funcionam igual, e com
"reduzir movimento" ligado no sistema a cena aparece parada.
