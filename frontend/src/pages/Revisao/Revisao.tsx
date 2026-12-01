import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Alternativa, type Opcao } from '../../services/api';
import Conteudo from '../../components/Conteudo';
import { useAuth } from '../../auth/AuthContext';
import { Alerta, Cabecalho, type Mensagem } from '../../components/ui';

const LETRAS = 'ABCDEFGHIJ';
const vazia = (): Alternativa[] => ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: '', correta: false }));

export default function Revisao() {
  const { id } = useParams();
  const nav = useNavigate();
  const podeEditar = useAuth().usuario!.permissoes.editar;
  const [enunciado, setEnunciado] = useState('');
  const [alts, setAlts] = useState<Alternativa[]>(vazia());
  const [disc, setDisc] = useState('');
  const [tema, setTema] = useState('');
  const [dif, setDif] = useState('');
  const [origem, setOrigem] = useState('');
  const [disciplinas, setDisciplinas] = useState<Opcao[]>([]);
  const [temas, setTemas] = useState<Opcao[]>([]);
  const [dificuldades, setDificuldades] = useState<Opcao[]>([]);
  const [validado, setValidado] = useState(false);
  const [msg, setMsg] = useState<Mensagem>(null);
  const [pendencias, setPendencias] = useState<string[]>([]);
  const [nomeTema, setNomeTema] = useState('');
  const [salvando, setSalvando] = useState(false);
  const erro = (e: Error) => setMsg({ texto: e.message, erro: true });

  useEffect(() => {
    api.disciplinas().then(setDisciplinas).catch(erro);
    api.dificuldades().then(setDificuldades).catch(erro);
  }, []);
  useEffect(() => {
    // Sem disciplina não há tema a escolher: listar todos misturaria temas homônimos
    // de disciplinas diferentes (ex.: um "A classificar" por disciplina).
    if (!disc) { setTemas([]); return; }
    let ativo = true;
    api.temas(Number(disc)).then(t => { if (ativo) setTemas(t); }).catch(erro);
    return () => { ativo = false; };
  }, [disc]);
  useEffect(() => {
    setMsg(null); setPendencias([]); setNomeTema('');
    if (!id) {
      setEnunciado(''); setAlts(vazia()); setDisc(''); setTema(''); setDif(''); setValidado(false); setOrigem('');
      return;
    }
    let ativo = true;
    api.questao(Number(id)).then((q) => {
      if (!ativo) return;
      setEnunciado(q.enunciado); setValidado(q.validado); setOrigem(q.origem);
      setAlts(q.alternativas.length ? q.alternativas : vazia());
      setDisc(q.idDisciplina ? String(q.idDisciplina) : '');
      setTema(q.idTema ? String(q.idTema) : '');
      setDif(q.idDificuldade ? String(q.idDificuldade) : '');
    }).catch((e) => setMsg({ texto: e.message, erro: true }));
    return () => { ativo = false; };
  }, [id]);

  const corpo = () => ({
    enunciado,
    idTema: tema ? Number(tema) : null,
    idDificuldade: dif ? Number(dif) : null,
    alternativas: alts.filter((a) => a.texto.trim()),
  });

  function marcar(letra: string) { setAlts(alts.map((a) => ({ ...a, correta: a.letra === letra }))); }
  function mudar(letra: string, texto: string) { setAlts(alts.map((a) => (a.letra === letra ? { ...a, texto } : a))); }
  // Remove e reletra em sequência (A, B, C…), mantendo a marcação de correta.
  function remover(letra: string) {
    setAlts(alts.filter((a) => a.letra !== letra).map((a, i) => ({ ...a, letra: LETRAS[i] })));
  }

  async function salvar(depoisValidar: boolean) {
    if (salvando) return;
    setSalvando(true);
    setMsg(null); setPendencias([]);
    try {
      const q = id ? await api.atualizar(Number(id), corpo()) : await api.criar(corpo());
      setValidado(false);
      if (depoisValidar) {
        const r = await api.validar(q.id);
        setValidado(r.validado); setPendencias(r.pendencias);
        if (!r.validado) { if (!id) nav(`/revisao/${q.id}`); return; }
      }
      setMsg({ texto: depoisValidar ? 'Questão salva e validada.' : 'Questão salva (validação pendente).' });
      if (!id) nav(`/revisao/${q.id}`); else if (depoisValidar) nav('/');
    } catch (e) { setMsg({ texto: (e as Error).message, erro: true }); }
    finally { setSalvando(false); }
  }
  async function criarTema() {
    try {
      const t = await api.criarTema(Number(disc), nomeTema.trim());
      setTemas(await api.temas(Number(disc))); setTema(String(t.id)); setNomeTema('');
      setMsg({ texto: 'Tema criado.' });
    } catch (e) { erro(e as Error); }
  }

  // Perfil de consulta: o formulário vira somente leitura; o backend também recusa qualquer gravação.
  if (!podeEditar && !id) return <div className="alerta erro" role="alert">Seu perfil permite apenas consulta.</div>;

  const preenchidas = alts.filter(a => a.texto.trim());
  const nomeTemaAtual = temas.find(t => String(t.id) === tema)?.nome;
  const checklist: [string, boolean][] = [
    ['Enunciado preenchido', !!enunciado.trim()],
    ['Tema definido e classificado', !!tema && nomeTemaAtual !== 'A classificar'],
    ['Dificuldade definida', !!dif],
    ['Ao menos duas alternativas', preenchidas.length >= 2],
    ['Uma alternativa marcada como correta', preenchidas.filter(a => a.correta).length === 1],
  ];

  return (
    <>
      <Cabecalho
        antes={<Link className="voltar" to="/">← Biblioteca</Link>}
        titulo={id ? `${podeEditar ? 'Revisar' : 'Detalhes da'} questão Q-${id}` : 'Nova questão'}
        descricao={id ? (
          <span className="barra">
            <span className={`selo ${validado ? 'ok' : ''}`}>{validado ? 'validada' : 'pendente'}</span>
            {origem && <small>origem {origem}</small>}
          </span>
        ) : 'Cadastre o enunciado, as alternativas e a classificação. A questão começa pendente.'}
      />

      <Alerta msg={msg} />
      {pendencias.length > 0 && (
        <div className="alerta erro" role="alert">
          <div><strong>A questão ainda não pode ser validada:</strong>
            <ul>{pendencias.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        </div>
      )}

      <fieldset className="campos" disabled={!podeEditar}>
        <div className="grade">
          <div className="pilha">
            <section className="cartao">
              <div className="campo">
                <label htmlFor="enunciado">Enunciado</label>
                <textarea id="enunciado" rows={8} value={enunciado} onChange={(e) => setEnunciado(e.target.value)} />
                {podeEditar && <span className="ajuda">Para incluir uma imagem, use ![](endereço-da-imagem).</span>}
              </div>
              {enunciado.includes('![') && (
                <div className="previa-conteudo">
                  <div className="secao-titulo">Pré-visualização</div>
                  <Conteudo texto={enunciado} />
                </div>
              )}
            </section>

            <section className="cartao">
              <div className="cartao-cabecalho">
                <h2>Alternativas</h2>
                <small>{podeEditar ? 'Marque a alternativa correta' : 'A alternativa correta está destacada'}</small>
              </div>
              {alts.map((a) => (
                <div className={`alt ${a.correta ? 'correta' : ''}`} key={a.letra}>
                  <input type="radio" name="correta" checked={a.correta} onChange={() => marcar(a.letra)} aria-label={`Correta: ${a.letra}`} />
                  <span className="letra" aria-hidden="true">{a.letra}</span>
                  <input type="text" aria-label={`Texto da alternativa ${a.letra}`} value={a.texto}
                    placeholder="Texto da alternativa" onChange={(e) => mudar(a.letra, e.target.value)} />
                  {a.correta && <span className="selo ok">Correta</span>}
                  {podeEditar && alts.length > 2 && (
                    <button type="button" className="remover" onClick={() => remover(a.letra)}
                      aria-label={`Remover alternativa ${a.letra}`} title="Remover alternativa">×</button>
                  )}
                </div>
              ))}
              {alts.filter(a => a.texto.includes('![')).map(a => (
                <div className="previa-conteudo" key={a.letra}>
                  <div className="secao-titulo">Alternativa {a.letra}</div>
                  <Conteudo texto={a.texto} />
                </div>
              ))}
              {podeEditar && alts.length < LETRAS.length && (
                <button className="fantasma pequeno" onClick={() => setAlts([...alts, { letra: [...LETRAS].find(l => !alts.some(a => a.letra === l))!, texto: '', correta: false }])}>
                  + alternativa
                </button>
              )}
            </section>
          </div>

          <aside className="pilha">
            <section className="cartao classificacao">
              <h2>Classificação</h2>
              <div className="campo">
                <label htmlFor="disciplina">Disciplina</label>
                <select id="disciplina" value={disc} onChange={(e) => { setDisc(e.target.value); setTema(''); }}>
                  <option value="">Selecione…</option>
                  {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
              </div>
              <div className="campo">
                <label htmlFor="tema">Tema</label>
                <select id="tema" value={tema} onChange={(e) => setTema(e.target.value)} disabled={!disc}>
                  <option value="">{disc ? 'Selecione…' : 'Escolha a disciplina primeiro'}</option>
                  {temas.filter((t) => t.nome !== 'A classificar' || String(t.id) === tema)
                    .map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </select>
              </div>
              {podeEditar && (
                <div className="novo-tema">
                  <input aria-label="Nome do novo tema" value={nomeTema} maxLength={120} onChange={e => setNomeTema(e.target.value)}
                    placeholder={disc ? 'Nome do novo tema' : 'Escolha a disciplina para criar tema'} />
                  <button className="sec pequeno" disabled={!disc || !nomeTema.trim()} onClick={criarTema}>Criar tema</button>
                </div>
              )}
              <div className="campo">
                <label htmlFor="dificuldade">Dificuldade</label>
                <select id="dificuldade" value={dif} onChange={(e) => setDif(e.target.value)}>
                  <option value="">Selecione…</option>
                  {dificuldades.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
              </div>
            </section>

            {podeEditar && (
              <section className="cartao">
                <h2>Requisitos para validar</h2>
                <ul className="checklist">
                  {checklist.map(([texto, ok]) => (
                    <li key={texto} className={ok ? 'ok' : ''}><span aria-hidden="true">{ok ? '✓' : '○'}</span> {texto}</li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </fieldset>

      <div className="barra-acoes">
        <div>
          <button className="sec" onClick={() => nav('/')}>Voltar</button>
          <span className="espaco" />
          {podeEditar && <>
            <button className="sec" disabled={salvando} onClick={() => salvar(false)}>Salvar</button>
            <button disabled={salvando} onClick={() => salvar(true)}>Salvar e validar</button>
          </>}
        </div>
      </div>
    </>
  );
}
