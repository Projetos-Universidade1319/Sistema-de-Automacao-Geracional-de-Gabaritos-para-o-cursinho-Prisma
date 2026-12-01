import { pool } from '../database/db.js';
import { ErroHttp } from '../models/erros.js';
import { numeroId } from '../models/ids.js';
import type { Perfil } from '../models/usuario.js';
import { hashSenha, hashToken, novoToken, verificarSenha } from './senhas.js';

export interface UsuarioSessao { id: number; nome: string; email: string; perfil: Perfil }

/** RN14: duração absoluta da sessão; configurável por SESSAO_HORAS (padrão 8 h). */
export function duracaoSessaoMs() {
  const horas = Number(process.env.SESSAO_HORAS ?? 8);
  return (Number.isFinite(horas) && horas > 0 ? horas : 8) * 3600_000;
}

// RN13: limite de tentativas falhas por e-mail e IP. Estado em memória do processo, como a fila do enem.dev.
const MAX_FALHAS = 5;
const JANELA_MS = 15 * 60_000;
const falhas = new Map<string, { quantidade: number; inicio: number }>();
export function limparTentativas() { falhas.clear(); }

function bloqueado(chave: string) {
  const f = falhas.get(chave);
  if (f && Date.now() - f.inicio > JANELA_MS) { falhas.delete(chave); return false; }
  return !!f && f.quantidade >= MAX_FALHAS;
}
function registrarFalha(chave: string) {
  const f = falhas.get(chave);
  if (!f || Date.now() - f.inicio > JANELA_MS) falhas.set(chave, { quantidade: 1, inicio: Date.now() });
  else f.quantidade++;
}

// Hash fictício: e-mails inexistentes custam o mesmo tempo que senhas erradas (evita enumeração de contas).
let hashFicticio: Promise<string> | undefined;
const obterHashFicticio = () => (hashFicticio ??= hashSenha('senha-ficticia-para-tempo-constante'));

const CREDENCIAIS_INVALIDAS = 'E-mail ou senha inválidos';

export async function login(email: string, senha: string, ip: string) {
  const chave = `${email}|${ip}`;
  if (bloqueado(chave))
    throw new ErroHttp(429, 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.', 'MUITAS_TENTATIVAS');
  const u = (await pool.query(
    'SELECT id_usuario, nome, email, perfil, ativo, senha_hash FROM usuario WHERE email = $1', [email])).rows[0];
  const ok = await verificarSenha(senha, u?.senha_hash ?? await obterHashFicticio());
  if (!u || !ok) {
    registrarFalha(chave);
    throw new ErroHttp(401, CREDENCIAIS_INVALIDAS, 'CREDENCIAIS_INVALIDAS');
  }
  // Só quem conhece a senha correta descobre que a conta está desativada.
  if (!u.ativo) throw new ErroHttp(403, 'Conta desativada. Procure um administrador.', 'CONTA_DESATIVADA');
  falhas.delete(chave);

  const token = novoToken();
  const expiraEm = new Date(Date.now() + duracaoSessaoMs());
  await pool.query('DELETE FROM sessao WHERE expira_em <= now()');
  await pool.query('INSERT INTO sessao (token_hash, id_usuario, expira_em) VALUES ($1, $2, $3)',
    [hashToken(token), u.id_usuario, expiraEm]);
  await pool.query('UPDATE usuario SET ultimo_acesso = now() WHERE id_usuario = $1', [u.id_usuario]);
  const usuario: UsuarioSessao = { id: numeroId(u.id_usuario), nome: u.nome, email: u.email, perfil: u.perfil };
  return { token, expiraEm, usuario };
}

/** Sessão válida somente se não expirou e o usuário continua ativo; o perfil é lido a cada requisição (RN15). */
export async function validarSessao(token: string) {
  const r = (await pool.query(
    `SELECT u.id_usuario, u.nome, u.email, u.perfil, s.expira_em
     FROM sessao s JOIN usuario u ON u.id_usuario = s.id_usuario
     WHERE s.token_hash = $1 AND s.expira_em > now() AND u.ativo`, [hashToken(token)])).rows[0];
  if (!r) return null;
  const usuario: UsuarioSessao = { id: numeroId(r.id_usuario), nome: r.nome, email: r.email, perfil: r.perfil };
  return { usuario, expiraEm: new Date(r.expira_em) };
}

export async function logout(token: string) {
  await pool.query('DELETE FROM sessao WHERE token_hash = $1', [hashToken(token)]);
}

/** Troca de senha pelo próprio usuário: exige a senha atual e encerra as demais sessões. */
export async function alterarSenha(idUsuario: number, senhaAtual: string, novaSenha: string, tokenAtual: string) {
  const u = (await pool.query('SELECT senha_hash FROM usuario WHERE id_usuario = $1', [idUsuario])).rows[0];
  if (!u || !(await verificarSenha(senhaAtual, u.senha_hash)))
    throw new ErroHttp(400, 'Senha atual incorreta', 'SENHA_ATUAL_INCORRETA');
  await pool.query('UPDATE usuario SET senha_hash = $2, dt_atualizacao = now() WHERE id_usuario = $1',
    [idUsuario, await hashSenha(novaSenha)]);
  await pool.query('DELETE FROM sessao WHERE id_usuario = $1 AND token_hash <> $2', [idUsuario, hashToken(tokenAtual)]);
}
