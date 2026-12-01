import type { ReactNode } from 'react';

export type Mensagem = { texto: string; erro?: boolean } | null;

/** Mensagem de resultado (sucesso ou erro) anunciada a leitores de tela. */
export function Alerta({ msg }: { msg: Mensagem }) {
  if (!msg) return null;
  return <div className={`alerta ${msg.erro ? 'erro' : 'sucesso'}`} role="status">{msg.texto}</div>;
}

export function Cabecalho({ titulo, descricao, acoes, antes }: {
  titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode; antes?: ReactNode;
}) {
  return (
    <div className="cabecalho">
      <div>
        {antes}
        <h1>{titulo}</h1>
        {descricao && <p>{descricao}</p>}
      </div>
      {acoes && <div className="acoes">{acoes}</div>}
    </div>
  );
}

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return <div className="vazio"><strong>{titulo}</strong>{children}</div>;
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes.at(-1)![0] : '')).toUpperCase();
}

/** Texto curto para listas: troca imagens em Markdown por um marcador e normaliza espaços. */
export function resumo(texto: string, limite = 200) {
  const limpo = texto.replace(/!\[[^\]]*\]\([^)]*\)/g, '[imagem]').replace(/\s+/g, ' ').trim();
  return limpo.length > limite ? `${limpo.slice(0, limite)}…` : limpo;
}

export function Paginacao({ pagina, total, porPagina, mudar }: {
  pagina: number; total: number; porPagina: number; mudar: (p: number) => void;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas === 1) return null;
  const inicio = (pagina - 1) * porPagina + 1;
  return (
    <nav className="paginacao" aria-label="Paginação">
      <small>Mostrando {inicio}–{Math.min(total, pagina * porPagina)} de {total}</small>
      <div className="barra">
        <button className="sec pequeno" disabled={pagina <= 1} onClick={() => mudar(pagina - 1)}>← Anterior</button>
        <small>Página {pagina} de {paginas}</small>
        <button className="sec pequeno" disabled={pagina >= paginas} onClick={() => mudar(pagina + 1)}>Próxima →</button>
      </div>
    </nav>
  );
}
