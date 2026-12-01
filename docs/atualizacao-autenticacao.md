# Atualização do Documento de Projeto — Autenticação e controle de acesso

**Documento de referência:** *Documento de Projeto de Software — Fase 3: Análise consolidada, implementação e verificação* (PRISMA, 2026).
**Data da atualização:** 01/12/2026.
**Escopo:** incorporar ao documento os requisitos, dados, contratos, telas e verificações da autenticação de usuários e da área administrativa de gerenciamento de acessos.

Este arquivo segue a numeração do documento da Fase 3. Cada seção indica se o texto **substitui** um trecho existente ou **acrescenta** conteúdo novo. Requisitos e regras já existentes foram preservados: RF01–RF15, RNF01–RNF12 e RN01–RN09 mantêm código e significado. Os itens novos recebem códigos sequenciais (RF16–RF22, RNF13–RNF16, RN10–RN17), conforme o critério da Seção 4.1.

---

## 0. Análise de aderência: documento × nova funcionalidade

| Seção | O que o documento afirma hoje | Situação após a implementação | Ação |
|---|---|---|---|
| 2.2 | "O backend não possui autenticação de usuários ou autorização por perfil." | Autenticação e autorização por perfil implementadas no backend. | Substituir parágrafo |
| 2.3 | Coordenação é "usuário direto das três telas; não há perfis de acesso implementados". | Três perfis: administrador, coordenador e consulta. | Substituir tabela |
| 2.4 | Fluxo começa no acesso à biblioteca. | Fluxo começa no login. | Acrescentar parágrafo |
| 4.2 | Não há requisito de login nem de gestão de usuários. | RF16–RF22. | Acrescentar linhas |
| 4.3 RNF07 | "Controle de acesso público ainda não existe." | Controle de acesso implementado; implantação pública continua pendente. | Atualizar situação |
| 4.3 RNF10 | Configuração de acesso pendente. | Acesso implementado; HTTPS e operação em nuvem continuam pendentes. | Atualizar situação |
| 4.3 | Não há requisitos de segurança de credenciais e sessão. | RNF13–RNF16. | Acrescentar linhas |
| 4.4 | Não há regras de acesso. | RN10–RN17. | Acrescentar linhas |
| 4.5 | Um ator humano (Coordenação). | Atores Administrador, Coordenador e Consulta; UC05–UC07. | Acrescentar |
| 5.1 / 5.2 | "Nove tabelas"; dicionário com base em "três migrações". | Onze tabelas; quatro migrações (`004_usuarios.sql`). | Substituir frase e acrescentar 5.2.10–5.2.11 |
| 5.3 | Cinco índices. | Mais dois índices e uma unicidade de e-mail. | Acrescentar linhas |
| 5.4 | "As migrações também não criam os usuários e grupos de acesso…" | Continua verdadeiro para *papéis do PostgreSQL*; usuários *da aplicação* agora existem. | Acrescentar esclarecimento |
| 6.1 / 6.2 | Rotas → serviços → banco. | Camada de middleware de autenticação/autorização antes das rotas. | Acrescentar |
| 6.3 | Rotas sem autenticação. | Todas as rotas `/api` (exceto login/logout) exigem sessão; novos códigos HTTP. | Acrescentar rotas e parágrafo |
| 6.6 | Não há criação de usuário. | `npm run criar-admin` e novas variáveis de ambiente. | Acrescentar |
| 6.7 | Três telas. | Telas Login, Usuários e Minha conta; telas existentes adaptadas ao perfil. | Acrescentar 6.7.5–6.7.8 |
| 6.8 | 44 + 22 testes. | 63 + 42 testes e ensaio com PostgreSQL real. | Atualizar tabela |
| 6.9 / 7.2 | "A política CORS e a ausência de autenticação precisam ser revistas"; autenticação como limitação. | CORS restrito por padrão; autenticação implementada; novas limitações registradas. | Substituir parágrafos |

---

## 2.2 Escopo e restrições — *substituir o quarto parágrafo*

A implantação pública não está comprovada pelo repositório. A aplicação exige autenticação para todas as operações da API e aplica autorização por perfil no backend (Seções 4.2 e 4.4). O controle de acesso, porém, não dispensa as providências do ambiente de implantação: transporte cifrado (HTTPS), monitoramento e cópia de segurança ainda precisam ser definidos para o destino escolhido. Até lá, a versão deve ser tratada como aplicação interna em ambiente controlado. A organização de múltiplas instâncias também exige coordenação do limite de requisições à fonte externa e do limite de tentativas de login, ambos mantidos na memória do processo.

