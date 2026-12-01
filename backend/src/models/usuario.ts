import { z } from 'zod';

/** Níveis de acesso (RN10). A ordem não implica herança: as permissões estão em PERMISSOES. */
export const PERFIS = ['administrador', 'coordenador', 'consulta'] as const;
export type Perfil = typeof PERFIS[number];

/** Matriz de permissões aplicada pelos middlewares e exposta ao frontend. */
export const PERMISSOES = {
  administrador: { editar: true, administrar: true },
  coordenador: { editar: true, administrar: false },
  consulta: { editar: false, administrar: false },
} as const satisfies Record<Perfil, { editar: boolean; administrar: boolean }>;

const nome = z.string().trim().min(1, 'Informe o nome').max(120, 'Nome deve ter no máximo 120 caracteres');
const email = z.string().trim().toLowerCase().max(254, 'E-mail muito longo')
  .pipe(z.email({ error: 'E-mail inválido' }));
/** RN12: mínimo de 8 caracteres; o máximo limita o custo do hash. */
export const senhaSchema = z.string()
  .min(8, 'A senha deve ter ao menos 8 caracteres').max(128, 'A senha deve ter no máximo 128 caracteres');
const perfil = z.enum(PERFIS, { error: 'Perfil inválido' });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Informe o e-mail').max(254),
  senha: z.string().min(1, 'Informe a senha').max(128),
});

export const usuarioNovoSchema = z.object({ nome, email, perfil, senha: senhaSchema });

export const usuarioEdicaoSchema = z.object({
  nome: nome.optional(), email: email.optional(), perfil: perfil.optional(), ativo: z.boolean().optional(),
}).refine(u => Object.values(u).some(v => v !== undefined), 'Informe ao menos um campo para alterar');

export const trocaSenhaSchema = z.object({ senhaAtual: z.string().min(1, 'Informe a senha atual').max(128), novaSenha: senhaSchema });

export type UsuarioNovo = z.infer<typeof usuarioNovoSchema>;
export type UsuarioEdicao = z.infer<typeof usuarioEdicaoSchema>;

export interface UsuarioPublico {
  id: number; nome: string; email: string; perfil: Perfil; ativo: boolean;
  dtCriacao: string; ultimoAcesso: string | null;
}
