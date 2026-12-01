import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, EVENTO_SESSAO_EXPIRADA, type UsuarioSessao } from '../services/api';

export interface EstadoAuth {
  usuario: UsuarioSessao | null;
  carregando: boolean;
  /** Verdadeiro quando a sessão caiu durante o uso (expirou ou foi revogada). */
  expirada: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
}

export const AuthContext = createContext<EstadoAuth | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}

/** A sessão vive num cookie HttpOnly: a interface só consulta quem está logado, nunca lê o token. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSessao | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [expirada, setExpirada] = useState(false);
  const atual = useRef<UsuarioSessao | null>(null);
  atual.current = usuario;

  useEffect(() => {
    api.sessao().then(s => setUsuario(s.usuario)).catch(() => setUsuario(null)).finally(() => setCarregando(false));
    const aoExpirar = () => { if (atual.current) { setUsuario(null); setExpirada(true); } };
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
    return () => window.removeEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
  }, []);

  const entrar = useCallback(async (email: string, senha: string) => {
    const s = await api.login(email, senha);
    setExpirada(false); setUsuario(s.usuario);
  }, []);

  const sair = useCallback(async () => {
    try { await api.logout(); } finally { setUsuario(null); setExpirada(false); }
  }, []);

  return <AuthContext.Provider value={{ usuario, carregando, expirada, entrar, sair }}>{children}</AuthContext.Provider>;
}

/** Protege rotas da interface. A autorização efetiva é feita pelo backend; aqui só se evita exibir telas sem acesso. */
export function RequerAutenticacao({ children, administrador = false }: { children: ReactNode; administrador?: boolean }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();
  if (carregando) return <p role="status">Carregando…</p>;
  if (!usuario) return <Navigate to="/login" replace state={{ de: local.pathname }} />;
  if (administrador && !usuario.permissoes.administrar)
    return <p className="erro" role="alert">Acesso restrito a administradores.</p>;
  return <>{children}</>;
}
