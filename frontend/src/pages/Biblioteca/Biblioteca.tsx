import { useCallback, useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api, type Opcao, type Questao } from '../../services/api';
import { useAuth } from '../../auth/AuthContext';
import { Alerta, Cabecalho, Paginacao, Vazio, resumo, type Mensagem } from '../../components/ui';

const POR_PAGINA = 20;

export default function Biblioteca() {
  const [questoes, setQuestoes] = useState<Questao[]>([]);
  const [disciplinas, setDisciplinas] = useState<Opcao[]>([]);
  const [temas, setTemas] = useState<Opcao[]>([]);
  const [duplicadas, setDuplicadas] = useState<Set<number>>(new Set());
  const [f, setF] = useState({ busca: '', disciplina: '', tema: '', validado: '' });
  const [ano, setAno] = useState('2023');
  const [msg, setMsg] = useState<Mensagem>(null);
  const [importando, setImportando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [pagina, setPagina] = useState(1);
  const versao = useRef(0);
  const podeEditar = useAuth().usuario!.permissoes.editar;

  const carregar = useCallback(async () => {
    const atual = ++versao.current;
    const qs = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && qs.set(k, v));
    try {
      const [lista, duplicadas] = await Promise.all([api.questoes(qs), api.duplicadas()]);
      if (atual !== versao.current) return;
      setQuestoes(lista); setDuplicadas(new Set(duplicadas.flat()));
    } catch (e) { setMsg({ texto: (e as Error).message, erro: true }); }
    finally { if (atual === versao.current) setCarregando(false); }
  }, [f]);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { setPagina(1); }, [f]);
  useEffect(() => { api.disciplinas().then(setDisciplinas).catch(e => setMsg({ texto: e.message, erro: true })); }, []);
  useEffect(() => {
    let ativo = true;
    api.temas(f.disciplina ? Number(f.disciplina) : undefined).then(t => { if (ativo) setTemas(t); }).catch(e => setMsg({ texto: e.message, erro: true }));
    return () => { ativo = false; };
  }, [f.disciplina]);

  async function importar() {
    setImportando(true); setMsg({ texto: 'Importando… (a API limita 1 requisição/s; pode demorar)' });
    try {
      const r = await api.importarEnem(Number(ano));
      setMsg({ texto: [`Importadas: ${r.importadas}; já existentes: ${r.ignoradas}`, ...(r.avisos ?? [])].join(' '), erro: !!r.avisos?.length });
      carregar();
    } catch (e) { setMsg({ texto: `Falha na importação: ${(e as Error).message}. Use o cadastro manual.`, erro: true }); }
    finally { setImportando(false); }
  }

  const validadas = questoes.filter(q => q.validado).length;
  const filtrando = Object.values(f).some(Boolean);
  const visiveis = questoes.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  return (
    <>
      <Cabecalho
        titulo="Biblioteca de questões"
        descricao={podeEditar ? 'Importe, cadastre e revise as questões antes de usá-las nos gabaritos.' : 'Consulte as questões cadastradas.'}
        acoes={podeEditar && <Link className="botao" to="/revisao">Cadastrar manualmente</Link>}
      />

      <Alerta msg={msg} />

      <div className="pilha">
        {podeEditar && (
          <section className="cartao">
            <div className="cartao-cabecalho">
              <div>
                <h2>Importar prova do ENEM</h2>
                <small>As questões chegam pendentes, com tema "A classificar", e precisam de revisão.</small>
              </div>
            </div>
            <div className="importar">
              <input type="number" value={ano} onChange={(e) => setAno(e.target.value)} aria-label="Ano da prova" min={1998} max={2100} />
              <button onClick={importar} disabled={importando}>Importar ENEM (enem.dev)</button>
              {importando && <small>Isso pode levar alguns minutos…</small>}
            </div>
          </section>
        )}

        <section className="cartao">
          <div className="filtros">
            <input aria-label="Buscar no enunciado" placeholder="Buscar no enunciado" value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} />
            <select aria-label="Filtrar disciplina" value={f.disciplina} onChange={(e) => setF({ ...f, disciplina: e.target.value, tema: '' })}>
              <option value="">Todas as disciplinas</option>
              {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </select>
            <select aria-label="Filtrar tema" value={f.tema} onChange={(e) => setF({ ...f, tema: e.target.value })}>
              <option value="">Todos os temas</option>
              {f.disciplina
                ? temas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)
                // Sem disciplina, agrupa por disciplina: senão temas homônimos
                // (um "A classificar" por disciplina) ficam indistinguíveis.
                : disciplinas.map((d) => {
                  const doGrupo = temas.filter((t) => t.idDisciplina === d.id);
                  return doGrupo.length > 0 && (
                    <optgroup key={d.id} label={d.nome}>
                      {doGrupo.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                    </optgroup>
                  );
                })}
            </select>
            <select aria-label="Filtrar validação" value={f.validado} onChange={(e) => setF({ ...f, validado: e.target.value })}>
              <option value="">Qualquer estado</option>
              <option value="true">Validadas</option>
              <option value="false">Pendentes</option>
            </select>
          </div>
        </section>

        <section className="cartao">
          <div className="cartao-cabecalho">
            <div className="resumo">
              <span className="selo neutro">{questoes.length} {filtrando ? 'encontradas' : 'questões'}</span>
              <span className="selo ok">{validadas} validadas</span>
              <span className="selo">{questoes.length - validadas} pendentes</span>
            </div>
            {filtrando && <button className="fantasma pequeno" onClick={() => setF({ busca: '', disciplina: '', tema: '', validado: '' })}>Limpar filtros</button>}
          </div>

          {carregando && <p className="carregando" role="status">Carregando questões…</p>}
          {!carregando && questoes.length === 0 && (
            <Vazio titulo="Nenhuma questão encontrada.">
              {filtrando ? 'Ajuste ou limpe os filtros.' : podeEditar && 'Importe uma prova do ENEM ou cadastre uma questão.'}
            </Vazio>
          )}
          <div className="lista">
            {visiveis.map((q) => (
              <article className="item-questao" key={q.id}>
                <div className="corpo">
                  <div className="linha">
                    <span className="id">Q-{q.id}</span>
                    <span className={`selo ${q.validado ? 'ok' : ''}`}>{q.validado ? 'Validada' : 'Pendente'}</span>
                    {duplicadas.has(q.id) && <span className="selo perigo">Possível duplicada</span>}
                    {q.alternativas.length < 2 && <span className="selo neutro">Incompleta</span>}
                  </div>
                  <p>{resumo(q.enunciado)}</p>
                  <small>{q.disciplina ?? 'Sem disciplina'} · {q.tema ?? 'Sem tema'} · {q.dificuldade ?? 'Sem dificuldade'} · origem {q.origem}</small>
                </div>
                <Link className="botao sec pequeno" to={`/revisao/${q.id}`}>{podeEditar ? 'Revisar' : 'Detalhes'}</Link>
              </article>
            ))}
          </div>
          <Paginacao pagina={pagina} total={questoes.length} porPagina={POR_PAGINA} mudar={(p) => { setPagina(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </section>
      </div>
    </>
  );
}
