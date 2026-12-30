/** Situação de um registro em relação à planilha. */
export type SyncStatus = 'pending' | 'synced' | 'error';

export type TipoMovimento = 'receita' | 'despesa';
export type StatusLancamento = 'pago' | 'pendente';

/** Campos presentes em todo registro guardado no celular. */
export interface RegistroBase {
  id: string; // UUID em minúsculas
  updatedAt: string; // instante ISO em UTC
  syncStatus: SyncStatus; // só existe no celular
  deleted: boolean;
}

export interface Lancamento extends RegistroBase {
  data: string; // AAAA-MM-DD
  tipo: TipoMovimento;
  categoria: string;
  descricao: string | null;
  valor: number;
  formaPagamento: string | null;
  status: StatusLancamento;
  /** Id da recorrência, parcelamento ou provisão que este lançamento paga. */
  origemId: string | null;
  /** Mês a que o pagamento se refere (AAAA-MM). */
  competencia: string | null;
  /** Código do banco no extrato importado. */
  idExterno: string | null;
}

export interface Recorrencia extends RegistroBase {
  tipo: TipoMovimento;
  categoria: string;
  descricao: string;
  valor: number;
  diaVencimento: number;
  dataInicio: string;
  dataFim: string | null;
  reajusteAnualPct: number;
  /** Ano em que o valor informado vale; o reajuste começa no ano seguinte. */
  anoBase: number;
}

export interface Parcelamento extends RegistroBase {
  descricao: string;
  valorParcela: number;
  totalParcelas: number;
  mesPrimeiraParcela: string; // AAAA-MM
  categoria: string;
  /** Cartão em que foi parcelado, se houver. */
  cartaoId?: string | null;
}

export interface ProvisaoAnual extends RegistroBase {
  descricao: string;
  categoria: string;
  mesPrevisto: number; // 1 a 12
  valorEstimado: number;
  reajusteAnualPct: number;
  anoBase: number;
}

export interface Configuracao extends RegistroBase {
  chave: ChaveConfiguracao;
  valor: number | string;
  descricao: string | null;
}

/** Cartão de crédito. A compra é dele quando a forma de pagamento é o nome do cartão. */
export interface Cartao extends RegistroBase {
  nome: string;
  diaFechamento: number;
  diaVencimento: number;
  limite: number | null;
}

export interface Meta extends RegistroBase {
  nome: string;
  valorAlvo: number;
  guardado: number;
  /** Mês em que você quer chegar lá, AAAA-MM. */
  prazo: string;
}

/** Como tratar um gasto: por trecho da descrição ou pela categoria inteira. */
export interface Regra extends RegistroBase {
  alvo: 'texto' | 'categoria';
  termo: string;
  superfluo: 'sim' | 'nao';
  /** Quanto você quer cortar, de 0 a 100. */
  reducaoPct: number;
}

/** Valores já tipados da aba Configuracoes. */
export interface ValoresConfiguracao {
  saldoInicial: number;
  dataSaldoInicial: string;
  metaEconomiaMensal: number;
  metaEconomiaAnual: number;
  anoFinalProjecao: number;
}
export type ChaveConfiguracao = keyof ValoresConfiguracao;

/** Liga o nome de cada aba da planilha ao tipo dos seus registros. */
export interface RegistrosPorAba {
  Lancamentos: Lancamento;
  Recorrencias: Recorrencia;
  Parcelamentos: Parcelamento;
  Provisoes_Anuais: ProvisaoAnual;
  Configuracoes: Configuracao;
  Regras: Regra;
  Cartoes: Cartao;
  Metas: Meta;
}
export type NomeAba = keyof RegistrosPorAba;
export type Registro = RegistrosPorAba[NomeAba];

export const NOMES_ABAS: readonly NomeAba[] = [
  'Lancamentos',
  'Recorrencias',
  'Parcelamentos',
  'Provisoes_Anuais',
  'Configuracoes',
  'Regras',
  'Cartoes',
  'Metas',
];

/** O que uma tela informa ao salvar; os campos de controle são automáticos. */
export type Dados<T extends RegistroBase> = Omit<T, keyof RegistroBase>;
