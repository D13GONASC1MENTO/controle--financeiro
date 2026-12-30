import { anoDe, mesDe, somarMeses, ultimoDia } from '../../compartilhado/formatacao/datas';
import {
  Cartao,
  Lancamento,
  Parcelamento,
  ProvisaoAnual,
  Recorrencia,
  TipoMovimento,
} from '../modelos/registros';

export interface Planejamento {
  recorrencias: Recorrencia[];
  parcelamentos: Parcelamento[];
  provisoes: ProvisaoAnual[];
  cartoes?: Cartao[];
}

export type Grupo = 'fixo' | 'parcela' | 'provisao' | 'avulso';

/** Um movimento que entra na projeção. O valor é em centavos, para somar sem erro. */
export interface Movimento {
  data: string;
  mes: string;
  tipo: TipoMovimento;
  categoria: string;
  descricao: string;
  centavos: number;
  grupo: Grupo;
  origemId: string | null;
  /** Preenchido nas compras de cartão; a data é a do vencimento da fatura. */
  cartaoId?: string;
}

export const emCentavos = (valor: number): number => Math.round(valor * 100);

export function reajustar(
  valor: number,
  pct: number,
  anoBase: number,
  ano: number,
  comReajuste: boolean,
): number {
  const anos = comReajuste ? Math.max(0, ano - anoBase) : 0;
  return emCentavos(valor * Math.pow(1 + pct / 100, anos));
}

/** Tudo o que está previsto para um mês, segundo o planejamento. */
export function previstosDoMes(
  plano: Planejamento,
  mes: string,
  comReajuste: boolean,
): Movimento[] {
  const ano = anoDe(mes);
  const numeroMes = Number(mes.slice(5, 7));
  const fimDoMes = `${mes}-${ultimoDia(mes)}`;
  const lista: Movimento[] = [];

  for (const r of plano.recorrencias) {
    if (r.deleted) continue;
    const data = `${mes}-${String(Math.min(r.diaVencimento, ultimoDia(mes))).padStart(2, '0')}`;
    if (data < r.dataInicio || (r.dataFim && data > r.dataFim)) continue;
    lista.push({
      data,
      mes,
      tipo: r.tipo,
      categoria: r.categoria,
      descricao: r.descricao,
      centavos: reajustar(r.valor, r.reajusteAnualPct, r.anoBase, ano, comReajuste),
      grupo: 'fixo',
      origemId: r.id,
    });
  }
  for (const p of plano.parcelamentos) {
    if (p.deleted || mes < p.mesPrimeiraParcela || mes > ultimaParcela(p)) continue;
    lista.push({
      ...noCartao(plano.cartoes, p.cartaoId, mes, fimDoMes),
      mes,
      tipo: 'despesa',
      categoria: p.categoria,
      descricao: p.descricao,
      centavos: emCentavos(p.valorParcela),
      grupo: 'parcela',
      origemId: p.id,
    });
  }
  for (const p of plano.provisoes) {
    if (p.deleted || p.mesPrevisto !== numeroMes || ano < p.anoBase) continue;
    lista.push({
      data: fimDoMes,
      mes,
      tipo: 'despesa',
      categoria: p.categoria,
      descricao: p.descricao,
      centavos: reajustar(p.valorEstimado, p.reajusteAnualPct, p.anoBase, ano, comReajuste),
      grupo: 'provisao',
      origemId: p.id,
    });
  }
  return lista;
}

function noCartao(
  cartoes: Cartao[] | undefined,
  id: string | null | undefined,
  mes: string,
  semCartao: string,
) {
  const c = cartoes?.find((x) => x.id === id && !x.deleted);
  return c ? { data: dataNoMes(mes, c.diaVencimento), cartaoId: c.id } : { data: semCartao };
}

export const dataNoMes = (mes: string, dia: number): string =>
  `${mes}-${String(Math.min(dia, ultimoDia(mes))).padStart(2, '0')}`;

/** Vencimento da fatura em que a compra cai. No dia do fechamento já vai para a próxima. */
export function vencimentoDaCompra(data: string, c: Cartao): string {
  const mes = mesDe(data);
  const fechou = Number(data.slice(8)) >= Math.min(c.diaFechamento, ultimoDia(mes));
  const fechamento = fechou ? somarMeses(mes, 1) : mes;
  const vencimento = c.diaVencimento > c.diaFechamento ? fechamento : somarMeses(fechamento, 1);
  return dataNoMes(vencimento, c.diaVencimento);
}

export function cartaoDoLancamento(
  l: Lancamento,
  cartoes: Cartao[] | undefined,
): Cartao | undefined {
  return l.tipo === 'despesa' && l.formaPagamento
    ? cartoes?.find((c) => !c.deleted && c.nome === l.formaPagamento)
    : undefined;
}

export function ultimaParcela(p: Parcelamento): string {
  return somarMeses(p.mesPrimeiraParcela, p.totalParcelas - 1);
}

/** Chave que liga um lançamento ao item previsto que ele paga. */
export const chavePrevisto = (origemId: string, mes: string): string => `${origemId}|${mes}`;

export function chavesPagas(lancamentos: Lancamento[]): Set<string> {
  return new Set(
    lancamentos
      .filter((l) => !l.deleted && l.origemId)
      .map((l) => chavePrevisto(l.origemId!, l.competencia ?? mesDe(l.data))),
  );
}
