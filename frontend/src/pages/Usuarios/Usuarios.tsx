import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { api, NOMES_PERFIS, type Perfil, type Usuario } from '../../services/api';
import { Alerta, Cabecalho, Vazio, iniciais, type Mensagem } from '../../components/ui';

const PERFIS = Object.keys(NOMES_PERFIS) as Perfil[];
const DESCRICAO: Record<Perfil, string> = {
  administrador: 'tudo, inclusive gerenciar usuários',
  coordenador: 'importar, cadastrar, revisar, validar e gerar gabaritos',
  consulta: 'somente leitura da biblioteca e download dos gabaritos',
};
const COR_PERFIL: Record<Perfil, string> = { administrador: 'info', coordenador: 'ok', consulta: 'neutro' };
const vazio = { nome: '', email: '', perfil: 'coordenador' as Perfil, senha: '' };
const dataHora = (v: string | null) => (v ? new Date(v).toLocaleString('pt-BR') : 'Nunca');

export default function Usuarios() {
  const { usuario: eu } = useAuth();
  const [lista, setLista] = useState<Usuario[]>([]);
  const [form, setForm] = useState(vazio);
  const [editando, setEditando] = useState<number | null>(null);
  const [redefinindo, setRedefinindo] = useState<number | null>(null);
  const [novaSenha, setNovaSenha] = useState('');
  const [msg, setMsg] = useState<Mensagem>(null);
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

  const ativos = lista.filter(u => u.ativo).length;

  return (
    <>
      <Cabecalho titulo="Usuários" descricao="Controle quem acessa o sistema e o que cada pessoa pode fazer." />
      <Alerta msg={msg} />

      <div className="grade larga">
        <section className="cartao tabela-cartao">
          <div className="cartao-cabecalho">
            <h2>Pessoas com acesso</h2>
            <small>{ativos} ativos de {lista.length}</small>
          </div>
          {lista.length === 0 ? <Vazio titulo="Nenhum usuário cadastrado." /> : (
            <div className="rolagem">
              <table className="tabela-responsiva">
                <thead><tr><th>Usuário</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th></th></tr></thead>
                <tbody>
                  {lista.map(u => (
                    <tr key={u.id} className={u.ativo ? '' : 'inativo'}>
                      <td>
                        <div className="pessoa">
                          <span className="avatar" aria-hidden="true">{iniciais(u.nome)}</span>
                          <div><strong>{u.nome}{u.id === eu!.id && ' (você)'}</strong><small>{u.email}</small></div>
                        </div>
                      </td>
                      <td data-rotulo="Perfil"><span className={`selo ${COR_PERFIL[u.perfil]}`}>{NOMES_PERFIS[u.perfil]}</span></td>
                      <td data-rotulo="Situação"><span className={`selo ${u.ativo ? 'ok' : 'perigo'}`}>{u.ativo ? 'Ativo' : 'Desativado'}</span></td>
                      <td data-rotulo="Último acesso"><small>{dataHora(u.ultimoAcesso)}</small></td>
                      <td>
                        <div className="acoes-linha">
                          <button className="sec pequeno" onClick={() => editar(u)} aria-label={`Editar ${u.nome}`}>Editar</button>
                          {u.id !== eu!.id && (
                            <>
                              <button className="sec pequeno" onClick={() => { setRedefinindo(u.id); setEditando(null); setMsg(null); }}
                                aria-label={`Redefinir senha de ${u.nome}`}>Redefinir senha</button>
                              <button className={`${u.ativo ? 'perigo' : 'sec'} pequeno`} onClick={() => alternarAtivo(u)}
                                aria-label={`${u.ativo ? 'Desativar' : 'Ativar'} ${u.nome}`}>
                                {u.ativo ? 'Desativar' : 'Ativar'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="pilha">
          {redefinindo && (
            <form className="formulario cartao" onSubmit={confirmarSenha}>
              <h2>Redefinir senha de {lista.find(u => u.id === redefinindo)?.nome}</h2>
              <small>As sessões abertas desse usuário serão encerradas.</small>
              <label>Nova senha
                <input type="password" autoComplete="new-password" required minLength={8} maxLength={128} autoFocus
                  value={novaSenha} onChange={e => setNovaSenha(e.target.value)} />
              </label>
              <div className="barra">
                <button type="submit">Confirmar nova senha</button>
                <button type="button" className="sec" onClick={() => { setRedefinindo(null); setNovaSenha(''); }}>Cancelar</button>
              </div>
            </form>
          )}

          <form className="formulario cartao" onSubmit={salvar}>
            <h2>{editando ? 'Editar usuário' : 'Cadastrar usuário'}</h2>
            <label>Nome<input required maxLength={120} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} /></label>
            <label>E-mail<input type="email" required maxLength={254} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
            <div className="campo">
              <label htmlFor="perfil-usuario">Perfil</label>
              <select id="perfil-usuario" aria-describedby="perfil-ajuda" value={form.perfil} disabled={editando === eu!.id}
                onChange={e => setForm({ ...form, perfil: e.target.value as Perfil })}>
                {PERFIS.map(p => <option key={p} value={p}>{NOMES_PERFIS[p]}</option>)}
              </select>
              <span id="perfil-ajuda" className="ajuda">{editando === eu!.id ? 'Você não pode alterar o próprio perfil.' : `Pode: ${DESCRICAO[form.perfil]}.`}</span>
            </div>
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
        </aside>
      </div>
    </>
  );
}
