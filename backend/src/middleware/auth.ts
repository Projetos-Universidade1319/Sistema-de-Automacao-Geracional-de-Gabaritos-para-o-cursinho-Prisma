import type { Request, RequestHandler, Response } from 'express';
import { validarSessao, type UsuarioSessao } from '../services/auth.js';
import { PERMISSOES, type Perfil } from '../models/usuario.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals { usuario?: UsuarioSessao; token?: string; expiraEm?: Date }
  }
}

export const COOKIE_SESSAO = 'prisma_sessao';
const METODOS_LEITURA = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Lê o cookie de sessão sem depender de cookie-parser. */
export function lerToken(req: Request) {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [nome, ...valor] = parte.trim().split('=');
    if (nome === COOKIE_SESSAO) return decodeURIComponent(valor.join('='));
  }
  return undefined;
}

/** RNF14: HttpOnly impede leitura por scripts; SameSite=Strict impede envio em requisições de outros sites. */
function opcoesCookie() {
  return { httpOnly: true, sameSite: 'strict' as const, path: '/api',
    secure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production' };
}
export function gravarCookie(res: Response, token: string, expiraEm: Date) {
  res.cookie(COOKIE_SESSAO, token, { ...opcoesCookie(), expires: expiraEm });
}
export function limparCookie(res: Response) { res.clearCookie(COOKIE_SESSAO, opcoesCookie()); }

/** Exige sessão válida (RF17). Respostas 401 trazem código para a interface redirecionar ao login. */
export const autenticar: RequestHandler = async (req, res, next) => {
  const token = lerToken(req);
  const sessao = token ? await validarSessao(token) : null;
  if (!sessao) {
    if (token) limparCookie(res);
    return void res.status(401).json({ erro: 'Sessão expirada ou inválida. Entre novamente.', codigo: 'SESSAO_INVALIDA' });
  }
  res.locals.usuario = sessao.usuario;
  res.locals.token = token;
  res.locals.expiraEm = sessao.expiraEm;
  next();
};

const negar = (res: Response, erro: string) => void res.status(403).json({ erro, codigo: 'ACESSO_NEGADO' });

/** Restringe a rota aos perfis informados (RN11). Deve ser usado após autenticar. */
export function exigirPerfil(...perfis: Perfil[]): RequestHandler {
  return (_req, res, next) => {
    const u = res.locals.usuario;
    if (!u || !perfis.includes(u.perfil)) return negar(res, 'Acesso negado: operação restrita a administradores');
    next();
  };
}

/** RN11: perfis sem permissão de edição só executam métodos de leitura, inclusive em rotas futuras. */
export const bloquearEscritaSemPermissao: RequestHandler = (req, res, next) => {
  const u = res.locals.usuario;
  if (u && !PERMISSOES[u.perfil].editar && !METODOS_LEITURA.has(req.method))
    return negar(res, 'Acesso negado: seu perfil permite apenas consulta');
  next();
};

/**
 * Requisições de escrita precisam declarar JSON. Formulários HTML de outros sites não conseguem
 * enviar esse tipo sem preflight, o que complementa o SameSite contra CSRF.
 */
export const exigirJson: RequestHandler = (req, res, next) => {
  if (!METODOS_LEITURA.has(req.method) && !req.headers['content-type']?.toLowerCase().startsWith('application/json'))
    return void res.status(415).json({ erro: 'Envie os dados como application/json' });
  next();
};
