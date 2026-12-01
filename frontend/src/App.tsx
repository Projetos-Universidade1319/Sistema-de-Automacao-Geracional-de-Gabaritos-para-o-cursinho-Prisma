import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { RequerAutenticacao, useAuth } from './auth/AuthContext';
import { NOMES_PERFIS } from './services/api';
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
      <strong>PRISMA</strong>
      {usuario && (
        <>
          <nav aria-label="Principal">
            <NavLink to="/">Biblioteca</NavLink>
            {usuario.permissoes.editar && <NavLink to="/revisao">Nova questão</NavLink>}
            <NavLink to="/gabarito">{usuario.permissoes.editar ? 'Montar gabarito' : 'Gabaritos'}</NavLink>
            {usuario.permissoes.administrar && <NavLink to="/admin/usuarios">Usuários</NavLink>}
          </nav>
          <div className="usuario">
            <NavLink to="/conta">{usuario.nome} ({NOMES_PERFIS[usuario.perfil]})</NavLink>
            <button className="sair" onClick={async () => { await sair(); nav('/login'); }}>Sair</button>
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
          <Route path="*" element={<p>Página não encontrada.</p>} />
        </Routes>
      </main>
    </>
  );
}
