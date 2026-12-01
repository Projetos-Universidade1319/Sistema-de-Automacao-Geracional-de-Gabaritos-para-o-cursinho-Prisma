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
    <div className="tela-login">
      <section className="login-marca" aria-hidden="true">
        <h2>Cursinho Comunitário PRISMA</h2>
        <p>Organize o banco de questões e gere gabaritos confiáveis para os simulados.</p>
        <ul>
          <li>Importe provas do ENEM ou cadastre questões</li>
          <li>Revise e valide a classificação e a resposta</li>
          <li>Monte o gabarito e exporte em CSV</li>
        </ul>
      </section>
      <div className="login-area">
        <form className="login" onSubmit={enviar}>
          <div>
            <h1>Entrar no PRISMA</h1>
            <small>Use o e-mail e a senha cadastrados por um administrador.</small>
          </div>
          {expirada && <div className="alerta info" role="alert">Sua sessão expirou ou foi encerrada. Entre novamente.</div>}
          <label>E-mail
            <input type="email" autoComplete="username" required autoFocus value={email}
              onChange={e => setEmail(e.target.value)} placeholder="voce@exemplo.org" />
          </label>
          <label>Senha
            <input type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} />
          </label>
          {erro && <div className="alerta erro" role="alert">{erro}</div>}
          <button type="submit" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
          <small>Não tem acesso? Solicite a um administrador do PRISMA.</small>
        </form>
      </div>
    </div>
  );
}
