# Arquitetura e decisões de implementação

Este documento descreve a arquitetura do Aceito! e registra as decisões de implementação. Os códigos RNxx/RFxx são os identificadores das regras de negócio e aparecem também nos nomes dos testes.

## 1. Camadas (MVC + serviços)

```
Navegador ──► Controller (Blueprint) ──► Formulário (Flask-WTF: tipos, obrigatórios, CSRF)
                    │
                    ├──► Serviço (regras RN01–RN17, transações) ──► Models (SQLAlchemy) ──► Banco
                    │
                    └──► Template Jinja2 (só apresentação) ──► HTML
```

| Camada | Pasta | Responsabilidade |
|---|---|---|
| Model | `app/models/` | Tabelas, relacionamentos, restrições (CHECK, UNIQUE, FK) e métodos do diagrama de classes (`gerar_parcelas`, `situacao`, `pagar`, `estornar`, `total_pessoas`…). |
| Serviços | `app/services/` | Toda regra de negócio. `parcelamento.py`, `orcamento.py` e as funções de regra de `convidados.py` são **puras** (não acessam o banco); os demais módulos executam as operações com transação. |
| Controller | `app/controllers/` | Lê a requisição, valida o formulário, chama o serviço, escolhe template e mensagem. Nenhuma regra de negócio. |
| Formulários | `app/forms/` | Conversão de tipos (inclusive `R$ 1.234,56` → `Decimal`), campos obrigatórios e CSRF. |
| View | `app/templates/`, `app/static/` | HTML, CSS e JavaScript. O JavaScript é só melhoria progressiva: sem ele as telas continuam funcionando. |

### Módulos de serviço

| Módulo | Conteúdo | Regras |
|---|---|---|
| `parcelamento.py` | divisão de valores, vencimentos, situação da parcela, filtros | RN07–RN11 |
| `orcamento.py` | situação da categoria, alertas, validações de valores e datas | RN02–RN06, RN12, RN13 |
| `convidados.py` | pessoas confirmadas, custo por convidado, resumo, cadastro e RSVP | RN15, RN16 |
| `contas.py` | senha forte, e-mail único, autenticação | RN17 |
| `casamentos.py` | um casamento por conta e categorias padrão | RN01, RF04 |
| `categorias.py` / `fornecedores.py` / `despesas.py` | operações de cadastro, pagamento e estorno | RN12–RN14 |
| `painel.py` | monta os números do painel a partir do banco | RF11 |
| `exportacao.py` | CSV de convidados e parcelas | RF14 |
| `dinheiro.py`, `datas.py`, `mensagens.py`, `erros.py` | Decimal/formatação BR, fuso horário, mensagens E/A/S/C, exceção de regra | RNF02 |

O documento previa três arquivos em `services/`; a camada foi dividida em mais módulos para que cada um tenha uma única responsabilidade. Os três previstos existem com o conteúdo esperado.

## 2. Banco de dados

O esquema tem 7 tabelas, mesmos tipos, CHECK, UNIQUE, índices e regras ON DELETE. Ele é gerado pelos models e versionado em `migrations/` (Flask-Migrate). A 3ª forma normal foi mantida: totais, saldo, situação de parcela/categoria, número de parcelas e custo por convidado **são calculados, nunca gravados**.

No SQLite (desenvolvimento e testes), `PRAGMA foreign_keys=ON` é ligado em cada conexão para que CASCADE, RESTRICT e SET NULL funcionem como no PostgreSQL.

## 3. Segurança

| Requisito | Implementação |
|---|---|
| RNF06 | `werkzeug.security.generate_password_hash` (scrypt). |
| RNF07 | `CSRFProtect` em todas as requisições POST; consultas pelo ORM, sem SQL montado com texto do usuário. |
| RNF08 | Toda busca por id passa por `obter_*()` em `controllers/comum.py`, que filtra pelo casamento do usuário logado; o que não é dele responde 404. A camada de serviços confere de novo categoria e fornecedor recebidos em formulários. |
| Sessão | Cookies `HttpOnly`, `SameSite=Lax` e `Secure` em produção; sessão renovada no login. |
| Redirecionamento | `?proximo=`/`?next=` só aceita caminhos internos (evita *open redirect*). |
| CSV | Células que começam com `=`, `+`, `-` ou `@` recebem `'` na frente (evita injeção de fórmulas no Excel). |
| Configuração | `SECRET_KEY` e `DATABASE_URL` vêm de variáveis de ambiente; a aplicação se recusa a subir em produção sem elas. |

## 4. Decisões sobre pontos ambíguos do planejamento

