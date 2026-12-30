import { anoDe, rotuloMes } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { CATEGORIAS } from '../../compartilhado/formatacao/rotulos';
import { Campo, ValoresCampos } from '../../compartilhado/formularios/campos-form';
import { Parcelamento, ProvisaoAnual, Recorrencia } from '../../core/modelos/registros';
import { ultimaParcela } from '../../core/projecao/previstos';

export type AbaPlano = 'Recorrencias' | 'Parcelamentos' | 'Provisoes_Anuais';

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const categoria: Campo = {
  nome: 'categoria',
  rotulo: 'Categoria',
  tipo: 'texto',
  sugestoes: [...new Set([...CATEGORIAS.despesa, ...CATEGORIAS.receita])],
};
const reajuste: Campo = {
  nome: 'reajusteAnualPct',
  rotulo: 'Reajuste por ano (%)',
  tipo: 'percentual',
  min: -100,
  max: 1000,
  ajuda: 'Use 0 se o valor não muda.',
};
const anoBase: Campo = {
  nome: 'anoBase',
  rotulo: 'O valor informado vale para o ano',
  tipo: 'inteiro',
  min: 2000,
  max: 2100,
};

export const DEFINICOES: Record<
  AbaPlano,
  { titulo: string; novo: string; campos: Campo[]; iniciais: (hoje: string) => ValoresCampos }
> = {
  Recorrencias: {
    titulo: 'Fixas',
    novo: 'Nova conta fixa ou receita',
    campos: [
      {
        nome: 'tipo',
        rotulo: 'Tipo',
        tipo: 'opcao',
        opcoes: [
          { valor: 'despesa', rotulo: 'Despesa' },
          { valor: 'receita', rotulo: 'Receita' },
        ],
      },
      { nome: 'descricao', rotulo: 'Nome', tipo: 'texto' },
      categoria,
      { nome: 'valor', rotulo: 'Valor por mês (R$)', tipo: 'valor' },
      { nome: 'diaVencimento', rotulo: 'Dia do vencimento', tipo: 'inteiro', min: 1, max: 31 },
      { nome: 'dataInicio', rotulo: 'Começa em', tipo: 'data' },
      { nome: 'dataFim', rotulo: 'Termina em (opcional)', tipo: 'data', opcional: true },
      reajuste,
      anoBase,
    ],
    iniciais: (hoje) => ({
      tipo: 'despesa',
      dataInicio: hoje,
      reajusteAnualPct: 0,
      anoBase: anoDe(hoje),
    }),
  },
  Parcelamentos: {
    titulo: 'Parcelas',
    novo: 'Nova compra parcelada',
    campos: [
      { nome: 'descricao', rotulo: 'O que foi comprado', tipo: 'texto' },
      categoria,
      { nome: 'valorParcela', rotulo: 'Valor de cada parcela (R$)', tipo: 'valor' },
      { nome: 'totalParcelas', rotulo: 'Total de parcelas', tipo: 'inteiro', min: 1, max: 600 },
      { nome: 'mesPrimeiraParcela', rotulo: 'Mês da primeira parcela', tipo: 'mes' },
    ],
    iniciais: (hoje) => ({ mesPrimeiraParcela: hoje.slice(0, 7) }),
  },
  Provisoes_Anuais: {
    titulo: 'Anuais',
    novo: 'Novo gasto anual',
    campos: [
      { nome: 'descricao', rotulo: 'Nome (IPVA, seguro, IPTU…)', tipo: 'texto' },
      categoria,
      {
        nome: 'mesPrevisto',
        rotulo: 'Mês do pagamento',
        tipo: 'opcao',
        opcoes: MESES.map((m, i) => ({ valor: String(i + 1), rotulo: m })),
      },
      { nome: 'valorEstimado', rotulo: 'Valor estimado (R$)', tipo: 'valor' },
      reajuste,
      anoBase,
    ],
    iniciais: (hoje) => ({ mesPrevisto: '1', reajusteAnualPct: 0, anoBase: anoDe(hoje) + 1 }),
  },
};

export interface ItemPlano {
  id: string;
  titulo: string;
  detalhe: string;
  valor: string;
  registro: Recorrencia | Parcelamento | ProvisaoAnual;
}

export function paraItem(aba: AbaPlano, r: Recorrencia | Parcelamento | ProvisaoAnual): ItemPlano {
  if (aba === 'Recorrencias') {
    const x = r as Recorrencia;
    const fim = x.dataFim ? `, até ${rotuloMes(x.dataFim.slice(0, 7))}` : '';
    return {
      id: x.id,
      titulo: x.descricao,
      detalhe: `${x.tipo === 'receita' ? 'Receita' : x.categoria} · dia ${x.diaVencimento}${fim}`,
      valor: reais(x.valor),
      registro: x,
    };
  }
  if (aba === 'Parcelamentos') {
    const x = r as Parcelamento;
    return {
      id: x.id,
      titulo: x.descricao,
      detalhe: `${x.totalParcelas}x, de ${rotuloMes(x.mesPrimeiraParcela)} a ${rotuloMes(ultimaParcela(x))}`,
      valor: reais(x.valorParcela),
      registro: x,
    };
  }
  const x = r as ProvisaoAnual;
  return {
    id: x.id,
    titulo: x.descricao,
    detalhe: `Todo ${MESES[x.mesPrevisto - 1].toLowerCase()}, desde ${x.anoBase}`,
    valor: reais(x.valorEstimado),
    registro: x,
  };
}
