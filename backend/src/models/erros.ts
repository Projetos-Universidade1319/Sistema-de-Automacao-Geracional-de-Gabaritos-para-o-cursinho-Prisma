import { ZodError, type ZodType, type output } from 'zod';

/** Erro com status HTTP explícito, tratado pelo middleware de erros de app.ts. */
export class ErroHttp extends Error {
  constructor(public status: number, message: string, public codigo?: string) { super(message); }
}

/** Valida a entrada e devolve a primeira mensagem legível em vez da lista técnica do Zod. */
export function validarEntrada<S extends ZodType>(schema: S, dados: unknown): output<S> {
  try { return schema.parse(dados); }
  catch (e) {
    if (e instanceof ZodError) throw new ErroHttp(400, e.issues[0]?.message ?? 'Dados inválidos', 'DADOS_INVALIDOS');
    throw e;
  }
}
