export interface Alternativa { letra: string; texto: string; correta: boolean }
export interface Questao {
  id: number; enunciado: string; validado: boolean; origem: string;
  idTema: number | null; tema: string | null; idDisciplina: number | null; disciplina: string | null;
  idDificuldade: number | null; dificuldade: string | null; alternativas: Alternativa[];
}
export interface Opcao { id: number; nome: string; idDisciplina?: number }
export interface LinhaGabarito { ordem: number; idQuestao: number; letra: string }
export interface QuestaoInput {
  enunciado: string; idTema: number | null; idDificuldade: number | null; alternativas: Alternativa[];
}
export type Perfil = 'administrador' | 'coordenador' | 'consulta';
export const NOMES_PERFIS: Record<Perfil, string> = {
  administrador: 'Administrador', coordenador: 'Coordenador', consulta: 'Consulta',
};
export interface UsuarioSessao {
  id: number; nome: string; email: string; perfil: Perfil;
  permissoes: { editar: boolean; administrar: boolean };
}
export interface Usuario {
  id: number; nome: string; email: string; perfil: Perfil; ativo: boolean;
  dtCriacao: string; ultimoAcesso: string | null;
}
export interface UsuarioNovo { nome: string; email: string; perfil: Perfil; senha: string }

/** Disparado quando a API recusa a sessão (expirada, revogada ou conta desativada). */
export const EVENTO_SESSAO_EXPIRADA = 'prisma:sessao-expirada';

async function req<T>(url: string, init?: RequestInit, headers?: (h: Headers) => void): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const corpo = await r.json().catch(() => ({}));
  if (r.status === 401 && corpo.codigo === 'SESSAO_INVALIDA') window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
  if (!r.ok) throw new Error((corpo.erro ?? `Erro ${r.status}`) + (corpo.progresso
    ? ` (${corpo.progresso.importadas} importadas antes da falha; uma nova tentativa retoma sem duplicar.)` : ''));
  headers?.(r.headers);
  return corpo as T;
}
const post = <T,>(url: string, body?: unknown) =>
  req<T>(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const put = <T,>(url: string, body: unknown) => req<T>(url, { method: 'PUT', body: JSON.stringify(body) });

export const api = {
  questoes: async (qs: URLSearchParams) => {
    const params = new URLSearchParams(qs), out: Questao[] = [], visitados = new Set<string>();
    for (;;) {
      let proximo: string | null = null;
      const pagina = await req<Questao[]>(`/api/questoes?${params}`, undefined, h => { proximo = h.get('X-Proxima-Pagina'); });
      out.push(...pagina);
      if (!proximo) return out;
      if (visitados.has(proximo)) throw new Error('Paginação repetida');
      visitados.add(proximo); params.set('antes', proximo);
    }
  },
  questao: (id: number) => req<Questao>(`/api/questoes/${id}`),
  criar: (q: QuestaoInput) => post<Questao>('/api/questoes', q),
  atualizar: (id: number, q: QuestaoInput) =>
    req<Questao>(`/api/questoes/${id}`, { method: 'PUT', body: JSON.stringify(q) }),
  validar: (id: number) => post<{ validado: boolean; pendencias: string[] }>(`/api/questoes/${id}/validar`),
  duplicadas: () => req<number[][]>('/api/questoes/duplicadas'),
  disciplinas: () => req<Opcao[]>('/api/disciplinas'),
  dificuldades: () => req<Opcao[]>('/api/dificuldades'),
  temas: (disciplina?: number) => req<Opcao[]>(`/api/temas${disciplina ? `?disciplina=${disciplina}` : ''}`),
  criarTema: (idDisciplina: number, nome: string) => post<Opcao>('/api/temas', { idDisciplina, nome }),
  importarEnem: (ano: number) =>
    post<{ importadas: number; ignoradas: number; avisos?: string[] }>('/api/importacao/enem', { ano }),
  previa: (questoes: number[]) => post<LinhaGabarito[]>('/api/gabaritos/previa', { questoes }),
  gerar: (questoes: number[]) => post<{ id: number; linhas: LinhaGabarito[] }>('/api/gabaritos', { questoes }),
  historico: () => req<{ id: number; dataHora: string; questoes: number; legado?: boolean }[]>('/api/gabaritos'),

  login: (email: string, senha: string) => post<{ usuario: UsuarioSessao; expiraEm: string }>('/api/auth/login', { email, senha }),
  logout: () => post<void>('/api/auth/logout'),
  sessao: () => req<{ usuario: UsuarioSessao; expiraEm: string }>('/api/auth/sessao'),
  alterarSenha: (senhaAtual: string, novaSenha: string) => put<void>('/api/auth/senha', { senhaAtual, novaSenha }),

  usuarios: () => req<Usuario[]>('/api/usuarios'),
  criarUsuario: (u: UsuarioNovo) => post<Usuario>('/api/usuarios', u),
  atualizarUsuario: (id: number, u: Partial<Pick<Usuario, 'nome' | 'email' | 'perfil' | 'ativo'>>) =>
    put<Usuario>(`/api/usuarios/${id}`, u),
  redefinirSenha: (id: number, senha: string) => put<void>(`/api/usuarios/${id}/senha`, { senha }),
};