## 2.3 Usuários e responsabilidades — *substituir a tabela*

| Participante | Responsabilidade no processo | Interação com a versão atual |
|---|---|---|
| Administrador do PRISMA | Cadastrar pessoas, definir perfis, ativar e desativar contas, redefinir senhas. | Perfil `administrador`: acesso a todas as telas, inclusive Usuários. |
| Coordenação do PRISMA | Selecionar, revisar, validar e gerar os materiais de referência. | Perfil `coordenador`: Biblioteca, Revisão e Montagem do gabarito; sem acesso à administração. |
| Professores voluntários | Apoiar a conferência pedagógica e utilizar os materiais disponibilizados. | Perfil `consulta` (quando a coordenação conceder): leitura da biblioteca, detalhes das questões e download dos gabaritos, sem alteração. |
| Estudantes | Realizar os simulados organizados pelo cursinho. | Não acessam a aplicação nesta versão. |
| Equipe técnica | Manter código, migrações, ambiente e testes; criar o primeiro administrador. | Atuação de desenvolvimento e operação; usa o comando `criar-admin`, sem perfil de negócio próprio. |

Uma mesma pessoa pode acumular papéis: um integrante da coordenação pode receber o perfil `administrador`. Os perfis não são hierárquicos por herança implícita; as permissões de cada um estão na matriz da RN11.

## 2.4 Fluxo operacional — *acrescentar ao início*

O acesso começa pela tela de login, com e-mail e senha cadastrados por um administrador. Após a autenticação, o menu exibe somente as operações permitidas ao perfil. Ao final do uso, o comando Sair encerra a sessão no servidor. Se a sessão expirar ou for revogada durante o uso, a próxima operação retorna à tela de login com aviso, sem executar a ação solicitada.

## 3.1 Tecnologias e decisões de implementação — *acrescentar linha à primeira tabela e parágrafo*

| Camada | Tecnologias presentes | Responsabilidade |
|---|---|---|
| Segurança | `node:crypto` (scrypt, SHA-256, gerador aleatório) e cookies HttpOnly do Express | Hash de senhas, geração e verificação de tokens de sessão, controle de acesso por middleware. |

A autenticação não acrescentou dependências ao projeto. O hash de senhas usa a função scrypt da biblioteca padrão do Node.js, com parâmetros recomendados pela OWASP (N = 2¹⁴, r = 8, p = 1) e sal aleatório por senha (OWASP, 2026). A sessão é mantida no servidor, em tabela própria, e identificada por um token aleatório de 256 bits entregue ao navegador em cookie HttpOnly. Optou-se por sessão em cookie, e não por token portador em armazenamento do navegador, por dois motivos: o download do CSV é feito por link direto, que não envia cabeçalhos personalizados; e a sessão no servidor permite revogação imediata no logout, na desativação da conta e na troca de senha.

## 4.1 Identificação e evolução dos requisitos — *acrescentar parágrafo*

A autenticação e o gerenciamento de usuários foram introduzidos após a Fase 3 e recebem os códigos RF16 a RF22, RNF13 a RNF16 e RN10 a RN17. Nenhum requisito anterior foi removido ou teve seu significado alterado. As situações de RNF07 e RNF10 foram atualizadas para refletir o controle de acesso implementado, mantendo os critérios originais.

## 4.2 Requisitos funcionais e critérios de aceitação — *acrescentar linhas*

| ID e prioridade | Requisito e critério verificável | Estado |
|---|---|---|
| RF16 Essencial | Autenticar usuário por e-mail e senha. Credenciais válidas de conta ativa abrem sessão; e-mail inexistente e senha incorreta recebem a mesma mensagem; conta desativada é recusada. | Implementado |
| RF17 Essencial | Proteger rotas e funcionalidades. Requisições sem sessão válida recebem HTTP 401 e a interface redireciona ao login, retornando à página pedida após autenticação. | Implementado |
| RF18 Essencial | Encerrar sessão (logout). A sessão é removida no servidor e o mesmo cookie deixa de ser aceito. | Implementado |
| RF19 Essencial | Cadastrar usuários pela área administrativa, com nome, e-mail, perfil e senha inicial. E-mail repetido é recusado. | Implementado |
| RF20 Essencial | Consultar e editar usuários: listar nome, e-mail, perfil, situação e último acesso; alterar nome, e-mail e perfil. | Implementado |
| RF21 Essencial | Ativar e desativar contas e redefinir a senha de outro usuário. Desativar ou redefinir encerra as sessões abertas do usuário afetado. | Implementado |
| RF22 Importante | Alterar a própria senha mediante a senha atual. As demais sessões do usuário são encerradas e a sessão corrente é mantida. | Implementado |

