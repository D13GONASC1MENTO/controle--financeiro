import { ChaveConfiguracao, Configuracao, ValoresConfiguracao } from './registros';

export const VALORES_INICIAIS: ValoresConfiguracao = {
  saldoInicial: 0,
  dataSaldoInicial: '2027-01-01',
  metaEconomiaMensal: 0,
  metaEconomiaAnual: 0,
  anoFinalProjecao: 2030,
};

/** Ids fixos, iguais aos do Apps Script, para nunca haver configuração repetida. */
export const IDS_CONFIGURACAO: Record<ChaveConfiguracao, string> = {
  saldoInicial: '00000000-0000-4000-8000-000000000001',
  dataSaldoInicial: '00000000-0000-4000-8000-000000000002',
  metaEconomiaMensal: '00000000-0000-4000-8000-000000000003',
  metaEconomiaAnual: '00000000-0000-4000-8000-000000000004',
  anoFinalProjecao: '00000000-0000-4000-8000-000000000005',
};

/** A data antiga faz qualquer valor definido por você, no app ou na planilha, vencer estes. */
export function configuracoesIniciais(): Configuracao[] {
  return (Object.keys(VALORES_INICIAIS) as ChaveConfiguracao[]).map((chave) => ({
    id: IDS_CONFIGURACAO[chave],
    chave,
    valor: VALORES_INICIAIS[chave],
    descricao: null,
    updatedAt: '1970-01-01T00:00:00.000Z',
    syncStatus: 'synced',
    deleted: false,
  }));
}
