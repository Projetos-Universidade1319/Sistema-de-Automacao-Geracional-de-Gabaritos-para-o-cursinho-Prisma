import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// Parâmetros scrypt recomendados pela OWASP para senhas (N=2^14, r=8, p=1).
const N = 16384, R = 8, P = 1, TAMANHO = 64;

function derivar(senha: string, sal: Buffer, n: number, r: number, p: number, tamanho: number) {
  return new Promise<Buffer>((ok, falha) =>
    scrypt(senha.normalize('NFKC'), sal, tamanho, { N: n, r, p, maxmem: 64 * 1024 * 1024 },
      (e, chave) => (e ? falha(e) : ok(chave))));
}

/** Formato: scrypt$N$r$p$sal$hash (base64). Os parâmetros ficam no hash para permitir evolução. */
export async function hashSenha(senha: string) {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal, N, R, P, TAMANHO);
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${chave.toString('base64')}`;
}

export async function verificarSenha(senha: string, hash: string) {
  const [alg, n, r, p, sal, chave] = hash.split('$');
  if (alg !== 'scrypt' || !sal || !chave) return false;
  const esperado = Buffer.from(chave, 'base64');
  const obtido = await derivar(senha, Buffer.from(sal, 'base64'), Number(n), Number(r), Number(p), esperado.length);
  return timingSafeEqual(obtido, esperado);
}

/** Token de sessão: 256 bits aleatórios. Só o SHA-256 é persistido. */
export function novoToken() { return randomBytes(32).toString('base64url'); }
export function hashToken(token: string) { return createHash('sha256').update(token).digest('hex'); }
