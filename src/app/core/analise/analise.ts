import { reais } from '../../compartilhado/formatacao/numeros';
import { diaMes, rotuloMes, ultimoDia } from '../../compartilhado/formatacao/datas';
import { Regra, ValoresConfiguracao } from '../modelos/registros';
import { MesProjetado } from '../projecao/motor';
import { Movimento, emCentavos } from '../projecao/previstos';
import { Classificacao, chaveTexto, classificar } from './classificar';

export interface Gasto extends Classificacao {
  chave: string;
  descricao: string;
  categoria: string;
  centavos: number;
  vezes: number;
  /** Média dos meses anteriores; null se não há histórico. */
  media: number | null;
  /** Teto do mês quando há meta de corte. */
  teto: number | null;
}

export interface Alerta {
  grave: boolean;
  texto: string;
}

export interface Analise {
  gastos: Gasto[];
  despesas: number;
  superfluo: number;
  /** Quanto você deixa de gastar por mês se cumprir as metas de corte. */
  economia: number;
  alertas: Alerta[];
}

const DIFERENCA_MINIMA = 5_000; // R$ 50,00
const despesasDe = (m: MesProjetado) => m.itens.filter((i) => i.tipo === 'despesa');

function somarPor(itens: Movimento[], chave: (m: Movimento) => string): Map<string, number> {
  const soma = new Map<string, number>();
  for (const m of itens) soma.set(chave(m), (soma.get(chave(m)) ?? 0) + m.centavos);
  return soma;
}

export function analisar(meses: MesProjetado[], mes: string, regras: Regra[]): Analise {
  const atual = meses.find((m) => m.mes === mes);
  if (!atual) return { gastos: [], despesas: 0, superfluo: 0, economia: 0, alertas: [] };
  // Histórico: até 3 meses anteriores em que houve gasto.
  const anteriores = meses.filter((m) => m.mes < mes && m.despesas > 0).slice(-3);
  const itensAnteriores = anteriores.flatMap(despesasDe);
  const media = (soma: Map<string, number>, chave: string) =>
    anteriores.length && soma.has(chave) ? Math.round(soma.get(chave)! / anteriores.length) : null;

  const porChave = somarPor(itensAnteriores, (m) => chaveTexto(m.descricao));
  const grupos = new Map<string, Gasto>();
  for (const m of despesasDe(atual)) {
    const chave = chaveTexto(m.descricao);
    const g = grupos.get(chave) ?? {
      chave,
      descricao: m.descricao,
      categoria: m.categoria,
      centavos: 0,
      vezes: 0,
      ...classificar(m.descricao, m.categoria, regras),
      media: media(porChave, chave),
      teto: null,
    };
    g.centavos += m.centavos;
    g.vezes++;
    grupos.set(chave, g);
  }
  const gastos = [...grupos.values()].sort((a, b) => b.centavos - a.centavos);
  for (const g of gastos) {
    if (g.reducaoPct) g.teto = Math.round((g.media ?? g.centavos) * (1 - g.reducaoPct / 100));
  }

  const superfluos = gastos.filter((g) => g.superfluo);
  const superfluo = superfluos.reduce((s, g) => s + g.centavos, 0);
  const economia = gastos.reduce((s, g) => s + Math.round((g.centavos * g.reducaoPct) / 100), 0);

  const alertas: Alerta[] = [];
  const nome = rotuloMes(mes);
  if (atual.despesas > atual.receitas && atual.receitas > 0) {
    alertas.push({
      grave: true,
      texto: `Em ${nome} as despesas passam das receitas em ${reais((atual.despesas - atual.receitas) / 100)}.`,
    });
  }
  const categorias = somarPor(despesasDe(atual), (m) => m.categoria);
  const categoriasAntes = somarPor(itensAnteriores, (m) => m.categoria);
  for (const [categoria, total] of [...categorias].sort((a, b) => b[1] - a[1])) {
    const antes = media(categoriasAntes, categoria);
    if (antes && total > antes * 1.2 && total - antes >= DIFERENCA_MINIMA) {
      alertas.push({
        grave: true,
        texto: `${categoria}: ${reais(total / 100)}, ${Math.round((total / antes - 1) * 100)}% acima da sua média.`,
      });
    }
  }
  for (const g of gastos) {
    if (g.teto !== null && g.media !== null && g.centavos > g.teto) {
      alertas.push({
        grave: true,
        texto: `${g.descricao} passou da meta: ${reais(g.centavos / 100)} de no máximo ${reais(g.teto / 100)}.`,
      });
    }
  }
  const tarifas = gastos.filter((g) => padraoTarifa(g));
  if (tarifas.length) {
    alertas.push({
      grave: true,
      texto: `Juros, multas ou tarifas: ${reais(tarifas.reduce((s, g) => s + g.centavos, 0) / 100)}. Dá para evitar.`,
    });
  }
  const repetidas = superfluos.filter((g) => g.categoria === 'Assinaturas' && g.vezes > 1);
  for (const g of repetidas)
    alertas.push({
      grave: false,
      texto: `${g.descricao} apareceu ${g.vezes} vezes no mês. Confira se não é cobrança dobrada.`,
    });
  if (superfluo) {
    alertas.push({
      grave: false,
      texto: `Supérfluos somam ${reais(superfluo / 100)} (${Math.round((superfluo / atual.despesas) * 100)}% do mês), ou ${reais((superfluo * 12) / 100)} em um ano.`,
    });
  }
  return { gastos, despesas: atual.despesas, superfluo, economia, alertas };
}

function padraoTarifa(g: Gasto): boolean {
  return g.categoria === 'Tarifas e juros';
}

/** Saldo que o app calcula para hoje, em centavos. */
export function saldoEm(
  meses: MesProjetado[],
  saldoInicial: number,
  desde: string,
  hoje: string,
): number {
  const ajustes = meses.reduce((s, m) => s + m.ajuste, 0); // ajustes nunca são futuros
  return meses
    .flatMap((m) => m.itens)
    .filter((i) => i.data >= desde && i.data <= hoje)
    .reduce(
      (s, i) => s + (i.tipo === 'receita' ? i.centavos : -i.centavos),
      emCentavos(saldoInicial) + ajustes,
    );
}

export interface Folga {
  centavos: number;
  ate: string;
  temEntrada: boolean;
}

/** Quanto dá para gastar até a próxima receita sem faltar para as contas. */
export function folga(
  meses: MesProjetado[],
  configuracao: ValoresConfiguracao,
  hoje: string,
): Folga | null {
  const { saldoInicial, dataSaldoInicial } = configuracao;
  if (dataSaldoInicial > hoje) return null;
  const itens = meses.flatMap((m) => m.itens).filter((i) => i.data >= dataSaldoInicial);
  const saldoHoje = saldoEm(meses, saldoInicial, dataSaldoInicial, hoje);
  const entrada = itens
    .filter((i) => i.tipo === 'receita' && i.data > hoje)
    .sort((a, b) => a.data.localeCompare(b.data))[0];
  const ate = entrada?.data ?? `${hoje.slice(0, 7)}-${ultimoDia(hoje.slice(0, 7))}`;
  const compromissos = itens
    .filter(
      (i) => i.tipo === 'despesa' && i.data > hoje && (entrada ? i.data < ate : i.data <= ate),
    )
    .reduce((s, i) => s + i.centavos, 0);
  return { centavos: saldoHoje - compromissos, ate: diaMes(ate), temEntrada: !!entrada };
}
