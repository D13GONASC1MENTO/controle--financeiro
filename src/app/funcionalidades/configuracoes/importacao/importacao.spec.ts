import { Lancamento } from '../../../core/modelos/registros';
import { Movimento } from '../../../core/projecao/previstos';
import { lerBackup } from '../backup/backup';
import { decodificar, lerExtrato } from './extrato';
import { propor } from './sugestoes';

const OFX = `OFXHEADER:100\n<OFX><BANKACCTFROM><ACCTID>123</ACCTID></BANKACCTFROM>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20270105120000[-3:BRT]<TRNAMT>-1500.00<FITID>A1<MEMO>Aluguel</STMTTRN>
<STMTTRN>\n<DTPOSTED>20270106\n<TRNAMT>200,50\n<FITID>A2\n<NAME>Pix &amp; cia\n</STMTTRN></OFX>`;

describe('extratos', () => {
  it('lê OFX com e sem fechamento de etiquetas', () => {
    expect(lerExtrato(OFX).linhas).toEqual([
      { data: '2027-01-05', descricao: 'Aluguel', valor: -1500, idExterno: 'ofx:123:A1' },
      { data: '2027-01-06', descricao: 'Pix & cia', valor: 200.5, idExterno: 'ofx:123:A2' },
    ]);
  });

  it('lê CSV brasileiro com preâmbulo, aspas e linha de saldo', () => {
    const csv =
      'Extrato de conta\n\nData;Histórico;Valor;Saldo\n05/01/2027;"Mercado; feira";-1.234,56;10,00\n05/01/2027;Pão;-5,00;\n05/01/2027;Pão;-5,00;\n06/01/2027;Saldo do dia;100,00;';
    const { linhas } = lerExtrato(csv);
    expect(linhas.map((l) => [l.descricao, l.valor])).toEqual([
      ['Mercado; feira', -1234.56],
      ['Pão', -5],
      ['Pão', -5],
    ]);
    expect(linhas[1].idExterno).not.toBe(linhas[2].idExterno);
  });

  it('lê fatura de cartão e sugere inverter o sinal', () => {
    const e = lerExtrato('date,title,amount\n2027-01-03,Padaria,12.50');
    expect(e.inverterSugerido).toBe(true);
    expect(e.linhas[0].valor).toBe(12.5);
  });

  it('lê colunas separadas de crédito e débito', () => {
    const e = lerExtrato(
      'Data,Descrição,Crédito,Débito\n01/02/2027,A,"10,00",\n02/02/2027,B,,"3,00"',
    );
    expect(e.linhas.map((l) => l.valor)).toEqual([10, -3]);
  });

  it('decodifica Windows-1252 e recusa arquivo sem colunas', () => {
    expect(decodificar(new Uint8Array([0x50, 0xe3, 0x6f]).buffer)).toBe('Pão');
    expect(() => lerExtrato('a;b\n1;2')).toThrow('Não reconheci');
  });

  it('não conta duas vezes: baixa a conta prevista e desmarca repetidos e fatura', () => {
    const aluguel: Movimento = {
      data: '2027-01-10',
      mes: '2027-01',
      tipo: 'despesa',
      categoria: 'Moradia',
      descricao: 'Aluguel',
      centavos: 150_000,
      grupo: 'fixo',
      origemId: 'r1',
    };
    const linhas = lerExtrato(OFX).linhas.concat({
      data: '2027-01-07',
      descricao: 'Pagamento de fatura',
      valor: -90,
      idExterno: 'x',
    });
    const [a, b, c] = propor(linhas, false, [], () => [aluguel]);
    expect(a.dados).toMatchObject({
      origemId: 'r1',
      competencia: '2027-01',
      categoria: 'Moradia',
      tipo: 'despesa',
    });
    expect(b.dados.tipo).toBe('receita');
    expect(c.marcada).toBe(false);
    const gravado = { ...a.dados, id: 'l', deleted: true } as Lancamento;
    expect(propor(linhas, false, [gravado], () => [])[0]).toMatchObject({
      marcada: false,
      jaImportada: true,
    });
  });

  it('recusa backup de outro app ou com registro incompleto', () => {
    expect(() => lerBackup('{}')).toThrow('não é um backup');
    const dados = {
      Lancamentos: [
        {
          id: '00000000-0000-4000-8000-000000000009',
          updatedAt: '2027-01-01T00:00:00Z',
          deleted: false,
        },
      ],
      Recorrencias: [],
      Parcelamentos: [],
      Provisoes_Anuais: [],
      Configuracoes: [],
    };
    expect(() =>
      lerBackup(JSON.stringify({ app: 'controle-financeiro', versao: 1, dados })),
    ).toThrow('Lancamentos');
  });
});
