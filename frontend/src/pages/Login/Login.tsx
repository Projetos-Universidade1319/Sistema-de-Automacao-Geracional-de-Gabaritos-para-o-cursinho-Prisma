import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

export default function Login() {
  const { usuario, expirada, entrar } = useAuth();
  const destino = (useLocation().state as { de?: string } | null)?.de ?? '/';
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to={destino === '/login' ? '/' : destino} replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true); setErro('');
    try { await entrar(email, senha); }
    catch (err) { setErro((err as Error).message); setSenha(''); }
    finally { setEnviando(false); }
  }

  return (
    <form className="login cartao" onSubmit={enviar}>
      <h1>Entrar no PRISMA</h1>
      {expirada && <p className="erro" role="alert">Sua sessão expirou ou foi encerrada. Entre novamente.</p>}
      <label>E-mail
        <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
      </label>
      <label>Senha
        <input type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} />
      </label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      <small>Não tem acesso? Solicite a um administrador do PRISMA.</small>
    </form>
  );
}
