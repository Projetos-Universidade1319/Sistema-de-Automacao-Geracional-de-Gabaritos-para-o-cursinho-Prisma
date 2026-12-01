import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { PGlite } from '@electric-sql/pglite';

const estado = vi.hoisted(() => ({ db: null as unknown as PGlite }));
vi.mock('./database/db.js', async () =>
  ({ pool: (await import('./testes/ambiente.js')).poolFalso(() => estado.db) }));
import { createApp } from './app.js';
import * as usuarios from './services/usuarios.js';
import { limparTentativas } from './services/auth.js';
import { hashToken } from './services/senhas.js';
import { cliente, encerrarServidor, entrar, iniciarServidor, novoBanco, type Resposta } from './testes/ambiente.js';

let server: Server;
let url: string;
let req: ReturnType<typeof cliente>;
let admin: { id: number; cookie: string };
let coord: { id: number; cookie: string };
let leitor: { id: number; cookie: string };

async function novoUsuario(email: string, perfil: 'administrador' | 'coordenador' | 'consulta', senha = 'senha-forte-1') {
  const u = await usuarios.criar({ nome: email.split('@')[0], email, perfil, senha });
  return { id: u.id, cookie: await entrar(url, email, senha) };
}
const loginBruto = (email: string, senha: string) => req('/api/auth/login', 'POST', { email, senha });

beforeAll(async () => {
  estado.db = await novoBanco();
  ({ server, url } = await iniciarServidor(createApp()));
  req = cliente(url);
  await usuarios.garantirAdministrador('Admin', 'admin@teste.org', 'senha-admin-1');
  admin = { id: (await usuarios.listar())[0].id, cookie: await entrar(url, 'admin@teste.org', 'senha-admin-1') };
  coord = await novoUsuario('coord@teste.org', 'coordenador');
  leitor = await novoUsuario('leitor@teste.org', 'consulta');
}, 30000);
afterAll(async () => { await encerrarServidor(server); await estado.db?.close(); });
beforeEach(() => limparTentativas());

