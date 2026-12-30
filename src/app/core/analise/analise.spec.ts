import { VALORES_INICIAIS } from '../modelos/configuracoes-iniciais';
import { Lancamento, Regra } from '../modelos/registros';
import { projetar } from '../projecao/motor';
import { analisar, folga } from './analise';
import { chaveTexto, classificar } from './classificar';

const base = {
  updatedAt: '2027-01-01T00:00:00.000Z',
  syncStatus: 'synced' as const,
  deleted: false,
};
const regra = (extra: Partial<Regra>): Regra => ({
  ...base,
  id: 'r',
  alvo: 'texto',
  termo: 'netflix',
  superfluo: 'sim',
  reducaoPct: 50,
  ...extra,
});
const gasto = (
  data: string,
  descricao: string,
  valor: number,
  categoria = 'Outros',
): Lancamento => ({
  ...base,
  id: data + descricao + valor,
  data,
  tipo: 'despesa',
  categoria,
  descricao,
  valor,
  formaPagamento: null,
  status: 'pago',
  origemId: null,
  competencia: null,
  idExterno: null,
});

describe('supérfluos e alertas', () => {
  it('reconhece o texto da fatura e respeita a sua marcação', () => {
    expect(chaveTexto('NETFLIX.COM 0123')).toBe('netflix.com');
    expect(classificar('NETFLIX.COM 0123', 'Outros', [])).toMatchObject({
      superfluo: true,
      marcado: false,
    });
    expect(classificar('Alfabeto Livros', 'Compras', []).superfluo).toBe(false);
    expect(classificar('Netflix.com', 'Outros', [regra({ superfluo: 'nao' })])).toMatchObject({
      superfluo: false,
      marcado: true,
      reducaoPct: 0,
    });
    expect(
      classificar('Cinema', 'Lazer', [regra({ alvo: 'categoria', termo: 'Lazer', reducaoPct: 25 })])
        .reducaoPct,
    ).toBe(25);
  });

  const meses = projetar(
    {
      recorrencias: [],
      parcelamentos: [],
      provisoes: [],
      lancamentos: [
        gasto('2027-01-05', 'Restaurante', 100, 'Alimentação'),
        gasto('2027-02-05', 'Restaurante', 100, 'Alimentação'),
        gasto('2027-03-05', 'Restaurante', 300, 'Alimentação'),
        gasto('2027-02-06', 'NETFLIX 98', 40),
        gasto('2027-03-06', 'NETFLIX 99', 40),
        gasto('2027-03-07', 'Juros rotativo', 30, 'Tarifas e juros'),
      ],
      configuracao: { ...VALORES_INICIAIS, saldoInicial: 1000, anoFinalProjecao: 2027 },
    },
    false,
    '2027-03-10',
  ).meses;

  it('aponta o que subiu, as tarifas e o que dá para economizar', () => {
    const a = analisar(meses, '2027-03', [regra({})]);
    expect(a.gastos[0]).toMatchObject({ descricao: 'Restaurante', media: 10_000 });
    expect(a.superfluo).toBe(7_000);
    expect(a.economia).toBe(2_000);
    const textos = a.alertas.map((x) => x.texto).join(' | ');
    expect(textos).toContain('Alimentação');
    expect(textos).toContain('200% acima');
    expect(textos).toContain('Juros, multas ou tarifas');
    expect(textos).toContain('passou da meta');
  });

  it('calcula a folga até o fim do mês', () => {
    expect(folga(meses, { ...VALORES_INICIAIS, saldoInicial: 1000 }, '2027-03-10')).toEqual({
      centavos: 100_000 - 61_000,
      ate: '31/03',
      temEntrada: false,
    });
    expect(folga(meses, VALORES_INICIAIS, '2026-12-30')).toBeNull();
  });
});