**Texto explicativo a acrescentar após a tabela.** A área administrativa é uma tela própria (`/admin/usuarios`) exibida apenas a administradores, mas a restrição efetiva está no backend: qualquer requisição direta às rotas `/api/usuarios` feita por outro perfil recebe HTTP 403. Não há exclusão de usuários; a desativação preserva o registro e o histórico de último acesso e pode ser revertida. Não há recuperação de senha por e-mail: a pessoa que esquecer a senha solicita a redefinição a um administrador.

## 4.3 Requisitos não funcionais — *atualizar duas linhas e acrescentar quatro*

**Atualizações (critério mantido, situação revista):**

| ID e categoria | Critério de qualidade | Situação |
|---|---|---|
| RNF07 Integridade | Usar chaves, restrições e transações; impedir geração parcial e preservar respostas históricas. | Implementado. Controle de acesso por perfil implementado no backend (RNF13–RNF16); implantação pública ainda não comprovada. |
| RNF10 Implantação | Disponibilizar em nuvem com configuração de acesso, HTTPS e operação definida. | Configuração de acesso implementada; HTTPS (`COOKIE_SECURE`) e operação em nuvem pendentes de implantação comprovada. |

**Novos requisitos:**

| ID e categoria | Critério de qualidade | Situação |
|---|---|---|
| RNF13 Segurança de credenciais | Não armazenar senha em texto puro: usar hash scrypt com sal individual e comparação em tempo constante. Nenhuma resposta da API contém a senha ou seu hash. Senha com 8 a 128 caracteres. | Implementado e testado. |
| RNF14 Segurança de sessão | Token aleatório de 256 bits, guardado no banco somente como SHA-256; cookie `HttpOnly`, `SameSite=Strict`, restrito a `/api` e `Secure` em produção. Escritas exigem `Content-Type: application/json`. Sessão com duração absoluta configurável (padrão 8 h). | Implementado e testado. `Secure` depende de HTTPS no ambiente. |
| RNF15 Autorização no servidor | Toda verificação de acesso é feita no backend, em middleware aplicado antes das rotas; a interface apenas oculta o que o perfil não pode usar. Rotas novas sob `/api` nascem protegidas. | Implementado e testado com requisições diretas. |
| RNF16 Resistência a abuso | Limitar tentativas de login a 5 falhas por e-mail e IP em 15 minutos (HTTP 429); igualar o tempo de resposta para e-mail inexistente e senha errada. | Implementado. Contador em memória do processo; múltiplas instâncias exigem armazenamento compartilhado. |

## 4.4 Regras de negócio — *acrescentar linhas*

| Regra | Definição e consequência |
|---|---|
| RN10 | Todo usuário tem exatamente um perfil: `administrador`, `coordenador` ou `consulta`. Novos cadastros exigem a escolha explícita do perfil. |
| RN11 | Matriz de permissões: **administrador** executa todas as operações, inclusive gerenciar usuários; **coordenador** importa, cadastra, edita, valida, cria temas, consulta prévia e gera gabaritos; **consulta** apenas lê (biblioteca, detalhes, catálogos, histórico e download de CSV). Perfis sem permissão de edição recebem HTTP 403 em qualquer método diferente de leitura. |
| RN12 | Senhas têm no mínimo 8 e no máximo 128 caracteres. A senha inicial é definida pelo administrador e deve ser comunicada ao usuário por canal seguro. |
| RN13 | Após 5 tentativas de login falhas para o mesmo e-mail e IP em 15 minutos, novas tentativas são recusadas até o fim da janela, mesmo com a senha correta. |
| RN14 | A sessão expira após o prazo absoluto configurado (padrão 8 horas). Sessão expirada exige novo login. |
| RN15 | Perfil e situação da conta são verificados a cada requisição. Mudança de perfil vale na requisição seguinte; desativação e redefinição de senha encerram imediatamente as sessões do usuário. |
| RN16 | O administrador não pode desativar a própria conta nem remover o próprio perfil de administrador, e o sistema mantém ao menos um administrador ativo. A verificação ocorre em transação que bloqueia os administradores ativos, impedindo que rebaixamentos simultâneos deixem o sistema sem nenhum. |
| RN17 | O e-mail identifica o usuário e é único, armazenado em minúsculas e sem espaços nas extremidades. Usuários não são excluídos, apenas desativados. |

## 4.5 Casos de uso — *acrescentar*

