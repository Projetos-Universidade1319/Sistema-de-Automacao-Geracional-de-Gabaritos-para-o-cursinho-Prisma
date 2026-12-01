import { Router } from 'express';
import * as auth from '../services/auth.js';
import { autenticar, gravarCookie, lerToken, limparCookie } from '../middleware/auth.js';
import { validarEntrada } from '../models/erros.js';
import { loginSchema, PERMISSOES, trocaSenhaSchema } from '../models/usuario.js';

export const authRouter = Router();

const resposta = (usuario: auth.UsuarioSessao, expiraEm: Date) =>
  ({ usuario: { ...usuario, permissoes: PERMISSOES[usuario.perfil] }, expiraEm });

authRouter.post('/login', async (req, res) => {
  const { email, senha } = validarEntrada(loginSchema, req.body);
  const s = await auth.login(email, senha, req.ip ?? '');
  gravarCookie(res, s.token, s.expiraEm);
  res.json(resposta(s.usuario, s.expiraEm));
});

// Idempotente: encerra a sessão se existir e sempre limpa o cookie.
authRouter.post('/logout', async (req, res) => {
  const token = lerToken(req);
  if (token) await auth.logout(token);
  limparCookie(res);
  res.status(204).end();
});

authRouter.get('/sessao', autenticar, (_req, res) => {
  res.json(resposta(res.locals.usuario!, res.locals.expiraEm!));
});

authRouter.put('/senha', autenticar, async (req, res) => {
  const { senhaAtual, novaSenha } = validarEntrada(trocaSenhaSchema, req.body);
  await auth.alterarSenha(res.locals.usuario!.id, senhaAtual, novaSenha, res.locals.token!);
  res.status(204).end();
});
