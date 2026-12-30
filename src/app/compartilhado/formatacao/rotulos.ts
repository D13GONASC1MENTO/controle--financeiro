import { NomeAba, TipoMovimento } from '../../core/modelos/registros';

export const NOME_DA_ABA: Record<NomeAba, string> = {
  Lancamentos: 'Lançamentos',
  Recorrencias: 'Contas fixas e receitas',
  Parcelamentos: 'Parcelamentos',
  Provisoes_Anuais: 'Provisões anuais',
  Configuracoes: 'Configurações',
  Regras: 'Regras de gastos',
  Cartoes: 'Cartões',
  Metas: 'Metas',
};

export const CATEGORIAS: Record<TipoMovimento, readonly string[]> = {
  despesa: [
    'Mercado',
    'Alimentação',
    'Transporte',
    'Moradia',
    'Contas da casa',
    'Saúde',
    'Lazer',
    'Assinaturas',
    'Educação',
    'Compras',
    'Impostos e taxas',
    'Tarifas e juros',
    'Outros',
  ],
  receita: ['Salário', 'Renda extra', 'Reembolso', 'Rendimentos', 'Outros'],
};

/** Corrige o saldo sem contar como receita nem despesa. */
export const AJUSTE_DE_SALDO = 'Ajuste de saldo';

export const FORMAS_PAGAMENTO = ['Pix', 'Crédito', 'Débito', 'Dinheiro', 'Boleto'] as const;