**Texto a acrescentar ao parágrafo inicial.** Com a autenticação, a operação passa a envolver três perfis de ator humano. O **Administrador** gerencia contas e acumula todas as operações da coordenação. O **Coordenador** corresponde à Coordenação do PRISMA descrita anteriormente. O ator **Consulta** representa quem recebe acesso somente de leitura, como professores voluntários autorizados. Todos os casos de uso anteriores passam a ter como pré-condição o UC05.

**Acréscimos à Figura 1 (fonte PlantUML):**

```plantuml
actor "Administrador" as Admin
actor "Coordenador" as Coord
actor "Consulta" as Leitor
Admin -|> Coord
rectangle "Acesso" {
  usecase "Entrar (login)" as UC05
  usecase "Sair (logout)" as UC05b
  usecase "Alterar a própria senha" as UC07
}
rectangle "Administração" {
  usecase "Gerenciar usuários" as UC06
  usecase "Ativar/desativar conta" as UC06a
  usecase "Redefinir senha de usuário" as UC06b
}
Coord --> UC05
Leitor --> UC05
Leitor --> UC07
Leitor --> (Consultar biblioteca e detalhes)
Leitor --> (Consultar histórico)
Leitor --> (Baixar CSV)
Admin --> UC06
UC06 <.. UC06a : <<extend>>
UC06 <.. UC06b : <<extend>>
```

**Novas linhas na tabela de casos de uso:**

| Caso | Precondição e fluxo principal | Exceções e resultado |
|---|---|---|
| UC05 Autenticar | Conta cadastrada. Informar e-mail e senha; o sistema verifica o hash, cria a sessão e grava o cookie; o menu exibe as operações do perfil. | Credenciais inválidas: mensagem genérica (401). Conta desativada: 403. Excesso de tentativas: 429. Sucesso: abre a página pedida antes do login. |
| UC06 Gerenciar usuários | Sessão de administrador. Listar usuários; cadastrar com perfil e senha inicial; editar nome, e-mail e perfil; ativar/desativar; redefinir senha de outro usuário. | E-mail repetido: 409. Dados inválidos: 400 com motivo. Tentar desativar a si mesmo, remover o próprio perfil ou o último administrador: 400. Outro perfil: 403. |
| UC07 Alterar própria senha | Sessão válida, qualquer perfil. Informar senha atual, nova senha e confirmação. | Confirmação diferente: recusada na tela. Senha atual incorreta ou nova senha curta: 400. Sucesso: outras sessões encerradas, sessão atual mantida. |

## 5.1 Organização e modelo lógico dos dados — *substituir a primeira frase e acrescentar parágrafo*

**Substituir:** "O schema questoes contém nove tabelas: …" por:

> O schema questoes contém onze tabelas: origem, disciplina, tema, dificuldade, questao, metadados, alternativa, gabarito, gabarito_questao, usuario e sessao.

**Acrescentar após o terceiro parágrafo:**

As tabelas usuario e sessao formam um subconjunto independente do banco de questões: não há chave estrangeira entre usuários e questões ou gabaritos, pois a versão atual não registra autoria das alterações. Cada sessão pertence a um usuário e é removida em cascata se o usuário for removido diretamente no banco. Pela aplicação, usuários são apenas desativados (RN17). O token de sessão não é persistido; a coluna token_hash guarda seu resumo SHA-256, de modo que uma leitura indevida da tabela não permite reutilizar sessões.

**Nova figura sugerida (Figura 3a – Usuários e sessões, fonte PlantUML):**

```plantuml
entity usuario {
  * id_usuario : BIGINT <<PK>>
  --
  * nome : VARCHAR(120)
  * email : VARCHAR(254) <<UQ>>
  * senha_hash : VARCHAR(255)
  * perfil : VARCHAR(20)
  * ativo : BOOLEAN
  * dt_criacao : TIMESTAMPTZ
  * dt_atualizacao : TIMESTAMPTZ
  ultimo_acesso : TIMESTAMPTZ
}
entity sessao {
  * id_sessao : BIGINT <<PK>>
  --
  * token_hash : CHAR(64) <<UQ>>
  * id_usuario : BIGINT <<FK>>
  * dt_criacao : TIMESTAMPTZ
  * expira_em : TIMESTAMPTZ
}
usuario ||--o{ sessao
note bottom of usuario : perfil IN (administrador, coordenador, consulta)\nemail em minúsculas; senha somente como hash scrypt
note bottom of sessao : token_hash = SHA-256 do token do cookie\nexclusão em cascata
```

