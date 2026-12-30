/** Datas em texto (AAAA-MM-DD e AAAA-MM), sem surpresas de fuso horário. */
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function hojeIso(agora = new Date()): string {
  const d2 = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${d2(agora.getMonth() + 1)}-${d2(agora.getDate())}`;
}

export const mesDe = (data: string): string => data.slice(0, 7);
export const anoDe = (mesOuData: string): number => Number(mesOuData.slice(0, 4));

export function somarMeses(mes: string, quantidade: number): string {
  const total = anoDe(mes) * 12 + Number(mes.slice(5, 7)) - 1 + quantidade;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function somarDias(data: string, quantidade: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + quantidade);
  return d.toISOString().slice(0, 10);
}

export function ultimoDia(mes: string): number {
  return new Date(Date.UTC(anoDe(mes), Number(mes.slice(5, 7)), 0)).getUTCDate();
}

/** "2027-03" vira "mar/27". */
export const rotuloMes = (mes: string): string =>
  `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`;

const NOMES_MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "2027-03" vira "Março de 2027". */
export const nomeMes = (mes: string): string =>
  `${NOMES_MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

/** "Hoje", "Ontem" ou "Terça, 09/03". */
export function nomeDia(data: string, hoje: string): string {
  if (data === hoje) return 'Hoje';
  if (data === somarDias(hoje, -1)) return 'Ontem';
  return `${DIAS[new Date(`${data}T12:00:00Z`).getUTCDay()]}, ${diaMes(data)}`;
}

/** "2027-03-09" vira "09/03". */
export const diaMes = (data: string): string => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
