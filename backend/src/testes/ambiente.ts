// Apoio aos testes de integração: PostgreSQL embarcado (PGlite) com as migrações reais e a API em porta efêmera.
import { readdirSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

const DIR = new URL('../database/migrations/', import.meta.url);
export const MIGRACOES = readdirSync(DIR).filter(f => f.endsWith('.sql')).sort();

export async function aplicarMigracoes(db: PGlite) {
  for (const nome of MIGRACOES) await db.exec(readFileSync(new URL(nome, DIR), 'utf8'));
}

/** Usa os parsers reais do driver de produção: BIGINT e BIGINT[] chegam como string. */
export async function novoBanco() {
  const db = new PGlite({ parsers: { 20: pg.types.getTypeParser(20),
    1016: pg.types.getTypeParser(1016 as Parameters<typeof pg.types.getTypeParser>[0]) } });
  await aplicarMigracoes(db);
  return db;
}

/** Substituto do pool do node-postgres para vi.mock('./database/db.js'). */
export function poolFalso(obter: () => PGlite) {
  const query = async (sql: string, params?: unknown[]) => {
    const r = await obter().query(sql, params);
    return { ...r, rowCount: r.affectedRows ?? r.rows.length };
  };
  return { query, connect: async () => ({ query, release() {} }) };
}

export async function iniciarServidor(app: { listen: (porta: number, host: string) => Server }) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${(server.address() as { port: number }).port}` };
}

export function encerrarServidor(server?: Server) {
  return server ? new Promise<void>((resolve, reject) => server.close(e => (e ? reject(e) : resolve()))) : Promise.resolve();
}

export interface Resposta { status: number; headers: Headers; body: any } // eslint-disable-line @typescript-eslint/no-explicit-any

/** Cliente HTTP de teste. O cookie de sessão é passado explicitamente para simular cada usuário. */
export function cliente(url: string) {
  return async function req(path: string, method = 'GET', body?: unknown, cookie?: string,
    contentType = 'application/json'): Promise<Resposta> {
    const headers: Record<string, string> = { 'Content-Type': contentType };
    if (cookie) headers.Cookie = cookie;
    const r = await fetch(url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, headers: r.headers, body: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
  };
}

/** Faz login e devolve o par nome=valor do cookie de sessão. */
export async function entrar(url: string, email: string, senha: string) {
  const r = await fetch(url + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, senha }) });
  if (r.status !== 200) throw new Error(`login falhou: ${r.status} ${await r.text()}`);
  return r.headers.get('set-cookie')!.split(';')[0];
}
