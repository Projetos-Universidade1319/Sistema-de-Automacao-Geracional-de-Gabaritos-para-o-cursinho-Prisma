-- Autenticação e controle de acesso (RF16–RF22, RN10–RN17).
SET search_path TO questoes;

-- Usuários da aplicação. A senha é armazenada somente como hash scrypt com sal (RNF13).
CREATE TABLE IF NOT EXISTS usuario (
  id_usuario     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome           VARCHAR(120) NOT NULL CHECK (length(btrim(nome)) > 0),
  email          VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND position('@' IN email) > 1),
  senha_hash     VARCHAR(255) NOT NULL,
  perfil         VARCHAR(20) NOT NULL DEFAULT 'consulta'
                 CHECK (perfil IN ('administrador', 'coordenador', 'consulta')),
  ativo          BOOLEAN NOT NULL DEFAULT true,
  dt_criacao     TIMESTAMPTZ NOT NULL DEFAULT now(),
  dt_atualizacao TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_acesso  TIMESTAMPTZ
);

-- Sessões de login. O token entregue ao navegador nunca é gravado; só o seu SHA-256.
CREATE TABLE IF NOT EXISTS sessao (
  id_sessao  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash CHAR(64) NOT NULL UNIQUE,
  id_usuario BIGINT NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  dt_criacao TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_em  TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessao_usuario ON sessao (id_usuario);
CREATE INDEX IF NOT EXISTS idx_sessao_expira ON sessao (expira_em);