| # | Ponto | Decisão | Motivo |
|---|---|---|---|
| D1 | RN02 — “posterior à data do cadastro” | Compara com a data de criação da conta (`usuario.criado_em`), também ao editar. | Segue a regra ao pé da letra; no primeiro acesso equivale a “data futura” (E05). |
| D2 | RN10 — parcela que vence **hoje** | “Vence em breve” (ainda não passou). Atrasada = vencimento anterior a hoje. | “Já passou” só é verdade a partir do dia seguinte. |
| D3 | RF10 — filtro “pendentes” | Todas as parcelas **em aberto** (inclui as atrasadas). | É o uso esperado do filtro; o selo de situação continua seguindo a RN10. |
| D4 | RN14 — o que pode mudar numa despesa com parcela paga | Só descrição, categoria e fornecedor. Valor, nº de parcelas, 1º vencimento e data de contratação exigem estorno (E11). | Mudar a data de contratação poderia invalidar pagamentos já registrados (RN11). |
| D5 | RF08 — quando regerar parcelas | Quando muda valor, número de parcelas ou primeiro vencimento, e nenhuma está paga. | Os três determinam as parcelas (RN07/RN08). |
| D6 | RN07 — valor menor que R$ 0,01 por parcela | Recusado com mensagem própria. | Geraria parcela de R$ 0,00, proibida pelo CHECK `valor > 0`. |
| D7 | RN13 — trocar a categoria de um fornecedor que já tem despesas | Bloqueado. | Deixaria despesas com categoria diferente da do fornecedor. |
| D8 | RN12 — editar despesa cujo fornecedor foi descartado depois | Permitido manter o vínculo; só não aceita *novas* despesas. | A regra fala em “novas despesas”. |
| D9 | RF06 — fornecedores descartados na comparação | Aparecem no fim, esmaecidos, e não concorrem ao “menor valor”. | Um orçamento descartado não é uma opção real. |
| D10 | Saldo / “Ainda posso gastar” | Orçamento total − total contratado. | Coerente com RN06 e com `Casamento.saldo()` do diagrama. |
| D11 | RN09 — parcelas já pagas após o casamento | Continuam contando no aviso A03, como diz a regra. | Fidelidade ao texto da RN09. |
| D12 | Situação da despesa (além de “Quitada”) | “Em dia” ou “Com parcela atrasada”. | O documento só define “Quitada”; a lista T09 pede uma situação para todas. |
| D13 | Situação de categoria com planejado e contratado zerados | “Dentro do planejado”. | Não há gasto acima de nada. |
| D14 | Fuso horário | “Hoje” é calculado em America/Sao_Paulo. | O servidor do Render roda em UTC; à noite as datas mudariam de dia. |
| D15 | CSV | Separador `;`, vírgula decimal e BOM UTF-8. | Abre corretamente no Excel em português. |
| D16 | Cor amarela (#B26A00) em texto | Usada em barras, ícones e bordas; o texto dos selos usa um tom mais escuro (#7A4A00, ver seção 6). | #B26A00 sobre fundo claro tem contraste 4,2:1, abaixo do mínimo AA de 4,5:1 (RNF03). |
| D17 | Validação de nome de categoria duplicado | Comparação sem diferenciar maiúsculas/minúsculas. | Evita “Buffet” e “buffet” como categorias diferentes. |

## 5. Rastreabilidade (requisito → código → teste)

| Requisito | Onde | Testes |
|---|---|---|
| RF01–RF02 | `controllers/auth.py`, `services/contas.py` | `test_auth_seguranca.py`, TI01 |
| RF03 | `controllers/casamento.py`, `services/casamentos.py` | TI01, `test_rn01_*`, `test_rn02_rn03_*` |
| RF04 | `services/categorias.py`, `services/casamentos.py` | TI01, TI04, `test_crud_de_categoria` |
| RF05–RF06 | `services/fornecedores.py` | `test_crud_de_fornecedor`, `test_rf06_*` |
| RF07–RF08 | `services/despesas.py`, `services/parcelamento.py` | TU01–TU04, TI02, `test_rf08_*`, `test_rn14_*` |
| RF09–RF10 | `services/despesas.py`, `controllers/parcelas.py` | TU05, TU10, TI05, `test_rf10_*` |
| RF11 | `services/painel.py`, `templates/painel/` | `test_rf11_*`, `test_painel_vazio_*` |
| RF12–RF13 | `services/convidados.py` | TU11, TU12, `test_crud_e_rsvp_*`, `test_rf13_*` |
| RF14 | `services/exportacao.py` | TI07, `test_rf10_filtros_e_csv_*` |
| RF15 | `templates/_macros.html` (`botao_excluir`), `static/js/app.js` | inspeção manual (janela de confirmação C01) |
| RNF08 | `controllers/comum.py` | TI03, `test_rnf08_*` (14 casos) |
| RNF09 | consultas com carregamento antecipado (`selectinload`) | `test_rnf09_*` (500 convidados, 200 parcelas) |

## 6. Identidade visual

O app inteiro usa a identidade **serenity**. O azul é a cor da interface (botões, links, foco, gráfico, barras), e o
**quartzo-rosa**, par clássico do serenity, fica reservado ao que é do casal: o convite do painel, a contagem regressiva
e a contagem regressiva. As alianças da cena 3D são de ouro, em dois tons, em qualquer tema.

### Paleta

| Papel | Cor | Uso | Contraste |
|---|---|---|---|
| Azul-noite (`--azul`) | #3F578A | botões, links, foco, barra "contratado" | branco sobre ele 7,1:1 |
| Serenity (`--serenity`) | #92A8D1 | cena, fios, início do degradê das barras | decorativo (2,2:1), nunca texto |
| Serenity médio | #7186B0 | ícones, bordas de campo | 3,4:1 (WCAG 1.4.11) |
| Serenity claro / suave | #E3EAF5 / #EEF2F9 | destaque "Ainda posso gastar", hover, planejado no gráfico | — |
| Quartzo-rosa (`--quartzo`) | #F7CAC9 | brilho de fundo do convite | decorativo |
| Rosa antigo (`--rosa`) | #A2556A | contagem regressiva, ícones do convite | 5,2:1 no branco |
| Céu (fundo) | #F2F5FA | fundo da página | — |
| Tinta | #1E2A44 | texto | 13:1 no céu |
| Fio dourado (`--ouro`) | #C4A46A | molduras, fios e respingos (convite, aquarela) | decorativo, nunca texto |
| Situações | ok #2E7A55, atenção #B26A00, estouro #C2551F, crítico #B3261E | barras e selos (textos em tons mais escuros) | selos ≥ 4,5:1 |

O **vermelho** é só para o que está atrasado (parcela vencida, prazo perdido). Passar do planejado ou do
orçamento é **laranja queimado** (`--estouro`). Categoria sem valor planejado mostra "Orçamento ainda a definir".

### Materiais (sem imagens de terceiros)
- **Papel com damasco em alto-relevo** no fundo: `app/static/img/papel-damasco.svg`, gerado por `front/texturas/damasco.py`
  (treliça em ogiva, pérolas e flor; luz e sombra deslocadas em 1 px).
- **Aquarela com fio dourado** nas telas de acesso: shader WebGL em `front/src/aquarela.js`, desenhado no mesmo canvas das alianças.
- **Aquarela do convite**: `app/templates/painel/_aquarela.html` (formas borradas e deformadas por ruído em filtro SVG).
- Cartões viraram **folhas** (raio 6 px, sombra mínima); o convite tem **moldura dupla de fio dourado**.

### Tipografia
- **Bodoni Moda** (didone de alto contraste, como a gravação de um convite) nos títulos, na marca e na contagem.
- **Hanken Grotesk** no resto: algarismos tabulares alinham as colunas de R$.

### Movimento
| Onde | O quê | Ferramenta |
|---|---|---|
| Troca de página | o topo fica parado e só o conteúdo desliza | View Transitions entre documentos (CSS) |
| Rolagem | rolagem suave, igual em mouse e trackpad; para quando há janela aberta | Lenis |
| Extrato (painel, orçamento, convidados) | os valores contam até o número final quando aparecem | GSAP + ScrollTrigger |
| Barras de orçamento | se desenham ao entrar na tela | GSAP + ScrollTrigger |
| Gráfico | barras crescem em sequência | Chart.js |
| Convite do painel | duas alianças de ouro em partículas, formadas uma vez por sessão | three.js, carregado só no painel |

Regras: nada anima com "reduzir movimento" ligado; a cena para quando sai da tela ou a aba fica escondida;
leitores de tela ouvem o valor final, não a contagem. O JavaScript é dividido em partes (`front/` → `app/static/js/`):
o three.js (~135 KB comprimido) só baixa nas telas que mostram as alianças, e o Chart.js agora vem do próprio site, sem CDN.

### Componentes e acessibilidade
- **Selos de situação:** o texto continua escrito no selo, e cada tom tem uma forma própria (✓, triângulo, "!", anel, traço).
- **Gráfico:** planejado é barra vazada com contorno, contratado é barra cheia; a tabela acessível com os mesmos dados continua no painel.
- **Foco:** contorno de 2 px em azul-noite (`outline`, para aparecer no alto contraste do Windows).
- **Sem JavaScript:** tudo funciona; só não há movimento.

## 7. Telas de acesso e redefinição de senha

### Esqueci a senha
| Decisão | Motivo |
|---|---|
| Link assinado com `itsdangerous` (chave `SECRET_KEY`, sal próprio), válido por 1 hora. | Não precisa de tabela nova nem migração. |
| O link carrega um resumo do hash da senha atual; trocar a senha invalida o link. | Uso único sem guardar estado no banco. |
| A tela responde igual exista a conta ou não, e o envio roda em segundo plano. | Não revela quais e-mails têm conta, nem pelo texto nem pelo tempo de resposta. |
| A sessão guarda `id.resumo-da-senha` (`Usuario.get_id`). | Trocar a senha encerra as sessões abertas em outros aparelhos, inclusive as de "manter conectado". Efeito colateral aceito: na primeira publicação desta versão, todos precisam entrar de novo uma vez. |
| `<meta name="referrer" content="same-origin">` nas telas de acesso. | O token não vaza para o Google Fonts pelo cabeçalho Referer. Não pode ser `no-referrer`: em HTTPS o Flask-WTF recusa formulário sem Referer do próprio site (teste em `test_csrf_https.py`). |
| Envio pela API HTTP da Resend ou por SMTP; sem configuração, o link vai para o terminal só no desenvolvimento. | Algumas hospedagens gratuitas bloqueiam portas SMTP; em produção um link nunca é gravado em log. |

### Telas de acesso
Usam os mesmos tokens de `app.css`; `acesso.css` só cuida da composição (cena em tela cheia e folha do formulário).

A cena (three.js, `front/src/cena.js`) desenha duas alianças entrelaçadas feitas de poeira de luz. A forma é calculada
na GPU; o JavaScript só atualiza o tempo e a posição do ponteiro. Na primeira visita da sessão a poeira se junta e forma
as alianças (GSAP); nas trocas entre telas o relógio da cena continua de onde parou e as View Transitions do navegador
reorganizam a folha do formulário, sem piscar. Com "reduzir movimento", a cena é um quadro parado e não há transições;
com a aba escondida, a animação pausa.

## 8. Cores e prazos das categorias

| Decisão | Motivo |
|---|---|
| `categoria.cor`: chave de uma paleta fixa de 8 tons pastel (`app/services/prazos.CORES`), sem vermelho. | O casal organiza o orçamento visualmente; o vermelho continua significando só atraso. Chave inválida é ignorada. |
| `categoria.definir_ate`: data limite para fechar o fornecedor. | Transforma "falta escolher o buffet" em algo com data. |
| Categoria **definida** = tem pelo menos uma despesa. | Não pede um campo a mais; contratar já é definir. |
| Prazo vencido sem definição = **alerta vermelho (A06)** e destaque em Próximas decisões. | É um atraso, como uma parcela vencida. A menos de 30 dias, atenção. |
| "Sugerir prazos" preenche só categorias sem prazo e não definidas, com a antecedência comum no mercado (local 12 meses, buffet 10, foto 9, decoração e música 6, trajes 4, convites 3, outras 3); nunca antes de hoje + 14 dias nem depois do casamento. | Ponto de partida rápido, sem sobrescrever o que o casal já decidiu. |

## 9. Calendário e temas do casal

**Calendário de parcelas** (`/parcelas/calendario?mes=AAAA-MM`, `app/services/calendario.py`): semanas de domingo a
sábado; cada parcela no dia do vencimento e cada prazo de definição no seu dia. Vermelho só para atrasado.
No celular a grade vira agenda com os dias que têm alguma coisa. Sem mudança no banco.

**Temas do casal** (`casamento.tema`, `app/services/temas.py`): 6 paletas prontas (Serenity, Rosé, Lavanda, Sálvia,
Champanhe, Marinho). Cada uma troca só as variáveis de cor de `app.css` por um `<style>` no `<head>`; gráfico e aquarela
leem essas variáveis. Vermelho de atraso, laranja de estouro, dourado e as alianças de ouro não mudam. O contraste de
todas as paletas é conferido em teste (`tests/integration/test_temas.py`). As telas de acesso mantêm a marca serenity.

## 10. Cena da tela de entrar

Duas cenas em poeira de ouro, que se revezam a cada visita (`varianteDaVisita` em `front/src/cena.js`; a escolha fica
igual durante a sessão para não trocar entre Entrar e Criar conta; `?cena=aliancas` ou `?cena=solitario` força uma delas):

- **Alianças:** duas alianças entrelaçadas, como faixas de ouro com luz de cima à esquerda.
- **Solitário:** um anel de noivado com diamante em lapidação brilhante simplificada (arestas em cinza-azulado para a pedra
  aparecer no papel claro), quatro garras de ouro e faíscas brancas que acendem mais perto do mouse.

O **fio dourado** (`front/src/fio.js`) é 3D, na mesma cena: passa pela frente de um lado do anel e por trás do outro. Onde
fica atrás do aro, quase some (o raio da câmera até o fio é testado contra o plano do anel), porque a poeira de ouro sozinha
é rala demais para esconder um fio contínuo.
