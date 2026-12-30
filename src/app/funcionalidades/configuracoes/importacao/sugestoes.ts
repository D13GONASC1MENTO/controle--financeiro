import { chaveTexto, padraoDe } from '../../../core/analise/classificar';
import { mesDe } from '../../../compartilhado/formatacao/datas';
import { Cartao, Dados, Lancamento } from '../../../core/modelos/registros';
import {
  Movimento,
  chavePrevisto,
  chavesPagas,
  emCentavos,
  vencimentoDaCompra,
} from '../../../core/projecao/previstos';
import { LinhaExtrato } from './extrato';

export interface Proposta {
  dados: Dados<Lancamento>;
  marcada: boolean;
  motivo: string;
  jaImportada: boolean;
}

const PAGAMENTO_DE_FATURA =
  /(pagamento|pgto).*(fatura|cart[aã]o)|fatura.*cart[aã]o|pagamento recebido/i;

/**
 * Transforma linhas do extrato em lançamentos, evitando contar duas vezes:
 * o que já foi importado ou digitado fica desmarcado, e o que coincide com uma
 * conta prevista do mês é ligado a ela.
 */
export function propor(
  linhas: LinhaExtrato[],
  inverter: boolean,
  existentes: Lancamento[],
  previstos: (mes: string) => Movimento[],
  cartao?: Cartao,
): Proposta[] {
  const importados = new Set(existentes.map((l) => l.idExterno).filter(Boolean));
  const digitados = existentes.filter((l) => !l.deleted && !l.idExterno);
  const usados = chavesPagas(existentes);
  const usadosManuais = new Set<string>();
  const categoriaPorTexto = new Map(
    [...existentes]
      .filter((l) => !l.deleted && l.descricao)
      .map((l) => [chaveTexto(l.descricao!), l.categoria]),
  );

  return linhas.map((linha) => {
    const valor = Math.abs(linha.valor);
    const tipo = (inverter ? -linha.valor : linha.valor) > 0 ? 'receita' : 'despesa';
    // Na fatura de um cartão, a conta prevista é a do mês do vencimento.
    const mes = mesDe(
      cartao && tipo === 'despesa' ? vencimentoDaCompra(linha.data, cartao) : linha.data,
    );
    const jaImportada = importados.has(linha.idExterno);
    const parecido = digitados.find(
      (l) =>
        !usadosManuais.has(l.id) &&
        // Compras no cartão costumam cair na fatura uns dias depois.
        Math.abs(Date.parse(l.data) - Date.parse(linha.data)) <= 3 * 86_400_000 &&
        l.tipo === tipo &&
        emCentavos(l.valor) === emCentavos(valor),
    );
    if (parecido && !jaImportada) usadosManuais.add(parecido.id);
    const fatura = PAGAMENTO_DE_FATURA.test(linha.descricao);

    const previsto =
      jaImportada || parecido || fatura
        ? undefined
        : previstos(mes).find(
            (p) =>
              p.tipo === tipo &&
              p.centavos === emCentavos(valor) &&
              !usados.has(chavePrevisto(p.origemId!, mes)),
          );
    if (previsto) usados.add(chavePrevisto(previsto.origemId!, mes));

    const motivo = jaImportada
      ? 'já importado'
      : parecido
        ? 'parece já lançado'
        : fatura
          ? 'pagamento de fatura'
          : previsto
            ? `baixa de ${previsto.descricao}`
            : '';
    return {
      marcada: !jaImportada && !parecido && !fatura,
      motivo,
      jaImportada,
      dados: {
        data: linha.data,
        tipo,
        valor,
        categoria:
          previsto?.categoria ??
          categoriaPorTexto.get(chaveTexto(linha.descricao)) ??
          (tipo === 'despesa' ? padraoDe(linha.descricao)?.categoria : undefined) ??
          'Outros',
        descricao: linha.descricao.slice(0, 200),
        formaPagamento: tipo === 'despesa' ? (cartao?.nome ?? null) : null,
        status: 'pago',
        origemId: previsto?.origemId ?? null,
        competencia: previsto ? mes : null,
        idExterno: linha.idExterno,
      },
    };
  });
}
