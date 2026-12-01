import type { PoolClient } from 'pg';
import { pool } from '../database/db.js';
import { ErroHttp } from '../models/erros.js';
import { numeroId } from '../models/ids.js';
import { usuarioNovoSchema, type UsuarioEdicao, type UsuarioNovo, type UsuarioPublico } from '../models/usuario.js';
import { hashSenha } from './senhas.js';
import { transacao } from './questoes.js';

// senha_hash nunca é selecionado aqui: não sai do banco pela API (RNF13).
const SELECT_PUBLICO = `SELECT id_usuario AS id, nome, email, perfil, ativo,
  dt_criacao AS "dtCriacao", ultimo_acesso AS "ultimoAcesso" FROM usuario`;

const publico = (u: Record<string, unknown>) => ({ ...u, id: numeroId(u.id as string) }) as UsuarioPublico;

function emailDuplicado(e: unknown): never {
  if ((e as { code?: string }).code === '23505') throw new ErroHttp(409, 'Já existe um usuário com este e-mail', 'EMAIL_DUPLICADO');
  throw e;
}

export async function listar() {
  return (await pool.query(`${SELECT_PUBLICO} ORDER BY nome, id_usuario`)).rows.map(publico);
}

export async function obter(id: number, c: Pick<PoolClient, 'query'> = pool) {
  const u = (await c.query(`${SELECT_PUBLICO} WHERE id_usuario = $1`, [id])).rows[0];
  return u ? publico(u) : null;
}

export async function criar(u: UsuarioNovo) {
  const r = await pool.query(
    `INSERT INTO usuario (nome, email, perfil, senha_hash) VALUES ($1, $2, $3, $4) RETURNING id_usuario`,
    [u.nome, u.email, u.perfil, await hashSenha(u.senha)]).catch(emailDuplicado);
  return (await obter(numeroId(r.rows[0].id_usuario)))!;
}

/**
 * RN16: o administrador não remove o próprio acesso e o sistema mantém ao menos um administrador ativo.
 * Os administradores ativos são bloqueados na transação para que duas alterações simultâneas não
 * deixem o sistema sem nenhum.
 */
export async function atualizar(id: number, dados: UsuarioEdicao, idSolicitante: number) {
  return transacao(async (c) => {
    const admins = (await c.query(
      `SELECT id_usuario FROM usuario WHERE perfil = 'administrador' AND ativo ORDER BY id_usuario FOR UPDATE`)).rows
      .map(r => numeroId(r.id_usuario));
    const atual = await obter(id, c);
    if (!atual) return null;
    const perdeAdmin = admins.includes(id) && (dados.ativo === false || (dados.perfil && dados.perfil !== 'administrador'));
    if (perdeAdmin && id === idSolicitante)
      throw new ErroHttp(400, 'Você não pode desativar a própria conta nem remover o próprio perfil de administrador', 'AUTOPROTECAO');
    if (perdeAdmin && admins.length <= 1)
      throw new ErroHttp(400, 'É necessário manter ao menos um administrador ativo', 'ULTIMO_ADMIN');

    await c.query(
      `UPDATE usuario SET nome = COALESCE($2, nome), email = COALESCE($3, email), perfil = COALESCE($4, perfil),
       ativo = COALESCE($5, ativo), dt_atualizacao = now() WHERE id_usuario = $1`,
      [id, dados.nome ?? null, dados.email ?? null, dados.perfil ?? null, dados.ativo ?? null]).catch(emailDuplicado);
    // RN15: desativar revoga as sessões imediatamente.
    if (dados.ativo === false) await c.query('DELETE FROM sessao WHERE id_usuario = $1', [id]);
    return obter(id, c);
  });
}

/** Redefinição de senha por um administrador: encerra todas as sessões do usuário. */
export async function redefinirSenha(id: number, senha: string, idSolicitante: number) {
  if (id === idSolicitante)
    throw new ErroHttp(400, 'Para alterar a sua própria senha, use "Minha conta"', 'AUTOPROTECAO');
  const hash = await hashSenha(senha);
  return transacao(async (c) => {
    const r = await c.query('UPDATE usuario SET senha_hash = $2, dt_atualizacao = now() WHERE id_usuario = $1', [id, hash]);
    if (!r.rowCount) return false;
    await c.query('DELETE FROM sessao WHERE id_usuario = $1', [id]);
    return true;
  });
}

/**
 * Administrador inicial: se a tabela de usuários estiver vazia e ADMIN_EMAIL/ADMIN_SENHA estiverem
 * definidos no ambiente, cria esse administrador na inicialização da API. Nunca altera usuários
 * existentes; depois do primeiro cadastro, as variáveis deixam de ter efeito.
 */
export async function criarAdministradorInicial(env: NodeJS.ProcessEnv = process.env) {
  if (!env.ADMIN_EMAIL || !env.ADMIN_SENHA) return null;
  if ((await pool.query('SELECT EXISTS (SELECT 1 FROM usuario) AS existe')).rows[0].existe) return null;
  const { nome, email, senha } = usuarioNovoSchema.omit({ perfil: true }).parse(
    { nome: env.ADMIN_NOME ?? 'Administrador', email: env.ADMIN_EMAIL, senha: env.ADMIN_SENHA });
  const r = await pool.query(
    `INSERT INTO usuario (nome, email, perfil, senha_hash) VALUES ($1, $2, 'administrador', $3)
     ON CONFLICT (email) DO NOTHING RETURNING id_usuario`, [nome, email, await hashSenha(senha)]);
  return r.rows[0] ? (await obter(numeroId(r.rows[0].id_usuario)))! : null;
}

/** Cria ou recupera um administrador (script criar-admin). Reativa a conta e substitui a senha. */
export async function garantirAdministrador(nome: string, email: string, senha: string) {
  const hash = await hashSenha(senha);
  const r = await pool.query(
    `INSERT INTO usuario (nome, email, perfil, senha_hash) VALUES ($1, $2, 'administrador', $3)
     ON CONFLICT (email) DO UPDATE SET perfil = 'administrador', ativo = true, senha_hash = EXCLUDED.senha_hash,
       dt_atualizacao = now()
     RETURNING id_usuario`, [nome, email, hash]);
  const id = numeroId(r.rows[0].id_usuario);
  await pool.query('DELETE FROM sessao WHERE id_usuario = $1', [id]);
  return (await obter(id))!;
}
