// Trazido do seu projeto Plano de Vida. Dinheiro em centavos, percentuais em pontos-base (100% = 10000).
type Centavos = number;
type PontosBase = number;
const fracao = (p: PontosBase) => p / 10_000;
const arredondar = Math.round;
const LIMITE_MESES = 600;

// ------------------------------------------------------------ financiar x juntar
export interface ResultadoFinanciarJuntar {
  parcela: Centavos;
  totalFinanciado: Centavos;
  jurosFinanciamento: Centavos;
  /** Meses juntando a mesma parcela (aplicada) até ter o valor do bem. */
  mesesJuntando: number;
  totalJuntado: Centavos;
  rendimentoJuntando: Centavos;
}

/** Parcela fixa (tabela Price). */
export function parcelaPrice(valor: Centavos, jurosMensal: PontosBase, meses: number): Centavos {
  const i = fracao(jurosMensal);
  if (meses <= 0) return valor;
  if (i === 0) return arredondar(valor / meses);
  return arredondar((valor * i) / (1 - Math.pow(1 + i, -meses)));
}

/**
 * Compara financiar um bem com juntar o dinheiro antes: quanto custa cada
 * caminho e quanto tempo levaria juntando a mesma parcela todo mês.
 * (O preço do bem é considerado fixo, em valores de hoje.)
 */
export function financiarOuJuntar(p: {
  valorBem: Centavos;
  entrada: Centavos;
  jurosFinanciamento: PontosBase;
  prazoMeses: number;
  rendimentoMensal: PontosBase;
}): ResultadoFinanciarJuntar {
  const financiado = Math.max(0, p.valorBem - p.entrada);
  const parcela = parcelaPrice(financiado, p.jurosFinanciamento, p.prazoMeses);
  const totalFinanciado = p.entrada + parcela * p.prazoMeses;
  let saldo = p.entrada;
  let meses = 0;
  let aportado = p.entrada;
  const r = fracao(p.rendimentoMensal);
  while (saldo < p.valorBem && meses < LIMITE_MESES && parcela > 0) {
    saldo = saldo * (1 + r) + parcela;
    aportado += parcela;
    meses++;
  }
  return {
    parcela,
    totalFinanciado,
    jurosFinanciamento: totalFinanciado - p.valorBem,
    mesesJuntando: saldo >= p.valorBem ? meses : Infinity,
    totalJuntado: aportado,
    rendimentoJuntando: arredondar(saldo - aportado),
  };
}

// ------------------------------------------------------------ taxas
/** Taxa anual (pontos-base) para taxa mensal equivalente (fração). */
export function mensalDeAnual(anual: PontosBase): number {
  return Math.pow(1 + fracao(anual), 1 / 12) - 1;
}

// ------------------------------------------------------------ aportes mensais
export interface PontoAportes {
  mes: number;
  aportado: Centavos;
  saldo: number;
  juros: number;
  /** Saldo em valores de hoje (descontada a inflação), se informada. */
  saldoReal: number;
}

export interface ParametrosAportes {
  inicial: Centavos;
  aporteMensal: Centavos;
  /** Rendimento ao ano (pontos-base). */
  rendimentoAnual: PontosBase;
  meses: number;
  /** Aumento do aporte a cada 12 meses (pontos-base). */
  aumentoAnualAporte?: PontosBase;
  /** Inflação ao ano para mostrar em valores de hoje (pontos-base). */
  inflacaoAnual?: PontosBase;
}

/**
 * Juros compostos com aporte no fim de cada mês. O aporte cresce a cada
 * 12 meses, se informado. Devolve um ponto por mês (o último é o final).
 */
export function simularAportes(p: ParametrosAportes): PontoAportes[] {
  const i = mensalDeAnual(p.rendimentoAnual);
  const inflMensal = mensalDeAnual(p.inflacaoAnual ?? 0);
  const crescimento = fracao(p.aumentoAnualAporte ?? 0);
  const meses = Math.max(0, Math.min(1200, Math.trunc(p.meses)));
  let saldo = p.inicial;
  let aportado = p.inicial;
  const pontos: PontoAportes[] = [];
  for (let m = 1; m <= meses; m++) {
    const aporte = p.aporteMensal * Math.pow(1 + crescimento, Math.floor((m - 1) / 12));
    saldo = saldo * (1 + i) + aporte;
    aportado += aporte;
    pontos.push({
      mes: m,
      aportado,
      saldo,
      juros: saldo - aportado,
      saldoReal: saldo / Math.pow(1 + inflMensal, m),
    });
  }
  return pontos;
}

// ------------------------------------------------------------ à vista ou parcelado
export interface ResultadoAvistaParcelado {
  totalParcelado: Centavos;
  /** Quanto as parcelas valem hoje, descontado o rendimento da aplicação. */
  valorPresenteParcelas: Centavos;
  /** Positivo: à vista sai mais barato. */
  vantagemAvista: Centavos;
  melhor: 'avista' | 'parcelado' | 'igual';
  /** Juros ao mês embutidos no parcelado em relação ao preço à vista (fração). */
  jurosEmbutidosMensal: number;
}

/**
 * Compara pagar à vista com pagar parcelado deixando o dinheiro aplicado.
 * Parcelas mensais; a primeira hoje (entrada) ou daqui a um mês.
 */
export function avistaOuParcelado(p: {
  precoAvista: Centavos;
  valorParcela: Centavos;
  parcelas: number;
  rendimentoAnual: PontosBase;
  primeiraHoje: boolean;
}): ResultadoAvistaParcelado {
  const n = Math.max(1, Math.trunc(p.parcelas));
  const i = mensalDeAnual(p.rendimentoAnual);
  const desloc = p.primeiraHoje ? 0 : 1;
  const vp = (taxa: number) => {
    let s = 0;
    for (let k = 0; k < n; k++) s += p.valorParcela / Math.pow(1 + taxa, k + desloc);
    return s;
  };
  const valorPresente = vp(i);
  const vantagem = valorPresente - p.precoAvista;
  // Juros embutidos: taxa que iguala as parcelas ao preço à vista (bisseção).
  let lo = 0;
  let hi = 1;
  let juros = 0;
  if (p.valorParcela * n > p.precoAvista) {
    for (let k = 0; k < 100; k++) {
      const meio = (lo + hi) / 2;
      if (vp(meio) > p.precoAvista) lo = meio;
      else hi = meio;
    }
    juros = (lo + hi) / 2;
  }
  return {
    totalParcelado: p.valorParcela * n,
    valorPresenteParcelas: arredondar(valorPresente),
    vantagemAvista: arredondar(vantagem),
    melhor: Math.abs(vantagem) < 100 ? 'igual' : vantagem > 0 ? 'avista' : 'parcelado',
    jurosEmbutidosMensal: juros,
  };
}