## 5.2 Dicionário de dados — *substituir "três migrações" por "quatro migrações" e acrescentar*

### 5.2.10 Tabela usuario

| Atributo | Tipo | Obrig. | Restrição | Descrição |
|---|---|---|---|---|
| id_usuario | BIGINT | Sim | PK; identity | Identificador do usuário. |
| nome | VARCHAR(120) | Sim | CHECK não vazio | Nome exibido na interface. |
| email | VARCHAR(254) | Sim | UQ; CHECK minúsculo, sem espaços nas extremidades e com @ | Identificador de login. |
| senha_hash | VARCHAR(255) | Sim | — | `scrypt$N$r$p$sal$hash` em base64. Nunca retornado pela API. |
| perfil | VARCHAR(20) | Sim | CHECK administrador, coordenador ou consulta; DEFAULT consulta | Nível de acesso (RN10, RN11). |
| ativo | BOOLEAN | Sim | DEFAULT true | Conta desativada não autentica e perde as sessões. |
| dt_criacao | TIMESTAMPTZ | Sim | DEFAULT now() | Momento do cadastro. |
| dt_atualizacao | TIMESTAMPTZ | Sim | DEFAULT now() | Última alteração de dados, perfil, situação ou senha. |
| ultimo_acesso | TIMESTAMPTZ | Não | — | Momento do último login bem-sucedido. |

### 5.2.11 Tabela sessao

| Atributo | Tipo | Obrig. | Restrição | Descrição |
|---|---|---|---|---|
| id_sessao | BIGINT | Sim | PK; identity | Identificador interno da sessão. |
| token_hash | CHAR(64) | Sim | UQ | SHA-256 hexadecimal do token entregue no cookie. |
| id_usuario | BIGINT | Sim | FK usuario; exclusão em cascata | Dono da sessão. |
| dt_criacao | TIMESTAMPTZ | Sim | DEFAULT now() | Momento do login. |
| expira_em | TIMESTAMPTZ | Sim | — | Fim da validade absoluta (RN14). |

## 5.3 Restrições e índices — *acrescentar linhas à tabela*

| Índice | Uso principal |
|---|---|
| usuario_email_key (UNIQUE) | Unicidade do e-mail e busca no login. |
| sessao_token_hash_key (UNIQUE) | Localização da sessão a cada requisição autenticada. |
| idx_sessao_usuario | Revogação das sessões de um usuário (desativação, troca e redefinição de senha). |
| idx_sessao_expira | Remoção de sessões expiradas, executada a cada novo login. |

## 5.4 Funções, triggers e acesso ao banco — *acrescentar ao último parágrafo*

Os usuários descritos nas Seções 4.4 e 5.2.10 são usuários **da aplicação**, registrados na tabela usuario. Eles não se confundem com papéis (*roles*) do PostgreSQL: a aplicação continua conectada com uma única credencial (`DATABASE_URL`), e a separação entre conta da aplicação e conta de migração permanece uma providência de operação. A autenticação não acrescentou funções nem triggers ao banco; as regras de acesso estão nos serviços e middlewares TypeScript.

## 5.7 Sequência de autenticação — *acrescentar subseção e figura*

A cada requisição protegida, o middleware lê o cookie, calcula o SHA-256 do token e consulta a sessão juntamente com o usuário, exigindo sessão não expirada e conta ativa. O perfil obtido nessa consulta é usado pelos middlewares de autorização. Por isso, alterações de perfil ou de situação valem na requisição seguinte, sem esperar a expiração da sessão.

```plantuml
actor Usuário
participant "Tela" as UI
participant "Middleware\nautenticar/autorizar" as MW
participant "Rotas e serviços" as API
database PostgreSQL
Usuário -> UI : e-mail e senha
UI -> API : POST /api/auth/login
API -> PostgreSQL : SELECT usuario por e-mail
API -> API : verificar scrypt (tempo constante)
alt credenciais inválidas
  API --> UI : 401 (ou 429 após 5 falhas)
else conta desativada
  API --> UI : 403
else válido
  API -> PostgreSQL : INSERT sessao(token_hash, expira_em)
  API --> UI : 200 + Set-Cookie HttpOnly; SameSite=Strict
end
UI -> MW : requisição /api com cookie
MW -> PostgreSQL : sessão válida + usuário ativo?
alt não
  MW --> UI : 401 SESSAO_INVALIDA → tela de login
else perfil sem permissão
  MW --> UI : 403 ACESSO_NEGADO
else permitido
  MW -> API : prossegue com o usuário da sessão
  API --> UI : resposta
end
```

