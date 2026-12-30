import { anoDe, mesDe, somarMeses } from '../../compartilhado/formatacao/datas';
import { AJUSTE_DE_SALDO } from '../../compartilhado/formatacao/rotulos';
import { Lancamento, ValoresConfiguracao } from '../modelos/registros';
import {
  Grupo,
  Movimento,
  Planejamento,
  cartaoDoLancamento,
  vencimentoDaCompra,
  chavePrevisto,
  chavesPagas,
  emCentavos,
  previstosDoMes,
} from './previstos';

export interface DadosProjecao extends Planejamento {
  lancamentos: Lancamento[];
  configuracao: ValoresConfiguracao;
}

/** Valores em centavos. */
export interface MesProjetado {
  mes: string;
  receitas: number;
  despesas: number;
  /** Correções de saldo (com sinal), fora das receitas e despesas. */
  ajuste: number;
  despesasPorGrupo: Record<Grupo, number>;
  despesasPorCategoria: Record<string, number>;
  /** Saldo no fim do mês; null nos meses anteriores ao saldo inicial. */
  saldo: number | null;
  /** Cada movimento que compõe o mês, para o detalhamento. */
  itens: Movimento[];
}

export interface AnoProjetado {
  ano: number;
  receitas: number;
  despesas: number;
  /** Somatórios desde o saldo inicial até o fim deste ano. */
  receitasAcumuladas: number;
  despesasAcumuladas: number;
  saldoFinal: number;
}

export interface Projecao {
  meses: MesProjetado[];
  anos: AnoProjetado[];
}

/** Junta o que foi lançado com o que está previsto, mês a mês, até o último ano. */
export function projetar(dados: DadosProjecao, comReajuste: boolean, hoje: string): Projecao {
  const { saldoInicial, dataSaldoInicial, anoFinalProjecao } = dados.configuracao;
  const lancamentos = dados.lancamentos.filter((l) => !l.deleted);
  const pagos = chavesPagas(lancamentos);

  const porMes = new Map<string, Movimento[]>();
  const ajustes = new Map<string, number>();
  for (const l of lancamentos) {
    if (l.categoria === AJUSTE_DE_SALDO) {
      if (l.data < dataSaldoInicial) continue;
      const sinal = l.tipo === 'receita' ? 1 : -1;
      ajustes.set(mesDe(l.data), (ajustes.get(mesDe(l.data)) ?? 0) + sinal * emCentavos(l.valor));
      continue;
    }
    const cartao = cartaoDoLancamento(l, dados.cartoes);
    const data = cartao ? vencimentoDaCompra(l.data, cartao) : l.data;
    const mes = mesDe(data);
    const grupo = l.origemId ? grupoDaOrigem(dados, l.origemId) : 'avulso';
    const lista = porMes.get(mes) ?? [];
    lista.push({
      data,
      cartaoId: cartao?.id,
      mes,
      tipo: l.tipo,
      categoria: l.categoria,
      descricao: l.descricao ?? l.categoria,
      centavos: emCentavos(l.valor),
      grupo,
      origemId: l.origemId,
    });
    porMes.set(mes, lista);
  }

  const inicio = [mesDe(dataSaldoInicial), mesDe(hoje), ...porMes.keys()].sort()[0];
  const fim = `${anoFinalProjecao}-12`;
  const meses: MesProjetado[] = [];
  const anos = new Map<number, AnoProjetado>();
  let saldo = emCentavos(saldoInicial);
  let receitasAcumuladas = 0;
  let despesasAcumuladas = 0;

  for (let mes = inicio; mes <= fim; mes = somarMeses(mes, 1)) {
    const movimentos = [
      ...(porMes.get(mes) ?? []),
      ...previstosDoMes(dados, mes, comReajuste).filter(
        (p) => !pagos.has(chavePrevisto(p.origemId!, mes)),
      ),
    ];
    const atual: MesProjetado = {
      mes,
      receitas: 0,
      despesas: 0,
      ajuste: ajustes.get(mes) ?? 0,
      despesasPorGrupo: { fixo: 0, parcela: 0, provisao: 0, avulso: 0 },
      despesasPorCategoria: {},
      saldo: null,
      itens: movimentos,
    };
    for (const m of movimentos) {
      // O que aconteceu antes da data do saldo inicial já está dentro dele.
      const contaNoSaldo = m.data >= dataSaldoInicial;
      if (m.tipo === 'receita') {
        atual.receitas += m.centavos;
        if (contaNoSaldo) {
          saldo += m.centavos;
          receitasAcumuladas += m.centavos;
        }
      } else {
        atual.despesas += m.centavos;
        atual.despesasPorGrupo[m.grupo] += m.centavos;
        atual.despesasPorCategoria[m.categoria] =
          (atual.despesasPorCategoria[m.categoria] ?? 0) + m.centavos;
        if (contaNoSaldo) {
          saldo -= m.centavos;
          despesasAcumuladas += m.centavos;
        }
      }
    }
    saldo += atual.ajuste;
    if (mes >= mesDe(dataSaldoInicial)) atual.saldo = saldo;
    meses.push(atual);

    const ano = anoDe(mes);
    const resumo = anos.get(ano) ?? {
      ano,
      receitas: 0,
      despesas: 0,
      receitasAcumuladas: 0,
      despesasAcumuladas: 0,
      saldoFinal: 0,
    };
    resumo.receitas += atual.receitas;
    resumo.despesas += atual.despesas;
    resumo.receitasAcumuladas = receitasAcumuladas;
    resumo.despesasAcumuladas = despesasAcumuladas;
    resumo.saldoFinal = saldo;
    anos.set(ano, resumo);
  }
  return { meses, anos: [...anos.values()].filter((a) => a.ano >= anoDe(dataSaldoInicial)) };
}

function grupoDaOrigem(plano: Planejamento, origemId: string): Grupo {
  if (plano.recorrencias.some((r) => r.id === origemId)) return 'fixo';
  if (plano.parcelamentos.some((p) => p.id === origemId)) return 'parcela';
  if (plano.provisoes.some((p) => p.id === origemId)) return 'provisao';
  return 'avulso';
}
