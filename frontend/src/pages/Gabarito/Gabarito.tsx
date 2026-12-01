import { useEffect, useState } from 'react';
import { api, type LinhaGabarito, type Questao } from '../../services/api';
import { useAuth } from '../../auth/AuthContext';
import { Alerta, Cabecalho, Vazio, resumo, type Mensagem } from '../../components/ui';

type ItemHistorico = { id: number; dataHora: string; questoes: number; legado?: boolean };

export default function Gabarito() {
  const podeEditar = useAuth().usuario!.permissoes.editar;
  const [disponiveis, setDisponiveis] = useState<Questao[]>([]);
  const [sel, setSel] = useState<Questao[]>([]);
  const [previa, setPrevia] = useState<LinhaGabarito[] | null>(null);
  const [historico, setHistorico] = useState<ItemHistorico[]>([]);
  const [msg, setMsg] = useState<Mensagem>(null);
  const [busca, setBusca] = useState('');
  const [gerando, setGerando] = useState(false);

  const carregarHistorico = () => api.historico().then(setHistorico).catch(e => setMsg({ texto: e.message, erro: true }));
  useEffect(() => {
    // Perfil de consulta vê apenas o histórico: não monta nem gera gabaritos.
    if (podeEditar) api.questoes(new URLSearchParams({ validado: 'true' })).then(setDisponiveis)
      .catch((e) => setMsg({ texto: e.message, erro: true }));
    carregarHistorico();
  }, [podeEditar]);

  const termo = busca.trim().toLowerCase();
  const livres = disponiveis.filter((q) => !sel.some((s) => s.id === q.id))
    .filter(q => !termo || q.enunciado.toLowerCase().includes(termo) || `q-${q.id}`.includes(termo) || String(q.id) === termo);
  const ids = sel.map((q) => q.id);

  function mover(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= sel.length) return;
    const n = [...sel]; [n[i], n[j]] = [n[j], n[i]];
    setSel(n); setPrevia(null);
  }
  const alterar = (n: Questao[]) => { setSel(n); setPrevia(null); };

  async function verPrevia() {
    try { setPrevia(await api.previa(ids)); setMsg(null); }
    catch (e) { setMsg({ texto: (e as Error).message, erro: true }); }
  }

  async function exportar() {
    setGerando(true);
    try {
      const g = await api.gerar(ids);
      setMsg({ texto: `Gabarito #${g.id} gerado.` });
      carregarHistorico();
      window.location.href = `/api/gabaritos/${g.id}/csv`;
    } catch (e) { setMsg({ texto: (e as Error).message, erro: true }); }
    finally { setGerando(false); }
  }

  return (
    <>
      <Cabecalho
        titulo={podeEditar ? 'Montar gabarito' : 'Gabaritos gerados'}
        descricao={podeEditar
          ? 'Escolha as questões validadas, defina a ordem e gere o arquivo CSV.'
          : 'Baixe os gabaritos já gerados pela coordenação.'}
      />
      <Alerta msg={msg} />

      {podeEditar && <div className="duas">
        <section className="cartao">
          <div className="cartao-cabecalho">
            <h2>Questões validadas</h2>
            <small>{livres.length} disponíveis</small>
          </div>
          <input aria-label="Buscar questão validada" placeholder="Buscar por texto ou número (ex.: 12)" value={busca}
            onChange={e => setBusca(e.target.value)} style={{ width: '100%', marginBottom: 8 }} />
          <div className="rolagem-lista">
            {livres.length === 0 && (
              <Vazio titulo={disponiveis.length ? 'Nenhuma questão disponível com esse filtro.' : 'Nenhuma questão validada disponível.'}>
                {!disponiveis.length && 'Valide questões na biblioteca para usá-las aqui.'}
              </Vazio>
            )}
            {livres.map((q) => (
              <div className="item-sel" key={q.id}>
                <span className="id">Q-{q.id}</span>
                <span className="texto" title={resumo(q.enunciado, 400)}>{resumo(q.enunciado, 120)}</span>
                <button className="sec pequeno" onClick={() => alterar([...sel, q])}>Adicionar</button>
              </div>
            ))}
          </div>
        </section>

        <section className="cartao">
          <div className="cartao-cabecalho">
            <h2>Gabarito atual</h2>
            <small>{sel.length} {sel.length === 1 ? 'questão' : 'questões'}</small>
          </div>
          {sel.length === 0 && <Vazio titulo="Nenhuma questão selecionada.">Adicione questões da lista ao lado.</Vazio>}
          <div className="rolagem-lista">
            {sel.map((q, i) => (
              <div className="item-sel" key={q.id}>
                <span className="ordem">{i + 1}</span>
                <span className="id">Q-{q.id}</span>
                <span className="texto" title={resumo(q.enunciado, 400)}>{resumo(q.enunciado, 80)}</span>
                <button className="fantasma icone" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
                <button className="fantasma icone" disabled={i === sel.length - 1} onClick={() => mover(i, 1)} aria-label="Descer">↓</button>
                <button className="perigo pequeno" onClick={() => alterar(sel.filter((s) => s.id !== q.id))}>Remover</button>
              </div>
            ))}
          </div>
          <div className="rodape-cartao">
            <button className="sec" disabled={!sel.length} onClick={verPrevia}>Prévia</button>
            <button disabled={!sel.length || gerando} onClick={exportar}>Gerar e exportar CSV</button>
          </div>
          {previa && (
            <div style={{ marginTop: 14 }}>
              <div className="secao-titulo">Prévia das respostas</div>
              <table>
                <thead><tr><th>Ordem</th><th>Questão</th><th>Letra</th></tr></thead>
                <tbody>{previa.map((l) => <tr key={l.ordem}><td>{l.ordem}</td><td>Q-{l.idQuestao}</td><td><strong>{l.letra}</strong></td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>}

      <section className="cartao tabela-cartao" style={{ marginTop: 20 }}>
        <div className="cartao-cabecalho"><h2>Histórico</h2><small>{historico.length} gerados</small></div>
        {historico.length === 0 ? <Vazio titulo="Nenhum gabarito gerado." /> : (
          <div className="rolagem">
            <table className="tabela-responsiva">
              <thead><tr><th>Gabarito</th><th>Gerado em</th><th>Questões</th><th>Situação</th><th></th></tr></thead>
              <tbody>
                {historico.map((h) => (
                  <tr key={h.id}>
                    <td><strong>#{h.id}</strong></td>
                    <td data-rotulo="Gerado em">{new Date(h.dataHora).toLocaleString('pt-BR')}</td>
                    <td data-rotulo="Questões">{h.questoes}</td>
                    <td data-rotulo="Situação">{h.legado
                      ? <span className="selo" title="Gerado antes da preservação das respostas: confira as letras.">Histórico antigo: confira as respostas preservadas.</span>
                      : <span className="selo ok">Respostas preservadas</span>}</td>
                    <td><div className="acoes-linha"><a className="botao sec pequeno" href={`/api/gabaritos/${h.id}/csv`}>Baixar CSV</a></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
