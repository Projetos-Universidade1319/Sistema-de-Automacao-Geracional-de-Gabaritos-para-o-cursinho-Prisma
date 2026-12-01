import { useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { api, NOMES_PERFIS } from '../../services/api';

export default function Conta() {
  const { usuario } = useAuth();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (nova !== confirmacao) return setMsg({ texto: 'A confirmação não confere com a nova senha.', erro: true });
    try {
      await api.alterarSenha(atual, nova);
      setAtual(''); setNova(''); setConfirmacao('');
      setMsg({ texto: 'Senha alterada. As outras sessões abertas com a sua conta foram encerradas.' });
    } catch (err) { setMsg({ texto: (err as Error).message, erro: true }); }
  }

  return (
    <>
      <h1>Minha conta</h1>
      <p>{usuario!.nome} · {usuario!.email} · perfil {NOMES_PERFIS[usuario!.perfil]}</p>
      <form className="formulario" onSubmit={enviar}>
        <h2>Alterar senha</h2>
        <label>Senha atual
          <input type="password" autoComplete="current-password" required value={atual} onChange={e => setAtual(e.target.value)} />
        </label>
        <label>Nova senha (mínimo 8 caracteres)
          <input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={nova} onChange={e => setNova(e.target.value)} />
        </label>
        <label>Confirmar nova senha
          <input type="password" autoComplete="new-password" required value={confirmacao} onChange={e => setConfirmacao(e.target.value)} />
        </label>
        {msg && <p className={msg.erro ? 'erro' : 'sucesso'} role="status">{msg.texto}</p>}
        <button type="submit">Alterar senha</button>
      </form>
    </>
  );
}
