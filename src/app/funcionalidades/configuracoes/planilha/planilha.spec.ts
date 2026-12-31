import { strFromU8, unzipSync } from 'fflate';
import { VALORES_INICIAIS } from '../../../core/modelos/configuracoes-iniciais';
import { NomeAba, RegistrosPorAba } from '../../../core/modelos/registros';
import { gerarPlanilha, montarAbas } from './planilha';
import { dataSerial, letra } from './xlsx';

const base = { updatedAt: '2027-01-01T00:00:00.000Z', deleted: false };
const DADOS: { [A in NomeAba]?: RegistrosPorAba[A][] } = {
  Recorrencias: [
    {
      ...base,
      id: 'r1',
      tipo: 'receita',
      categoria: 'Salário',
      descricao: 'Salário',
      valor: 5000,
      diaVencimento: 5,
      dataInicio: '2027-01-01',
      dataFim: null,
      reajusteAnualPct: 10,
      anoBase: 2027,
    },
  ],
  Lancamentos: [
    {
      ...base,
      id: 'l1',
      data: '2027-01-15',
      tipo: 'despesa',
      categoria: 'Lazer',
      descricao: '=1+1 <Bar & "Cia">\u0001',
      valor: 100.5,
      formaPagamento: 'Pix',
      status: 'pago',
      origemId: null,
      competencia: null,
      idExterno: null,
    },
  ],
  Parcelamentos: [
    {
      ...base,
      id: 'p1',
      descricao: 'TV',
      valorParcela: 200,
      totalParcelas: 3,
      mesPrimeiraParcela: '2027-01',
      categoria: 'Compras',
    },
    {
      ...base,
      id: 'p2',
      deleted: true,
      descricao: 'Apagada',
      valorParcela: 900,
      totalParcelas: 3,
      mesPrimeiraParcela: '2027-01',
      categoria: 'Compras',
    },
  ],
};
const ler = <A extends NomeAba>(aba: A) => (DADOS[aba] ?? []) as RegistrosPorAba[A][];
const pedido = {
  ano: 2027,
  comReajuste: false,
  configuracao: { ...VALORES_INICIAIS, saldoInicial: 1000, anoFinalProjecao: 2028 },
  hoje: '2027-02-10',
  agora: new Date(2027, 1, 10, 9, 5),
};

describe('planilha exportada', () => {
  const abas = montarAbas(ler, pedido);
  const valores = (nome: string) =>
    abas.find((a) => a.nome === nome)!.linhas.map((l) => l.map((c) => c?.valor));

  it('tem as mesmas abas e colunas da planilha antiga', () => {
    expect(abas.map((a) => a.nome)).toEqual([
      'Lancamentos',
      'Recorrencias',
      'Parcelamentos',
      'Provisoes_Anuais',
      'Configuracoes',
      'Regras',
      'Cartoes',
      'Metas',
      'Mes_a_Mes',
      'Detalhe',
      'Superfluos',
      'Painel',
    ]);
    expect(valores('Lancamentos')[0].join()).toBe(
      'id,data,tipo,categoria,descricao,valor,formaPagamento,status,origemId,competencia,idExterno,updatedAt,deleted,revisao',
    );
    expect(valores('Configuracoes').map((l) => l[1])).toEqual([
      'chave',
      'saldoInicial',
      'dataSaldoInicial',
      'metaEconomiaMensal',
      'metaEconomiaAnual',
      'anoFinalProjecao',
    ]);
  });

  it('grava datas como datas e mantém os excluídos só na aba de dados', () => {
    expect(dataSerial('2027-01-15')).toBe(46402);
    expect(valores('Lancamentos')[1][1]).toBe(46402);
    expect(valores('Parcelamentos').map((l) => l[1])).toEqual(['descricao', 'TV', 'Apagada']);
    expect(valores('Detalhe').flat()).not.toContain('Apagada');
  });

  it('calcula o mês a mês e o painel', () => {
    expect(valores('Mes_a_Mes')[1]).toEqual([
      'jan/27',
      5000,
      0,
      200,
      0,
      100.5,
      300.5,
      4699.5,
      5699.5,
      5699.5,
    ]);
    const painel = valores('Painel');
    expect(painel[1]).toEqual(['Ano', 2027]);
    expect(painel[3]).toEqual(['Atualizado em', '10/02/2027 09:05']);
    expect(painel[6].slice(0, 4)).toEqual(['2027', 60_000, 700.5, 59_299.5]);
    expect(painel).toContainEqual(['TV', 200, 2, 'mar/27', 400]);
    expect(abas.at(-1)!.graficos).toHaveLength(5);
  });

  it('gera XML válido e nunca cria fórmulas', () => {
    const partes = unzipSync(gerarPlanilha(ler, pedido));
    for (const [nome, bytes] of Object.entries(partes)) {
      const doc = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml');
      expect(doc.getElementsByTagName('parsererror').length, nome).toBe(0);
    }
    const aba = strFromU8(partes['xl/worksheets/sheet1.xml']);
    expect(aba).toContain('=1+1 &lt;Bar &amp; &quot;Cia&quot;&gt;</t>');
    expect(aba).not.toContain('<f>');
  });

  it('funciona sem nenhum dado', () => {
    expect(() => gerarPlanilha(() => [], pedido)).not.toThrow();
  });

  it('nomeia colunas depois do Z', () => {
    expect([1, 26, 27, 52, 53].map(letra)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA']);
  });
});
