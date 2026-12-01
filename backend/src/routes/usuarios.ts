import { Router } from 'express';
import { z } from 'zod';
import * as svc from '../services/usuarios.js';
import { validarEntrada } from '../models/erros.js';
import { senhaSchema, usuarioEdicaoSchema, usuarioNovoSchema } from '../models/usuario.js';

/** Gerenciamento de usuários (RF19–RF21). Montado em app.ts somente para administradores. */
export const usuariosRouter = Router();
const idParam = z.coerce.number().int().positive();
const naoEncontrado = { erro: 'Usuário não encontrado' };

usuariosRouter.get('/', async (_req, res) => res.json(await svc.listar()));

usuariosRouter.get('/:id', async (req, res) => {
  const u = await svc.obter(idParam.parse(req.params.id));
  u ? res.json(u) : res.status(404).json(naoEncontrado);
});

usuariosRouter.post('/', async (req, res) => {
  res.status(201).json(await svc.criar(validarEntrada(usuarioNovoSchema, req.body)));
});

usuariosRouter.put('/:id', async (req, res) => {
  const u = await svc.atualizar(idParam.parse(req.params.id), validarEntrada(usuarioEdicaoSchema, req.body),
    res.locals.usuario!.id);
  u ? res.json(u) : res.status(404).json(naoEncontrado);
});

usuariosRouter.put('/:id/senha', async (req, res) => {
  const { senha } = validarEntrada(z.object({ senha: senhaSchema }), req.body);
  const ok = await svc.redefinirSenha(idParam.parse(req.params.id), senha, res.locals.usuario!.id);
  ok ? res.status(204).end() : res.status(404).json(naoEncontrado);
});
