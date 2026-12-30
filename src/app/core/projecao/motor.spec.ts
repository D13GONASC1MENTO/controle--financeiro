import { VALORES_INICIAIS } from '../modelos/configuracoes-iniciais';
import {
  Lancamento,
  Parcelamento,
  ProvisaoAnual,
  Recorrencia,
  RegistroBase,
} from '../modelos/registros';
import { DadosProjecao, projetar } from './motor';
import { previstosDoMes } from './previstos';

const base = (id: string): RegistroBase => ({
  id,
  updatedAt: '2026-12-01T00:00:00.000Z',
  syncStatus: 'synced',
  deleted: false,
});
const salario: Recorrencia = {
  ...base('s'),
  tipo: 'receita',
  categoria: 'Salário',
  descricao: 'Salário',
  valor: 1000,
  diaVencimento: 5,
  dataInicio: '2027-01-01',
  dataFim: null,
  reajusteAnualPct: 10,
  anoBase: 2027,
};
const tv: Parcelamento = {
  ...base('t'),
  descricao: 'TV',
  valorParcela: 100.1,
  totalParcelas: 3,
  mesPrimeiraParcela: '2027-11',
  categoria: 'Compras',
};
const ipva: ProvisaoAnual = {
  ...base('i'),
  descricao: 'IPVA',
  categoria: 'Impostos',
  mesPrevisto: 1,
  valorEstimado: 500,
  reajusteAnualPct: 5,
  anoBase: 2027,
};
const pago = (extra: Partial<Lancamento>): Lancamento => ({
  ...base('l'),
  data: '2027-01-10',
  tipo: 'despesa',
  categoria: 'Impostos',
  descricao: null,
  valor: 480,
  formaPagamento: null,
  status: 'pago',
  origemId: null,
  competencia: null,
  idExterno: null,
  ...extra,
});
const dados = (extra: Partial<DadosProjecao> = {}): DadosProjecao => ({
  lancamentos: [],
  recorrencias: [salario],
  parcelamentos: [tv],
  provisoes: [ipva],
  configuracao: { ...VALORES_INICIAIS, saldoInicial: 100, anoFinalProjecao: 2028 },
  ...extra,
});

describe('motor de projeção', () => {
  it('soma sem reajuste, ano a ano', () => {
    const [a27, a28] = projetar(dados(), false, '2027-01-01').anos;
    expect(a27).toMatchObject({
      receitas: 1_200_000,
      despesas: 70_020,
      saldoFinal: 10_000 + 1_200_000 - 70_020,
    });
    expect(a28.despesas).toBe(50_000 + 10_010);
    expect(a28.receitasAcumuladas).toBe(2_400_000);
  });

  it('aplica o reajuste a partir do ano seguinte ao anoBase', () => {
    const [a27, a28] = projetar(dados(), true, '2027-01-01').anos;
    expect(a27.receitas).toBe(1_200_000);
    expect(a28.receitas).toBe(1_320_000);
    expect(a28.despesasAcumuladas).toBe(70_020 + 52_500 + 10_010);
  });

  it('o lançamento ligado substitui o previsto, e o avulso soma', () => {
    const ligado = projetar(
      dados({ lancamentos: [pago({ origemId: 'i', competencia: '2027-01' })] }),
      false,
      '2027-01-01',
    );
    expect(ligado.meses[0].despesasPorGrupo).toEqual({
      fixo: 0,
      parcela: 0,
      provisao: 48_000,
      avulso: 0,
    });
    const solto = projetar(dados({ lancamentos: [pago({})] }), false, '2027-01-01');
    expect(solto.meses[0].despesas).toBe(98_000);
  });

  it('mostra o que é anterior ao saldo inicial sem contá-lo no saldo', () => {
    const p = projetar(dados({ lancamentos: [pago({ data: '2026-12-20' })] }), false, '2026-12-29');
    expect(p.meses[0]).toMatchObject({ mes: '2026-12', despesas: 48_000, saldo: null });
    expect(p.anos[0].ano).toBe(2027);
    expect(p.anos[0].despesas).toBe(70_020);
  });

  it('respeita o dia de vencimento em meses curtos e a data final', () => {
    const conta = { ...salario, diaVencimento: 31, dataFim: '2027-02-28' };
    const plano = { recorrencias: [conta], parcelamentos: [], provisoes: [] };
    expect(previstosDoMes(plano, '2027-02', false)[0].data).toBe('2027-02-28');
    expect(previstosDoMes(plano, '2027-03', false)).toEqual([]);
  });
});
