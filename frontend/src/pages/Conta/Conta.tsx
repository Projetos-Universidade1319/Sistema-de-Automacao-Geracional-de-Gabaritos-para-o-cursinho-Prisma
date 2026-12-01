import { useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { api, NOMES_PERFIS } from '../../services/api';
import { Alerta, Cabecalho, iniciais, type Mensagem } from '../../components/ui';

export default function Conta() {
  const { usuario } = useAuth();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [msg, setMsg] = useState<Mensagem>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (nova !== confirmacao) return setMsg({ texto: 'A confirmação não confere com a nova senha.', erro: true });
    try {
      await api.alterarSenha(atual, nova);
      setAtual(''); setNova(''); setConfirmacao('');
      setMsg({ texto: 'Senha alterada. As outras sessões abertas com a sua conta foram encerradas.' });
    } catch (err) { setMsg({ texto: (err as Error).message, erro: true }); }
  }

  const u = usuario!;
  return (
    <>
      <Cabecalho titulo="Minha conta" descricao="Seus dados de acesso e troca de senha." />
      <div className="grade">
        <form className="formulario cartao" onSubmit={enviar}>
          <h2>Alterar senha</h2>
          <Alerta msg={msg} />
          <label>Senha atual
            <input type="password" autoComplete="current-password" required value={atual} onChange={e => setAtual(e.target.value)} />
          </label>
          <label>Nova senha (mínimo 8 caracteres)
            <input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={nova} onChange={e => setNova(e.target.value)} />
          </label>
          <label>Confirmar nova senha
            <input type="password" autoComplete="new-password" required value={confirmacao} onChange={e => setConfirmacao(e.target.value)} />
          </label>
          <div><button type="submit">Alterar senha</button></div>
        </form>
        <aside className="cartao">
          <div className="pessoa" style={{ marginBottom: 16 }}>
            <span className="avatar grande" aria-hidden="true">{iniciais(u.nome)}</span>
            <div><strong>{u.nome}</strong><small>{u.email}</small></div>
          </div>
          <div className="secao-titulo">Perfil</div>
          <p><span className="selo info">{NOMES_PERFIS[u.perfil]}</span></p>
          <p style={{ marginTop: 10 }}><small>Para mudar nome, e-mail ou perfil, procure um administrador.</small></p>
        </aside>
      </div>
    </>
  );
}
