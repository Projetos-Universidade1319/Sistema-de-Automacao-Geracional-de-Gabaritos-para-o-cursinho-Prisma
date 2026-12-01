/**
 * Cria o primeiro administrador ou recupera o acesso de um existente (reativa e troca a senha).
 * Uso: npm run criar-admin -- --email admin@exemplo.org --nome "Coordenação"
 * A senha vem de ADMIN_SENHA ou é solicitada no terminal; nunca é aceita como argumento,
 * para não ficar no histórico do shell.
 */
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { pool } from './db.js';
import { garantirAdministrador } from '../services/usuarios.js';
import { senhaSchema } from '../models/usuario.js';

function perguntarOculto(pergunta: string) {
  return new Promise<string>((ok) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const saida = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    saida._writeToOutput = (s) => { if (s.includes(pergunta)) saida.output.write(s); };
    rl.question(pergunta, (resposta) => { rl.close(); process.stdout.write('\n'); ok(resposta); });
  });
}

const { values } = parseArgs({ options: { email: { type: 'string' }, nome: { type: 'string' } } });
const entrada = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: 'Informe um e-mail válido com --email' })),
  nome: z.string().trim().min(1).max(120),
  senha: senhaSchema,
});

try {
  const email = values.email ?? process.env.ADMIN_EMAIL ?? '';
  const nome = values.nome ?? process.env.ADMIN_NOME ?? 'Administrador';
  const senha = process.env.ADMIN_SENHA ?? (process.stdin.isTTY ? await perguntarOculto('Senha do administrador: ') : '');
  const dados = entrada.safeParse({ email, nome, senha });
  if (!dados.success) { console.error(dados.error.issues[0].message); process.exitCode = 1; }
  else {
    const u = await garantirAdministrador(dados.data.nome, dados.data.email, dados.data.senha);
    console.log(`Administrador pronto: ${u.email} (id ${u.id}). Sessões anteriores desse usuário foram encerradas.`);
  }
} finally {
  await pool.end();
}
