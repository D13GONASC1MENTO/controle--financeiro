const FORMATO_NUMERO = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1234.5 vira "1.234,50". */
export function formatarValor(valor: number): string {
  return FORMATO_NUMERO.format(valor);
}

/** Aceita "1.234,56", "1234,56", "1234.56" e "R$ 10". Devolve null se não for número. */
export function lerValor(texto: string): number | null {
  let t = texto.replace(/R\$|\s/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(Number(t) * 100) / 100;
}

/** 1234.5 vira "R$ 1.234,50". */
export const reais = (valor: number): string =>
  `${valor < 0 ? '-' : ''}R$ ${formatarValor(Math.abs(valor))}`;

/** Versão curta para eixos de gráfico: 12500 vira "13 mil". */
export const curto = (valor: number): string =>
  new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(valor);
