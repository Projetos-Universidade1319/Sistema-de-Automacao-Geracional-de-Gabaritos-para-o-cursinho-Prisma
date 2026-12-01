// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { api, EVENTO_SESSAO_EXPIRADA, type Perfil, type Usuario, type UsuarioSessao } from './services/api';

vi.mock('./services/api', async (original) => ({ ...await original<object>(), api: {
  questoes: vi.fn(), duplicadas: vi.fn(), disciplinas: vi.fn(), dificuldades: vi.fn(), temas: vi.fn(),
  historico: vi.fn(), login: vi.fn(), logout: vi.fn(), sessao: vi.fn(), alterarSenha: vi.fn(),
  usuarios: vi.fn(), criarUsuario: vi.fn(), atualizarUsuario: vi.fn(), redefinirSenha: vi.fn(),
} }));

const sessao = (perfil: Perfil, id = 1): { usuario: UsuarioSessao; expiraEm: string } => ({
  expiraEm: '2026-12-01T20:00:00Z',
  usuario: { id, nome: `Pessoa ${perfil}`, email: `${perfil}@t.org`, perfil,
    permissoes: { editar: perfil !== 'consulta', administrar: perfil === 'administrador' } },
});
const naoLogado = () => vi.mocked(api.sessao).mockRejectedValue(new Error('Sessão expirada ou inválida'));
const usuario = (extra: Partial<Usuario> = {}): Usuario => ({ id: 2, nome: 'Maria', email: 'maria@t.org',
  perfil: 'coordenador', ativo: true, dtCriacao: '2026-11-30T10:00:00Z', ultimoAcesso: null, ...extra });

function app(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.questoes).mockResolvedValue([]);
  vi.mocked(api.duplicadas).mockResolvedValue([]);
  vi.mocked(api.disciplinas).mockResolvedValue([]);
  vi.mocked(api.temas).mockResolvedValue([]);
  vi.mocked(api.historico).mockResolvedValue([]);
  vi.mocked(api.logout).mockResolvedValue(undefined);
  vi.mocked(api.usuarios).mockResolvedValue([usuario({ id: 1, nome: 'Pessoa administrador', email: 'administrador@t.org', perfil: 'administrador' }), usuario()]);
});
afterEach(cleanup);

describe('Login e sessão', () => {
  it('sem sessão, qualquer rota protegida leva ao login', async () => {
    naoLogado();
    app('/gabarito');
    expect(await screen.findByText('Entrar no PRISMA')).toBeTruthy();
    expect(screen.queryByText('Biblioteca')).toBeNull();
    expect(screen.queryByText(/Sua sessão expirou/)).toBeNull();
  });

  it('login válido abre a página pedida originalmente', async () => {
    naoLogado();
    vi.mocked(api.login).mockResolvedValue(sessao('coordenador'));
    app('/gabarito');
    fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: 'c@t.org' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha-forte-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('heading', { name: 'Montar gabarito' })).toBeTruthy();
    expect(api.login).toHaveBeenCalledWith('c@t.org', 'senha-forte-1');
    expect(screen.getByTitle('Minha conta').textContent).toBe('PCPessoa coordenadorCoordenador');
  });

  it('credenciais inválidas mostram a mensagem da API e limpam a senha', async () => {
    naoLogado();
    vi.mocked(api.login).mockRejectedValue(new Error('E-mail ou senha inválidos'));
    app('/login');
    fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: 'x@t.org' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('E-mail ou senha inválidos')).toBeTruthy();
    expect((screen.getByLabelText('Senha') as HTMLInputElement).value).toBe('');
  });

  it('sessão expirada durante o uso volta ao login com aviso', async () => {
    vi.mocked(api.sessao).mockResolvedValue(sessao('coordenador'));
    app('/');
    await screen.findByRole('heading', { name: 'Biblioteca de questões' });
    act(() => { window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA)); });
    expect(await screen.findByText('Sua sessão expirou ou foi encerrada. Entre novamente.')).toBeTruthy();
  });

  it('Sair encerra a sessão no servidor e volta ao login', async () => {
    vi.mocked(api.sessao).mockResolvedValue(sessao('coordenador'));
    app('/');
    fireEvent.click(await screen.findByText('Sair'));
    expect(await screen.findByText('Entrar no PRISMA')).toBeTruthy();
    expect(api.logout).toHaveBeenCalled();
  });
});

describe('Navegação por perfil', () => {
  it('administrador vê o menu Usuários', async () => {
    vi.mocked(api.sessao).mockResolvedValue(sessao('administrador'));
    app('/');
    expect(await screen.findByText('Usuários')).toBeTruthy();
    expect(screen.getByText('Nova questão')).toBeTruthy();
  });

  it('consulta não vê cadastro nem administração', async () => {
    vi.mocked(api.sessao).mockResolvedValue(sessao('consulta'));
    app('/');
    await screen.findByText('Gabaritos');
    expect(screen.queryByText('Nova questão')).toBeNull();
    expect(screen.queryByText('Usuários')).toBeNull();
  });

  it('não administrador que acessa /admin/usuarios pelo endereço é barrado', async () => {
    vi.mocked(api.sessao).mockResolvedValue(sessao('coordenador'));
    app('/admin/usuarios');
    expect(await screen.findByText('Acesso restrito a administradores.')).toBeTruthy();
    expect(api.usuarios).not.toHaveBeenCalled();
  });
});

