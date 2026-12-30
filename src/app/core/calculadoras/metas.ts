import { Meta } from '../modelos/registros';
import { MesProjetado } from '../projecao/motor';

const mesesEntre = (de: string, ate: string) =>
  (Number(ate.slice(0, 4)) - Number(de.slice(0, 4))) * 12 +
  Number(ate.slice(5, 7)) -
  Number(de.slice(5, 7));

/** Quanto guardar por mês (centavos), contando o mês atual. */
export function porMes(meta: Meta, hoje: string): number {
  const meses = Math.max(1, mesesEntre(hoje.slice(0, 7), meta.prazo) + 1);
  return Math.max(
    0,
    Math.ceil((Math.round(meta.valorAlvo * 100) - Math.round(meta.guardado * 100)) / meses),
  );
}

/** Média de despesas (centavos) dos 3 próximos meses com gasto, a partir do atual. */
export function gastoMensal(meses: MesProjetado[], hoje: string): number {
  const proximos = meses.filter((m) => m.mes >= hoje.slice(0, 7) && m.despesas > 0).slice(0, 3);
  return proximos.length
    ? Math.round(proximos.reduce((s, m) => s + m.despesas, 0) / proximos.length)
    : 0;
}
