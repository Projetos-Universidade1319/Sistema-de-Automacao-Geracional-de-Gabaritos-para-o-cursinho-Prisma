import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { api, NOMES_PERFIS, type Perfil, type Usuario } from '../../services/api';

const PERFIS = Object.keys(NOMES_PERFIS) as Perfil[];
const DESCRICAO: Record<Perfil, string> = {
  administrador: 'tudo, inclusive gerenciar usuários',
  coordenador: 'importar, cadastrar, revisar, validar e gerar gabaritos',
  consulta: 'somente leitura da biblioteca e download dos gabaritos',
};
const vazio = { nome: '', email: '', perfil: 'coordenador' as Perfil, senha: '' };
const dataHora = (v: string | null) => (v ? new Date(v).toLocaleString('pt-BR') : 'Nunca');

export default function Usuarios() {
  const { usuario: eu } = useAuth();
  const [lista, setLista] = useState<Usuario[]>([]);
  const [form, setForm] = useState(vazio);
  const [editando, setEditando] = useState<number | null>(null);
  const [redefinindo, setRedefinindo] = useState<number | null>(null);
  const [novaSenha, setNovaSenha] = useState('');
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null);
  const falha = (e: unknown) => setMsg({ texto: (e as Error).message, erro: true });

  const carregar = useCallback(() => api.usuarios().then(setLista).catch(falha), []);
  useEffect(() => { carregar(); }, [carregar]);

  function editar(u: Usuario) {
    setEditando(u.id); setRedefinindo(null); setMsg(null);
    setForm({ nome: u.nome, email: u.email, perfil: u.perfil, senha: '' });
  }
  function cancelar() { setEditando(null); setForm(vazio); }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    try {
      if (editando) {
        await api.atualizarUsuario(editando, { nome: form.nome, email: form.email, perfil: form.perfil });
        setMsg({ texto: 'Usuário atualizado.' });
      } else {
        await api.criarUsuario(form);
        setMsg({ texto: `Usuário ${form.email} cadastrado. Informe a senha inicial a ele por um canal seguro.` });
      }
      cancelar(); carregar();
    } catch (err) { falha(err); }
  }

  async function alternarAtivo(u: Usuario) {
    try {
      await api.atualizarUsuario(u.id, { ativo: !u.ativo });
      setMsg({ texto: u.ativo ? `${u.nome} desativado; as sessões abertas foram encerradas.` : `${u.nome} reativado.` });
      carregar();
    } catch (err) { falha(err); }
  }

  async function confirmarSenha(e: FormEvent) {
    e.preventDefault();
    try {
      await api.redefinirSenha(redefinindo!, novaSenha);
      setMsg({ texto: 'Senha redefinida; as sessões desse usuário foram encerradas.' });
      setRedefinindo(null); setNovaSenha('');
    } catch (err) { falha(err); }
  }

  return (
    <>
      <h1>Usuários</h1>
      <form className="formulario cartao" onSubmit={salvar}>
        <h2>{editando ? 'Editar usuário' : 'Cadastrar usuário'}</h2>
        <label>Nome<input required maxLength={120} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} /></label>
        <label>E-mail<input type="email" required maxLength={254} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
        <label>Perfil
          <select value={form.perfil} disabled={editando === eu!.id}
            onChange={e => setForm({ ...form, perfil: e.target.value as Perfil })}>
            {PERFIS.map(p => <option key={p} value={p}>{NOMES_PERFIS[p]} — {DESCRICAO[p]}</option>)}
          </select>
        </label>
        {!editando && (
          <label>Senha inicial (mínimo 8 caracteres)
            <input type="password" autoComplete="new-password" required minLength={8} maxLength={128}
              value={form.senha} onChange={e => setForm({ ...form, senha: e.target.value })} />
          </label>
        )}
        <div className="barra">
          <button type="submit">{editando ? 'Salvar alterações' : 'Cadastrar'}</button>
          {editando && <button type="button" className="sec" onClick={cancelar}>Cancelar</button>}
        </div>
      </form>

      {msg && <p className={msg.erro ? 'erro' : 'sucesso'} role="status">{msg.texto}</p>}

      {redefinindo && (
        <form className="formulario cartao" onSubmit={confirmarSenha}>
          <h2>Redefinir senha de {lista.find(u => u.id === redefinindo)?.nome}</h2>
          <label>Nova senha
            <input type="password" autoComplete="new-password" required minLength={8} maxLength={128}
              value={novaSenha} onChange={e => setNovaSenha(e.target.value)} />
          </label>
          <div className="barra">
            <button type="submit">Confirmar nova senha</button>
            <button type="button" className="sec" onClick={() => { setRedefinindo(null); setNovaSenha(''); }}>Cancelar</button>
          </div>
        </form>
      )}

      <div className="rolagem">
        <table className="tabela">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th>Ações</th></tr></thead>
          <tbody>
            {lista.map(u => (
              <tr key={u.id}>
                <td>{u.nome}{u.id === eu!.id && ' (você)'}</td>
                <td>{u.email}</td>
                <td>{NOMES_PERFIS[u.perfil]}</td>
                <td><span className={`selo ${u.ativo ? 'ok' : ''}`}>{u.ativo ? 'Ativo' : 'Desativado'}</span></td>
                <td>{dataHora(u.ultimoAcesso)}</td>
                <td className="acoes">
                  <button className="sec" onClick={() => editar(u)} aria-label={`Editar ${u.nome}`}>Editar</button>
                  {u.id !== eu!.id && (
                    <>
                      <button className="sec" onClick={() => alternarAtivo(u)} aria-label={`${u.ativo ? 'Desativar' : 'Ativar'} ${u.nome}`}>
                        {u.ativo ? 'Desativar' : 'Ativar'}
                      </button>
                      <button className="sec" onClick={() => { setRedefinindo(u.id); setEditando(null); setMsg(null); }}
                        aria-label={`Redefinir senha de ${u.nome}`}>Redefinir senha</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