describe('Autenticação', { concurrent: false }, () => {
  it('rotas da API exigem sessão; health continua público', async () => {
    expect((await req('/health')).status).toBe(200);
    const rotas: [string, string][] = [['/api/questoes', 'GET'], ['/api/questoes/1', 'GET'], ['/api/questoes', 'POST'],
      ['/api/disciplinas', 'GET'], ['/api/temas', 'POST'], ['/api/gabaritos', 'GET'], ['/api/gabaritos', 'POST'],
      ['/api/gabaritos/1/csv', 'GET'], ['/api/gabaritos/previa', 'POST'], ['/api/importacao/enem', 'POST'],
      ['/api/usuarios', 'GET'], ['/api/usuarios', 'POST'], ['/api/auth/sessao', 'GET'], ['/api/auth/senha', 'PUT']];
    for (const [rota, metodo] of rotas) {
      const r = await req(rota, metodo, metodo === 'GET' ? undefined : {});
      expect(r.status, `${metodo} ${rota}`).toBe(401);
      expect(r.body.codigo).toBe('SESSAO_INVALIDA');
    }
  });

  it('login válido grava cookie HttpOnly/SameSite=Strict e não expõe a senha', async () => {
    const r = await loginBruto('  ADMIN@teste.org ', 'senha-admin-1');
    expect(r.status).toBe(200);
    const cookie = r.headers.get('set-cookie')!;
    expect(cookie).toMatch(/^prisma_sessao=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api/);
    expect(r.body.usuario).toMatchObject({ email: 'admin@teste.org', perfil: 'administrador',
      permissoes: { editar: true, administrar: true } });
    expect(JSON.stringify(r.body)).not.toMatch(/senha|hash/i);
    const sessao = await req('/api/auth/sessao', 'GET', undefined, cookie.split(';')[0]);
    expect(sessao.body.usuario.id).toBe(admin.id);
  });

  it('senha e token são armazenados somente como hash', async () => {
    const u = (await estado.db.query<{ senha_hash: string }>("SELECT senha_hash FROM usuario WHERE email='admin@teste.org'")).rows[0];
    expect(u.senha_hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(u.senha_hash).not.toContain('senha-admin-1');
    const token = decodeURIComponent(admin.cookie.split('=')[1]);
    const s = await estado.db.query('SELECT 1 FROM sessao WHERE token_hash = $1', [hashToken(token)]);
    expect(s.rows).toHaveLength(1);
    expect((await estado.db.query('SELECT 1 FROM sessao WHERE token_hash = $1', [token])).rows).toHaveLength(0);
  });

  it('credenciais inválidas recebem a mesma mensagem para e-mail inexistente e senha errada', async () => {
    const errada = await loginBruto('admin@teste.org', 'senha-errada');
    const inexistente = await loginBruto('ninguem@teste.org', 'senha-errada');
    expect(errada.status).toBe(401); expect(inexistente.status).toBe(401);
    expect(errada.body.erro).toBe('E-mail ou senha inválidos');
    expect(inexistente.body).toEqual(errada.body);
    expect(errada.headers.get('set-cookie')).toBeNull();
    expect((await loginBruto('', '')).status).toBe(400);
    expect((await req('/api/auth/login', 'POST', { email: 'x' })).status).toBe(400);
  });

  it('bloqueia após 5 tentativas falhas, mesmo com a senha correta em seguida', async () => {
    for (let i = 0; i < 5; i++) expect((await loginBruto('coord@teste.org', 'errada')).status).toBe(401);
    const r = await loginBruto('coord@teste.org', 'senha-forte-1');
    expect(r.status).toBe(429);
    expect(r.body.codigo).toBe('MUITAS_TENTATIVAS');
    limparTentativas();
    expect((await loginBruto('coord@teste.org', 'senha-forte-1')).status).toBe(200);
  });

  it('token forjado e sessão expirada são rejeitados e o cookie é limpo', async () => {
    const forjado = await req('/api/questoes', 'GET', undefined, 'prisma_sessao=token-inventado');
    expect(forjado.status).toBe(401);
    expect(forjado.headers.get('set-cookie')).toMatch(/prisma_sessao=;/);
    const s = await novoUsuario('expira@teste.org', 'coordenador');
    await estado.db.query("UPDATE sessao SET expira_em = now() - interval '1 minute' WHERE id_usuario = $1", [s.id]);
    const r = await req('/api/questoes', 'GET', undefined, s.cookie);
    expect(r.status).toBe(401);
    expect(r.body.erro).toMatch(/Sessão expirada/);
  });

  it('logout encerra a sessão no servidor e é idempotente', async () => {
    const cookie = await entrar(url, 'coord@teste.org', 'senha-forte-1');
    expect((await req('/api/questoes', 'GET', undefined, cookie)).status).toBe(200);
    const r = await req('/api/auth/logout', 'POST', undefined, cookie);
    expect(r.status).toBe(204);
    expect(r.headers.get('set-cookie')).toMatch(/prisma_sessao=;/);
    expect((await req('/api/questoes', 'GET', undefined, cookie)).status).toBe(401);
    expect((await req('/api/auth/logout', 'POST')).status).toBe(204);
  });

  it('escrita sem application/json é recusada (proteção complementar contra CSRF)', async () => {
    const r = await req('/api/questoes', 'POST', { enunciado: 'x' }, coord.cookie, 'text/plain');
    expect(r.status).toBe(415);
    const form = await req('/api/usuarios', 'POST', {}, admin.cookie, 'application/x-www-form-urlencoded');
    expect(form.status).toBe(415);
  });

  it('usuário altera a própria senha; demais sessões são encerradas e a atual continua', async () => {
    const outra = await entrar(url, 'leitor@teste.org', 'senha-forte-1');
    expect((await req('/api/auth/senha', 'PUT', { senhaAtual: 'errada', novaSenha: 'nova-senha-1' }, leitor.cookie)).status).toBe(400);
    const curta = await req('/api/auth/senha', 'PUT', { senhaAtual: 'senha-forte-1', novaSenha: '123' }, leitor.cookie);
    expect(curta.body.erro).toBe('A senha deve ter ao menos 8 caracteres');
    expect((await req('/api/auth/senha', 'PUT', { senhaAtual: 'senha-forte-1', novaSenha: 'nova-senha-1' }, leitor.cookie)).status).toBe(204);
    expect((await req('/api/questoes', 'GET', undefined, leitor.cookie)).status).toBe(200);
    expect((await req('/api/questoes', 'GET', undefined, outra)).status).toBe(401);
    expect((await loginBruto('leitor@teste.org', 'senha-forte-1')).status).toBe(401);
    expect((await loginBruto('leitor@teste.org', 'nova-senha-1')).status).toBe(200);
  });
});

describe('Autorização por perfil (requisições diretas à API)', { concurrent: false }, () => {
  it('perfil consulta lê biblioteca, catálogos e histórico, mas não executa escrita', async () => {
    for (const rota of ['/api/questoes', '/api/disciplinas', '/api/temas', '/api/dificuldades', '/api/gabaritos', '/api/questoes/duplicadas'])
      expect((await req(rota, 'GET', undefined, leitor.cookie)).status, rota).toBe(200);
    const escritas: [string, string, unknown][] = [
      ['/api/questoes', 'POST', { enunciado: 'Tentativa' }], ['/api/questoes/1', 'PUT', { enunciado: 'x' }],
      ['/api/questoes/1/validar', 'POST', {}], ['/api/temas', 'POST', { idDisciplina: 1, nome: 'X' }],
      ['/api/gabaritos', 'POST', { questoes: [1] }], ['/api/gabaritos/previa', 'POST', { questoes: [1] }],
      ['/api/importacao/enem', 'POST', { ano: 2023 }]];
    for (const [rota, metodo, corpo] of escritas) {
      const r = await req(rota, metodo, corpo, leitor.cookie);
      expect(r.status, `${metodo} ${rota}`).toBe(403);
      expect(r.body.codigo).toBe('ACESSO_NEGADO');
    }
    expect((await estado.db.query("SELECT 1 FROM questao WHERE enunciado='Tentativa'")).rows).toHaveLength(0);
  });

  it('coordenador opera questões, mas não acessa nenhuma rota administrativa', async () => {
    expect((await req('/api/questoes', 'POST', { enunciado: 'Do coordenador' }, coord.cookie)).status).toBe(201);
    const tentativas: [string, string, unknown?][] = [['/api/usuarios', 'GET'], [`/api/usuarios/${admin.id}`, 'GET'],
      ['/api/usuarios', 'POST', { nome: 'X', email: 'x@teste.org', perfil: 'administrador', senha: 'senha-forte-1' }],
      [`/api/usuarios/${coord.id}`, 'PUT', { perfil: 'administrador' }],
      [`/api/usuarios/${admin.id}/senha`, 'PUT', { senha: 'senha-roubada-1' }]];
    for (const [rota, metodo, corpo] of tentativas) {
      const r = await req(rota, metodo, corpo, coord.cookie);
      expect(r.status, `${metodo} ${rota}`).toBe(403);
    }
    expect((await usuarios.obter(coord.id))!.perfil).toBe('coordenador');
    expect((await loginBruto('admin@teste.org', 'senha-roubada-1')).status).toBe(401);
  });

  it('mudança de perfil vale na próxima requisição da mesma sessão', async () => {
    const s = await novoUsuario('rebaixado@teste.org', 'coordenador');
    expect((await req('/api/temas', 'POST', { idDisciplina: 1, nome: 'Antes' }, s.cookie)).status).toBe(201);
    expect((await req(`/api/usuarios/${s.id}`, 'PUT', { perfil: 'consulta' }, admin.cookie)).status).toBe(200);
    expect((await req('/api/temas', 'POST', { idDisciplina: 1, nome: 'Depois' }, s.cookie)).status).toBe(403);
    expect((await req('/api/auth/sessao', 'GET', undefined, s.cookie)).body.usuario.permissoes.editar).toBe(false);
  });
});

describe('Gerenciamento de usuários pelo administrador', { concurrent: false }, () => {
  let novo: Resposta;
  it('cadastra usuário sem devolver a senha e rejeita dados inválidos com mensagem clara', async () => {
    novo = await req('/api/usuarios', 'POST',
      { nome: ' Maria Prof ', email: 'Maria@Teste.org', perfil: 'coordenador', senha: 'senha-maria-1' }, admin.cookie);
    expect(novo.status).toBe(201);
    expect(novo.body).toMatchObject({ nome: 'Maria Prof', email: 'maria@teste.org', perfil: 'coordenador', ativo: true });
    expect(novo.body).not.toHaveProperty('senha');
    expect(novo.body).not.toHaveProperty('senhaHash');
    const casos: [Record<string, unknown>, string | RegExp][] = [
      [{ nome: 'X', email: 'nao-e-email', perfil: 'consulta', senha: 'senha-forte-1' }, 'E-mail inválido'],
      [{ nome: 'X', email: 'x@teste.org', perfil: 'consulta', senha: 'curta' }, 'A senha deve ter ao menos 8 caracteres'],
      [{ nome: 'X', email: 'x@teste.org', perfil: 'root', senha: 'senha-forte-1' }, 'Perfil inválido'],
      [{ nome: ' ', email: 'x@teste.org', perfil: 'consulta', senha: 'senha-forte-1' }, 'Informe o nome'],
    ];
    for (const [corpo, msg] of casos) {
      const r = await req('/api/usuarios', 'POST', corpo, admin.cookie);
      expect(r.status).toBe(400); expect(r.body.erro).toMatch(msg);
    }
    const dup = await req('/api/usuarios', 'POST', { nome: 'Outra', email: 'MARIA@teste.org', perfil: 'consulta', senha: 'senha-forte-1' }, admin.cookie);
    expect(dup.status).toBe(409);
  });

  it('lista usuários e edita nome, e-mail e perfil', async () => {
    const lista = await req('/api/usuarios', 'GET', undefined, admin.cookie);
    expect(lista.body.map((u: { email: string }) => u.email)).toContain('maria@teste.org');
    expect(JSON.stringify(lista.body)).not.toMatch(/scrypt/);
    const r = await req(`/api/usuarios/${novo.body.id}`, 'PUT', { nome: 'Maria S.', perfil: 'consulta' }, admin.cookie);
    expect(r.body).toMatchObject({ nome: 'Maria S.', perfil: 'consulta', email: 'maria@teste.org' });
    expect((await req(`/api/usuarios/${novo.body.id}`, 'PUT', { email: 'admin@teste.org' }, admin.cookie)).status).toBe(409);
    expect((await req(`/api/usuarios/${novo.body.id}`, 'PUT', {}, admin.cookie)).status).toBe(400);
    expect((await req('/api/usuarios/999999', 'PUT', { nome: 'X' }, admin.cookie)).status).toBe(404);
    expect((await req('/api/usuarios/abc', 'GET', undefined, admin.cookie)).status).toBe(400);
    expect((await req(`/api/usuarios/${novo.body.id}`, 'GET', undefined, admin.cookie)).body.nome).toBe('Maria S.');
  });

  it('desativar revoga sessões e impede login; reativar devolve o acesso', async () => {
    const sessao = await entrar(url, 'maria@teste.org', 'senha-maria-1');
    expect((await req(`/api/usuarios/${novo.body.id}`, 'PUT', { ativo: false }, admin.cookie)).body.ativo).toBe(false);
    expect((await req('/api/questoes', 'GET', undefined, sessao)).status).toBe(401);
    const login = await loginBruto('maria@teste.org', 'senha-maria-1');
    expect(login.status).toBe(403); expect(login.body.codigo).toBe('CONTA_DESATIVADA');
    // Senha errada em conta desativada não revela o estado da conta.
    expect((await loginBruto('maria@teste.org', 'errada')).body.erro).toBe('E-mail ou senha inválidos');
    await req(`/api/usuarios/${novo.body.id}`, 'PUT', { ativo: true }, admin.cookie);
    expect((await loginBruto('maria@teste.org', 'senha-maria-1')).status).toBe(200);
  });

  it('redefinir senha de outro usuário encerra as sessões dele; a própria senha não é redefinida por aqui', async () => {
    const sessao = await entrar(url, 'maria@teste.org', 'senha-maria-1');
    expect((await req(`/api/usuarios/${novo.body.id}/senha`, 'PUT', { senha: 'curta' }, admin.cookie)).status).toBe(400);
    expect((await req(`/api/usuarios/${novo.body.id}/senha`, 'PUT', { senha: 'senha-nova-maria' }, admin.cookie)).status).toBe(204);
    expect((await req('/api/questoes', 'GET', undefined, sessao)).status).toBe(401);
    expect((await loginBruto('maria@teste.org', 'senha-nova-maria')).status).toBe(200);
    const propria = await req(`/api/usuarios/${admin.id}/senha`, 'PUT', { senha: 'outra-senha-1' }, admin.cookie);
    expect(propria.status).toBe(400); expect(propria.body.erro).toMatch(/Minha conta/);
    expect((await req('/api/usuarios/999999/senha', 'PUT', { senha: 'senha-forte-1' }, admin.cookie)).status).toBe(404);
  });

  it('administrador não remove o próprio acesso', async () => {
    for (const corpo of [{ ativo: false }, { perfil: 'coordenador' }]) {
      const r = await req(`/api/usuarios/${admin.id}`, 'PUT', corpo, admin.cookie);
      expect(r.status).toBe(400); expect(r.body.codigo).toBe('AUTOPROTECAO');
    }
    expect((await usuarios.obter(admin.id))!).toMatchObject({ perfil: 'administrador', ativo: true });
  });

  it('rebaixamentos cruzados simultâneos não deixam o sistema sem administrador', async () => {
    const segundo = await novoUsuario('admin2@teste.org', 'administrador');
    // Primeira transação concluída: admin rebaixa o segundo administrador.
    await usuarios.atualizar(segundo.id, { perfil: 'coordenador' }, admin.id);
    // A transação concorrente do segundo (iniciada antes) é avaliada sobre o estado já gravado.
    await expect(usuarios.atualizar(admin.id, { perfil: 'coordenador' }, segundo.id)).rejects.toThrow('ao menos um administrador');
    expect((await usuarios.obter(admin.id))!.perfil).toBe('administrador');
  });

  it('administrador inicial do .env só é criado com o banco vazio e nunca altera usuários existentes', async () => {
    const env = { ADMIN_EMAIL: 'admin@teste.org', ADMIN_SENHA: 'senha-trocada-pelo-env' };
    expect(await usuarios.criarAdministradorInicial(env)).toBeNull();
    expect((await loginBruto('admin@teste.org', 'senha-trocada-pelo-env')).status).toBe(401);
    expect(await usuarios.criarAdministradorInicial({})).toBeNull();
    const original = estado.db;
    estado.db = await novoBanco();
    try {
      await expect(usuarios.criarAdministradorInicial({ ADMIN_EMAIL: 'x@teste.org', ADMIN_SENHA: 'curta' })).rejects.toThrow();
      const u = await usuarios.criarAdministradorInicial({ ...env, ADMIN_EMAIL: ' Inicial@Teste.org', ADMIN_NOME: 'Coordenação' });
      expect(u).toMatchObject({ email: 'inicial@teste.org', nome: 'Coordenação', perfil: 'administrador', ativo: true });
      expect((await loginBruto('inicial@teste.org', 'senha-trocada-pelo-env')).status).toBe(200);
      expect(await usuarios.criarAdministradorInicial(env)).toBeNull();
    } finally { await estado.db.close(); estado.db = original; }
  });

  it('script criar-admin recupera o acesso de um administrador desativado', async () => {
    const x = await usuarios.criar({ nome: 'Antigo', email: 'antigo@teste.org', perfil: 'consulta', senha: 'senha-antiga-1' });
    await usuarios.atualizar(x.id, { ativo: false }, admin.id);
    const r = await usuarios.garantirAdministrador('Antigo', 'antigo@teste.org', 'senha-recuperada');
    expect(r).toMatchObject({ id: x.id, perfil: 'administrador', ativo: true });
    expect((await loginBruto('antigo@teste.org', 'senha-recuperada')).status).toBe(200);
  });
});