describe('Área administrativa de usuários', () => {
  beforeEach(() => { vi.mocked(api.sessao).mockResolvedValue(sessao('administrador')); });

  it('lista usuários e impede ações destrutivas sobre a própria conta', async () => {
    app('/admin/usuarios');
    expect(await screen.findByText('Pessoa administrador (você)')).toBeTruthy();
    expect(screen.getByText('maria@t.org')).toBeTruthy();
    expect(screen.queryByLabelText('Desativar Pessoa administrador')).toBeNull();
    expect(screen.getByLabelText('Desativar Maria')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Editar Pessoa administrador'));
    expect((screen.getByLabelText('Perfil') as HTMLSelectElement).disabled).toBe(true);
  });

  it('cadastra usuário com perfil escolhido', async () => {
    vi.mocked(api.criarUsuario).mockResolvedValue(usuario({ id: 3 }));
    app('/admin/usuarios');
    await screen.findByText('maria@t.org');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'João' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'joao@t.org' } });
    fireEvent.change(screen.getByLabelText('Perfil'), { target: { value: 'consulta' } });
    fireEvent.change(screen.getByLabelText(/Senha inicial/), { target: { value: 'senha-joao-1' } });
    fireEvent.click(screen.getByText('Cadastrar'));
    await screen.findByText(/joao@t.org cadastrado/);
    expect(api.criarUsuario).toHaveBeenCalledWith({ nome: 'João', email: 'joao@t.org', perfil: 'consulta', senha: 'senha-joao-1' });
    expect(api.usuarios).toHaveBeenCalledTimes(2);
  });

  it('edita usuário existente e mostra erros da API', async () => {
    vi.mocked(api.atualizarUsuario).mockRejectedValueOnce(new Error('Já existe um usuário com este e-mail'));
    app('/admin/usuarios');
    fireEvent.click(await screen.findByLabelText('Editar Maria'));
    expect(screen.getByText('Editar usuário')).toBeTruthy();
    expect(screen.queryByLabelText(/Senha inicial/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Perfil'), { target: { value: 'administrador' } });
    fireEvent.click(screen.getByText('Salvar alterações'));
    expect(await screen.findByText('Já existe um usuário com este e-mail')).toBeTruthy();
    vi.mocked(api.atualizarUsuario).mockResolvedValue(usuario({ perfil: 'administrador' }));
    fireEvent.click(screen.getByText('Salvar alterações'));
    await screen.findByText('Usuário atualizado.');
    expect(api.atualizarUsuario).toHaveBeenLastCalledWith(2, { nome: 'Maria', email: 'maria@t.org', perfil: 'administrador' });
  });

  it('desativa conta e redefine senha', async () => {
    vi.mocked(api.atualizarUsuario).mockResolvedValue(usuario({ ativo: false }));
    vi.mocked(api.redefinirSenha).mockResolvedValue(undefined);
    app('/admin/usuarios');
    fireEvent.click(await screen.findByLabelText('Desativar Maria'));
    await screen.findByText(/Maria desativado/);
    expect(api.atualizarUsuario).toHaveBeenCalledWith(2, { ativo: false });
    fireEvent.click(screen.getByLabelText('Redefinir senha de Maria'));
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: 'senha-nova-1' } });
    fireEvent.click(screen.getByText('Confirmar nova senha'));
    await screen.findByText(/Senha redefinida/);
    expect(api.redefinirSenha).toHaveBeenCalledWith(2, 'senha-nova-1');
  });
});

describe('Minha conta', () => {
  beforeEach(() => { vi.mocked(api.sessao).mockResolvedValue(sessao('consulta')); });
  const preencher = (atual: string, nova: string, confirmacao: string) => {
    fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: atual } });
    fireEvent.change(screen.getByLabelText(/^Nova senha/), { target: { value: nova } });
    fireEvent.change(screen.getByLabelText('Confirmar nova senha'), { target: { value: confirmacao } });
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
  };

  it('confere a confirmação antes de enviar', async () => {
    app('/conta');
    await screen.findByText('Minha conta');
    preencher('atual-123', 'nova-senha-1', 'diferente-1');
    expect(await screen.findByText('A confirmação não confere com a nova senha.')).toBeTruthy();
    expect(api.alterarSenha).not.toHaveBeenCalled();
  });

  it('altera a senha e informa o encerramento das outras sessões', async () => {
    vi.mocked(api.alterarSenha).mockResolvedValue(undefined);
    app('/conta');
    await screen.findByText('Minha conta');
    preencher('atual-123', 'nova-senha-1', 'nova-senha-1');
    await waitFor(() => expect(api.alterarSenha).toHaveBeenCalledWith('atual-123', 'nova-senha-1'));
    expect(await screen.findByText(/Senha alterada/)).toBeTruthy();
  });

  it('senha atual incorreta é apresentada', async () => {
    vi.mocked(api.alterarSenha).mockRejectedValue(new Error('Senha atual incorreta'));
    app('/conta');
    await screen.findByText('Minha conta');
    preencher('errada', 'nova-senha-1', 'nova-senha-1');
    expect(await screen.findByText('Senha atual incorreta')).toBeTruthy();
  });
});
