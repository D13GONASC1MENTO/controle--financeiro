import { ChaveConfiguracao, ValoresConfiguracao } from './registros';

export const VALORES_INICIAIS: ValoresConfiguracao = {
  saldoInicial: 0,
  dataSaldoInicial: '2027-01-01',
  metaEconomiaMensal: 0,
  metaEconomiaAnual: 0,
  anoFinalProjecao: 2030,
};

/** Ids fixos, para nunca haver configuração repetida. */
export const IDS_CONFIGURACAO: Record<ChaveConfiguracao, string> = {
  saldoInicial: '00000000-0000-4000-8000-000000000001',
  dataSaldoInicial: '00000000-0000-4000-8000-000000000002',
  metaEconomiaMensal: '00000000-0000-4000-8000-000000000003',
  metaEconomiaAnual: '00000000-0000-4000-8000-000000000004',
  anoFinalProjecao: '00000000-0000-4000-8000-000000000005',
};