## 6.1 Arquitetura e componentes — *acrescentar parágrafo*

Entre o Express e as rotas foi acrescentada uma camada de middlewares (`backend/src/middleware/auth.ts`). A ordem de montagem em `app.ts` é a garantia de segurança: primeiro a exigência de JSON nas escritas, depois as rotas públicas de autenticação, em seguida a verificação de sessão e o bloqueio de escrita para perfis sem edição, aplicados a todo `/api`; por fim, a restrição de administrador em `/api/usuarios`. No frontend, um contexto React (`AuthContext`) mantém o usuário logado, e o componente `RequerAutenticacao` protege as rotas da interface. O frontend nunca lê o token, que permanece em cookie HttpOnly.

## 6.2 Organização do código e convenções — *acrescentar linhas*

| Caminho ou grupo | Responsabilidade efetiva |
|---|---|
| backend/src/middleware/auth.ts | Leitura do cookie, verificação de sessão, exigência de perfil, bloqueio de escrita e exigência de JSON. |
| backend/src/routes/auth.ts e usuarios.ts | Contratos HTTP de login, logout, sessão, troca de senha e administração de usuários. |
| backend/src/services/auth.ts, usuarios.ts e senhas.ts | Sessões, limite de tentativas, regras de administração (RN16) e hash de senhas/tokens. |
| backend/src/models/usuario.ts e erros.ts | Perfis, matriz de permissões, schemas Zod e erro HTTP com mensagem legível. |
| backend/src/database/criarAdmin.ts | Comando de criação ou recuperação do administrador. |
| backend/src/testes/ambiente.ts | Apoio compartilhado aos testes de integração (PGlite e cliente HTTP). |
| frontend/src/App.tsx e auth/AuthContext.tsx | Layout, menu por perfil, rotas protegidas e estado da sessão. |
| frontend/src/pages/Login, Usuarios e Conta | Telas de login, administração de usuários e troca da própria senha. |

## 6.3 Contratos HTTP e tratamento de erros — *acrescentar rotas e parágrafo*

| Método e rota | Entrada ou consulta | Resultado principal | Acesso |
|---|---|---|---|
| POST /api/auth/login | email e senha. | Usuário, permissões e expiração; grava o cookie `prisma_sessao`. | Público |
| POST /api/auth/logout | Sem corpo. | HTTP 204; remove a sessão e limpa o cookie. Idempotente. | Público |
| GET /api/auth/sessao | Cookie. | Usuário logado, permissões e expiração. | Autenticado |
| PUT /api/auth/senha | senhaAtual e novaSenha. | HTTP 204; encerra as demais sessões. | Autenticado |
| GET /api/usuarios | Sem corpo. | Lista sem senha ou hash. | Administrador |
| GET /api/usuarios/:id | Identificador. | Usuário ou 404. | Administrador |
| POST /api/usuarios | nome, email, perfil e senha. | Usuário criado, HTTP 201. | Administrador |
| PUT /api/usuarios/:id | nome, email, perfil e/ou ativo. | Usuário atualizado. | Administrador |
| PUT /api/usuarios/:id/senha | senha. | HTTP 204; encerra as sessões do usuário. | Administrador |

**Parágrafo a acrescentar.** Todas as rotas anteriores sob `/api` passam a exigir sessão; as de escrita exigem também perfil com permissão de edição. `GET /health` continua público. Os novos códigos de resposta são: **401** para sessão ausente, expirada ou revogada (`codigo: SESSAO_INVALIDA`) e para credenciais inválidas; **403** para perfil sem permissão (`ACESSO_NEGADO`) e conta desativada no login; **409** para e-mail já cadastrado; **415** para escrita sem `Content-Type: application/json`; **429** para excesso de tentativas de login. As respostas de `/api` levam `Cache-Control: no-store`. O CORS deixou de aceitar qualquer origem: o frontend usa a mesma origem (proxy do Vite ou servidor único), e origens adicionais só são aceitas quando declaradas em `CORS_ORIGIN`.

## 6.6 Preparação e execução do sistema — *acrescentar após `npm run migrate`*

A migração `004_usuarios.sql` cria as tabelas de usuários e sessões, mas não cria nenhuma conta, para que não exista senha padrão conhecida no código. O primeiro administrador pode ser definido de duas formas. Na primeira, as variáveis `ADMIN_EMAIL`, `ADMIN_SENHA` e, opcionalmente, `ADMIN_NOME` são informadas no `.env`; ao iniciar, a API cria esse administrador somente se a tabela de usuários estiver vazia, e as variáveis deixam de ter efeito após o primeiro cadastro. Na segunda, usa-se o comando abaixo. A senha é lida da variável `ADMIN_SENHA` ou digitada no terminal sem eco; ela não é aceita como argumento, para não ficar no histórico do shell. O mesmo comando recupera o acesso quando nenhum administrador consegue entrar: reativa a conta informada, concede o perfil de administrador, substitui a senha e encerra as sessões anteriores.

