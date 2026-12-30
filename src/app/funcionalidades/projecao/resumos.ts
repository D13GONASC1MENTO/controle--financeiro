/** Contas puras que alimentam os gráficos e as listas de detalhe. */
import { CORES } from '../../compartilhado/grafico/grafico';
import { MesProjetado } from '../../core/projecao/motor';
import { Grupo, Movimento } from '../../core/projecao/previstos';

export const GRUPOS: { grupo: Grupo; rotulo: string; cor: string }[] = [
  { grupo: 'fixo', rotulo: 'Fixas', cor: CORES.azul },
  { grupo: 'parcela', rotulo: 'Parcelas', cor: CORES.laranja },
  { grupo: 'provisao', rotulo: 'Anuais', cor: CORES.verde },
  { grupo: 'avulso', rotulo: 'Avulsas', cor: CORES.amarelo },
];

export interface Linha {
  descricao: string;
  centavos: number;
  vezes: number;
}

export interface Secao {
  titulo: string;
  total: number;
  linhas: Linha[];
}

/** Junta movimentos de mesmo nome e ordena do maior para o menor. */
export function agrupar(itens: Movimento[]): Linha[] {
  const soma = new Map<string, Linha>();
  for (const m of itens) {
    const linha = soma.get(m.descricao) ?? { descricao: m.descricao, centavos: 0, vezes: 0 };
    linha.centavos += m.centavos;
    linha.vezes++;
    soma.set(m.descricao, linha);
  }
  return [...soma.values()].sort((a, b) => b.centavos - a.centavos);
}

/** Receitas e, depois, as despesas por grupo, só com o que existe no mês. */
export function secoesDoMes(mes: MesProjetado): Secao[] {
  const secao = (titulo: string, itens: Movimento[]): Secao => ({
    titulo,
    total: itens.reduce((s, m) => s + m.centavos, 0),
    linhas: agrupar(itens),
  });
  return [
    secao(
      'Receitas',
      mes.itens.filter((m) => m.tipo === 'receita'),
    ),
    ...GRUPOS.map((g) =>
      secao(
        g.rotulo,
        mes.itens.filter((m) => m.tipo === 'despesa' && m.grupo === g.grupo),
      ),
    ),
  ].filter((s) => s.linhas.length);
}

export interface Categoria {
  categoria: string;
  centavos: number;
  pct: number;
  cor: string;
  linhas: Linha[];
}

/** Todas as categorias, da maior para a menor. Da sexta em diante dividem o cinza. */
export function categorias(meses: MesProjetado[]): Categoria[] {
  const porCategoria = new Map<string, Movimento[]>();
  for (const m of meses.flatMap((x) => x.itens)) {
    if (m.tipo !== 'despesa') continue;
    const lista = porCategoria.get(m.categoria) ?? [];
    lista.push(m);
    porCategoria.set(m.categoria, lista);
  }
  const total = meses.reduce((s, m) => s + m.despesas, 0);
  const cores = [CORES.azul, CORES.laranja, CORES.verde, CORES.amarelo, CORES.rosa];
  return [...porCategoria]
    .map(([categoria, itens]) => ({
      categoria,
      itens,
      centavos: itens.reduce((s, m) => s + m.centavos, 0),
    }))
    .sort((a, b) => b.centavos - a.centavos)
    .map(({ categoria, itens, centavos }, i) => ({
      categoria,
      centavos,
      pct: Math.round((centavos / total) * 100),
      cor: cores[i] ?? CORES.cinza,
      linhas: agrupar(itens),
    }));
}
