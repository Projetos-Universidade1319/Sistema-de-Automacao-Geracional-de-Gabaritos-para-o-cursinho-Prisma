import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { RequerAutenticacao, useAuth } from './auth/AuthContext';
import { NOMES_PERFIS } from './services/api';
import { iniciais } from './components/ui';
import Biblioteca from './pages/Biblioteca/Biblioteca';
import Revisao from './pages/Revisao/Revisao';
import Gabarito from './pages/Gabarito/Gabarito';
import Login from './pages/Login/Login';
import Usuarios from './pages/Usuarios/Usuarios';
import Conta from './pages/Conta/Conta';

function Topo() {
  const { usuario, sair } = useAuth();
  const nav = useNavigate();
  return (
    <header className="topo">
      <Link to="/" className="marca">
        <span className="marca-icone" aria-hidden="true">P</span>
        <span><strong>PRISMA</strong><small>Gabaritos</small></span>
      </Link>
      {usuario && (
        <>
          <nav aria-label="Principal">
            <NavLink to="/" end>Biblioteca</NavLink>
            {usuario.permissoes.editar && <NavLink to="/revisao" end>Nova questão</NavLink>}
            <NavLink to="/gabarito">{usuario.permissoes.editar ? 'Montar gabarito' : 'Gabaritos'}</NavLink>
            {usuario.permissoes.administrar && <NavLink to="/admin/usuarios">Usuários</NavLink>}
          </nav>
          <div className="usuario">
            <NavLink to="/conta" className="usuario-link" title="Minha conta">
              <span className="avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
              <span className="nome-perfil"><strong>{usuario.nome}</strong><small>{NOMES_PERFIS[usuario.perfil]}</small></span>
            </NavLink>
            <button className="sec pequeno" onClick={async () => { await sair(); nav('/login'); }}>Sair</button>
          </div>
        </>
      )}
    </header>
  );
}

const protegida = (el: React.ReactNode, administrador = false) =>
  <RequerAutenticacao administrador={administrador}>{el}</RequerAutenticacao>;

export default function App() {
  return (
    <>
      <Topo />
      <main>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={protegida(<Biblioteca />)} />
          <Route path="/revisao" element={protegida(<Revisao />)} />
          <Route path="/revisao/:id" element={protegida(<Revisao />)} />
          <Route path="/gabarito" element={protegida(<Gabarito />)} />
          <Route path="/conta" element={protegida(<Conta />)} />
          <Route path="/admin/usuarios" element={protegida(<Usuarios />, true)} />
          <Route path="*" element={<div className="cartao vazio"><strong>Página não encontrada</strong><Link to="/">Voltar à biblioteca</Link></div>} />
        </Routes>
      </main>
    </>
  );
}