```bash
cd backend
npm run migrate
npm run criar-admin -- --email admin@exemplo.org --nome "Coordenação PRISMA"
# Distribuição compilada: node dist/database/criarAdmin.js --email ... --nome ...
```

Variáveis de ambiente novas (documentadas em `.env.example`): `SESSAO_HORAS` (duração da sessão, padrão 8); `COOKIE_SECURE` (marcar o cookie como `Secure`; obrigatório com HTTPS e ativado automaticamente com `NODE_ENV=production`); `TRUST_PROXY` (número de proxies reversos, para o limite de tentativas identificar o IP do cliente); `CORS_ORIGIN` (origens permitidas quando o frontend estiver em outro domínio).

## 6.7 Telas e navegação implementadas — *acrescentar subseções*

### 6.7.5 Login

A rota `/login` é a única tela acessível sem sessão. O formulário solicita e-mail e senha, desabilita o botão durante o envio e, em caso de falha, mostra a mensagem da API e limpa a senha. Quem acessa uma rota protegida sem sessão é encaminhado ao login e, após autenticar, retorna à página pedida. Se a sessão expirar durante o uso, a tela exibe "Sua sessão expirou ou foi encerrada. Entre novamente."

### 6.7.6 Usuários (área administrativa)

A rota `/admin/usuarios`, acessível pelo menu Usuários apenas para administradores, reúne o formulário de cadastro e edição e a tabela de usuários (nome, e-mail, perfil, situação, último acesso e ações). Cada perfil é apresentado com a descrição do que permite. As ações Desativar/Ativar e Redefinir senha não aparecem na linha do próprio administrador, e o seletor de perfil fica bloqueado ao editar a própria conta, em coerência com a RN16. Um não administrador que digite o endereço recebe "Acesso restrito a administradores." e a lista não é solicitada à API.

### 6.7.7 Minha conta

A rota `/conta`, acessível pelo nome do usuário no topo, mostra nome, e-mail e perfil e permite alterar a própria senha com senha atual, nova senha e confirmação. O cabeçalho apresenta também o comando Sair.

### 6.7.8 Adaptação das telas existentes ao perfil

Para o perfil `consulta`: a Biblioteca oculta a importação e o cadastro manual, e o link de cada questão passa a se chamar Detalhes; a Revisão exibe o formulário desabilitado, sem Salvar, Salvar e validar, Criar tema ou acréscimo de alternativas; a rota de nova questão informa que o perfil permite apenas consulta; a tela de gabaritos, chamada Gabaritos no menu, mostra somente o histórico com os downloads. Para `coordenador` e `administrador`, as três telas permanecem como descritas nas Seções 6.7.1 a 6.7.3.

**Linhas a acrescentar na tabela 6.7.4:**

| Tela ou operação | Requisitos | Correspondência e verificação |
|---|---|---|
| Login e Sair | RF16, RF17, RF18 | Entrar, redirecionar, avisar sessão expirada e encerrar sessão. Testes de interface e de API. |
| Usuários | RF19, RF20, RF21 | Cadastrar, listar, editar, ativar/desativar e redefinir senha; bloqueio para não administradores. |
| Minha conta | RF22 | Trocar a própria senha com confirmação. |
| Telas existentes por perfil | RN11 | Ocultação de controles para consulta; bloqueio efetivo verificado nas rotas. |

## 6.8 Estratégia de testes e resultados — *atualizar a tabela e acrescentar parágrafo*

