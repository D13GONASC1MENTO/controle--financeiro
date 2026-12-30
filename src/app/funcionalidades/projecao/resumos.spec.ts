import { VALORES_INICIAIS } from '../../core/modelos/configuracoes-iniciais';
import { Recorrencia } from '../../core/modelos/registros';
import { projetar } from '../../core/projecao/motor';
import { categorias, secoesDoMes } from './resumos';

const conta = (
  id: string,
  tipo: 'receita' | 'despesa',
  categoria: string,
  valor: number,
): Recorrencia => ({
  id,
  tipo,
  categoria,
  descricao: id,
  valor,
  diaVencimento: 5,
  dataInicio: '2027-01-01',
  dataFim: null,
  reajusteAnualPct: 0,
  anoBase: 2027,
  updatedAt: '',
  syncStatus: 'synced',
  deleted: false,
});

describe('detalhamento', () => {
  const meses = projetar(
    {
      lancamentos: [],
      parcelamentos: [],
      provisoes: [],
      recorrencias: [
        conta('Salário', 'receita', 'Salário', 1000),
        conta('Aluguel', 'despesa', 'Moradia', 600),
        conta('Luz', 'despesa', 'Casa', 200),
      ],
      configuracao: { ...VALORES_INICIAIS, anoFinalProjecao: 2027 },
    },
    false,
    '2027-01-01',
  ).meses;

  it('separa o mês em seções cujos totais batem com o mês', () => {
    const secoes = secoesDoMes(meses[0]);
    expect(secoes.map((s) => [s.titulo, s.total])).toEqual([
      ['Receitas', 100_000],
      ['Fixas', 80_000],
    ]);
  });

  it('ordena categorias e soma o ano', () => {
    const lista = categorias(meses);
    expect(lista.map((c) => [c.categoria, c.pct])).toEqual([
      ['Moradia', 75],
      ['Casa', 25],
    ]);
    expect(lista[0].linhas).toEqual([{ descricao: 'Aluguel', centavos: 720_000, vezes: 12 }]);
  });
});
