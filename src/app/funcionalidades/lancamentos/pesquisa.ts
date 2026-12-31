import { formatarValor } from '../../compartilhado/formatacao/numeros';

/** Sem acento e sem maiúsculas: "farmacia" encontra "Farmácia". */
const simples = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Todas as palavras digitadas precisam aparecer nos textos ou no valor. */
export function combina(termo: string, textos: (string | null)[], centavos: number): boolean {
  const valor = formatarValor(centavos / 100);
  const onde = simples([...textos, valor, valor.replace(/\./g, '')].filter(Boolean).join(' '));
  return simples(termo)
    .split(/\s+/)
    .every((palavra) => onde.includes(palavra));
}