| Verificação | Resultado registrado em 01/12/2026 | Limite da evidência |
|---|---|---|
| Suíte backend | 63 testes aprovados (44 anteriores, agora executados com sessão de coordenador, e 19 de autenticação e autorização). | Casos automatizados com PGlite; não abrangem todo ambiente de produção. |
| Suíte frontend | 42 testes aprovados: 20 das telas existentes (4 novos, de perfil consulta), 15 de login, navegação, administração e conta, 5 do cliente HTTP (1 novo) e 2 do componente de conteúdo. | Componentes e cliente HTTP em ambiente simulado. |
| Build e tipos | Compilações aprovadas nas duas aplicações. | Compilar não comprova o fluxo operacional completo. |
| Cobertura de linhas | 91,64% backend; 94,68% frontend. | O script de linha de comando `criarAdmin.ts`, como `migrate.ts` e `server.ts`, não é instrumentado; foi exercitado no ensaio abaixo. |
| Ensaio de autenticação com PostgreSQL 16 | Migrações aplicadas duas vezes; `criar-admin` recusou senha curta e criou o administrador; 21 requisições reais (login, perfis, 401/403, desativação, logout) com o resultado esperado; senhas confirmadas como hash scrypt no banco. | Cluster local descartável; não é homologação do PRISMA nem teste em navegador. |
| Teste de mutação da autorização | Com os middlewares de perfil removidos, 3 testes de autorização falham. | Confirma que os testes detectam a ausência da proteção; não substitui revisão de segurança. |

**Parágrafo a acrescentar.** Os testes de autorização simulam requisições diretas à API, sem passar pela interface: o perfil consulta tenta criar e editar questões, validar, criar tema, consultar prévia, gerar gabarito e importar prova; o coordenador tenta listar, criar e promover usuários e redefinir a senha do administrador. Todas as tentativas recebem 403 e o banco é conferido para garantir que nada foi gravado. Também são verificados token forjado, sessão expirada, logout, limite de tentativas, mensagem idêntica para e-mail inexistente e senha errada, revogação de sessões após desativação e troca de senha, e a proteção contra rebaixamentos cruzados de administradores. O ensaio em navegador real das novas telas não foi executado nesta atualização e deve integrar a homologação.

## 6.9 Implantação e aceite operacional — *substituir a última frase do primeiro parágrafo e acrescentar itens ao aceite*

**Substituir** "A política CORS e a ausência de autenticação precisam ser revistas antes de expor endpoints de escrita à Internet." por:

> A autenticação e a autorização por perfil estão implementadas. Antes de expor a aplicação à Internet, o ambiente deve servir frontend e API por HTTPS, com `COOKIE_SECURE=true` ou `NODE_ENV=production`, configurar `TRUST_PROXY` conforme o proxy reverso e manter o CORS restrito (`CORS_ORIGIN` vazio quando frontend e API compartilham a origem).

**Acrescentar ao segundo parágrafo:** O aceite operacional deve incluir a criação do primeiro administrador no ambiente de destino, o cadastro de um usuário de cada perfil, a confirmação de que o perfil consulta não altera dados, a desativação de uma conta com sessão aberta e a troca de senha.

## 7.1 Resultados alcançados — *acrescentar parágrafo*

A versão passou a controlar quem acessa o sistema e o que cada pessoa pode fazer. As senhas são armazenadas apenas como hash, as sessões podem ser revogadas imediatamente e a autorização é aplicada no backend, de modo que ocultar um botão na interface não é a única barreira. Os testes cobrem tentativas de acesso não autorizado por requisição direta e confirmam que as funcionalidades anteriores continuam operando com o perfil de coordenação.

## 7.2 Limitações e continuidade — *substituir o primeiro parágrafo*

Permanecem como limitações a ausência de rascunho persistente de seleção, a implantação pública não comprovada e a falta de política automatizada de backup em produção. Na autenticação, o limite de tentativas é mantido na memória do processo e reinicia com ele; não há recuperação de senha por e-mail, segundo fator de autenticação, expiração por inatividade nem registro de auditoria de quem alterou cada questão ou usuário; e um link de CSV aberto depois da expiração da sessão mostra a resposta de erro da API em vez de redirecionar ao login. A classificação importada continua dependendo de revisão; as imagens permanecem vinculadas à disponibilidade da fonte; e dados legados cuja resposta original já foi sobrescrita não podem ser reconstruídos sem evidência adicional. A API externa pode apresentar totais inconsistentes, situação que o sistema informa, mas não consegue corrigir na origem.

**Acrescentar ao segundo parágrafo:** Entre as evoluções de acesso, podem ser avaliados o registro de auditoria (autor e momento de cada alteração), a expiração por inatividade e um armazenamento compartilhado para o limite de tentativas quando houver mais de uma instância.

## 8 Bibliografia — *acrescentar*

OWASP FOUNDATION. Password Storage Cheat Sheet. Disponível em: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html. Acesso em: 1 dez. 2026.

OWASP FOUNDATION. Session Management Cheat Sheet. Disponível em: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html. Acesso em: 1 dez. 2026.

NODE.JS. Crypto: crypto.scrypt. Disponível em: https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback. Acesso em: 1 dez. 2026.
