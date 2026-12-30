import { VALORES_INICIAIS } from '../modelos/configuracoes-iniciais';
import { Cartao } from '../modelos/registros';
import { saldoEm } from '../analise/analise';
import { porMes } from '../calculadoras/metas';
import { projetar } from './motor';
import { vencimentoDaCompra } from './previstos';

const base = {
  updatedAt: '2027-01-01T00:00:00.000Z',
  syncStatus: 'synced' as const,
  deleted: false,
};
const cartao: Cartao = {
  ...base,
  id: 'c',
  nome: 'Roxo',
  diaFechamento: 3,
  diaVencimento: 10,
  limite: null,
};

describe('cartão e metas', () => {
  it('manda a compra para a fatura certa', () => {
    expect(vencimentoDaCompra('2027-01-02', cartao)).toBe('2027-01-10');
    expect(vencimentoDaCompra('2027-01-03', cartao)).toBe('2027-02-10');
    expect(
      vencimentoDaCompra('2027-12-20', { ...cartao, diaFechamento: 25, diaVencimento: 5 }),
    ).toBe('2028-01-05');
  });

  it('pesa a compra e a parcela no mês do vencimento', () => {
    const { meses } = projetar(
      {
        recorrencias: [],
        provisoes: [],
        cartoes: [cartao],
        parcelamentos: [
          {
            ...base,
            id: 'p',
            descricao: 'TV',
            categoria: 'Compras',
            valorParcela: 50,
            totalParcelas: 1,
            mesPrimeiraParcela: '2027-02',
            cartaoId: 'c',
          },
        ],
        lancamentos: [
          {
            ...base,
            id: 'l',
            data: '2027-01-15',
            tipo: 'despesa',
            categoria: 'Mercado',
            descricao: null,
            valor: 100,
            formaPagamento: 'Roxo',
            status: 'pago',
            origemId: null,
            competencia: null,
            idExterno: null,
          },
        ],
        configuracao: { ...VALORES_INICIAIS, anoFinalProjecao: 2027 },
      },
      false,
      '2027-01-15',
    );
    expect(meses[0].despesas).toBe(0);
    expect(meses[1].despesas).toBe(15_000);
    expect(meses[1].itens.map((i) => [i.data, i.cartaoId])).toEqual([
      ['2027-02-10', 'c'],
      ['2027-02-10', 'c'],
    ]);
  });

  it('divide o que falta da meta pelos meses até o prazo', () => {
    const meta = {
      ...base,
      id: 'm',
      nome: 'Viagem',
      valorAlvo: 1200,
      guardado: 0,
      prazo: '2027-12',
    };
    expect(porMes(meta, '2027-01-10')).toBe(10_000);
    expect(porMes({ ...meta, guardado: 2000 }, '2027-01-10')).toBe(0);
  });
});

describe('ajuste de saldo', () => {
  it('muda o saldo sem virar receita nem despesa', () => {
    const { meses } = projetar(
      {
        recorrencias: [],
        parcelamentos: [],
        provisoes: [],
        lancamentos: [
          {
            ...base,
            id: 'a',
            data: '2027-01-10',
            tipo: 'despesa',
            categoria: 'Ajuste de saldo',
            descricao: null,
            valor: 30,
            formaPagamento: null,
            status: 'pago',
            origemId: null,
            competencia: null,
            idExterno: null,
          },
        ],
        configuracao: { ...VALORES_INICIAIS, saldoInicial: 100, anoFinalProjecao: 2027 },
      },
      false,
      '2027-01-10',
    );
    expect(meses[0]).toMatchObject({
      despesas: 0,
      receitas: 0,
      ajuste: -3000,
      saldo: 7000,
      itens: [],
    });
    expect(saldoEm(meses, 100, '2027-01-01', '2027-01-10')).toBe(7000);
  });
});
