import { Chart, ChartConfiguration, Plugin, TooltipItem } from 'chart.js';
import { rotuloMes } from '../../compartilhado/formatacao/datas';
import { curto, reais } from '../../compartilhado/formatacao/numeros';
import { CORES } from '../../compartilhado/grafico/grafico';
import { Parcelamento } from '../../core/modelos/registros';
import { MesProjetado } from '../../core/projecao/motor';
import { ultimaParcela } from '../../core/projecao/previstos';
import { GRUPOS } from './resumos';

const TINTA = '#17211f';
const dica = {
  mode: 'index' as const,
  intersect: false,
  callbacks: {
    label: (i: { dataset: { label?: string }; raw: unknown }) =>
      `${i.dataset.label}: ${reais(Number(i.raw))}`,
  },
};
const legenda = {
  position: 'bottom' as const,
  labels: {
    padding: 14,
    // A cor cheia da série, mesmo quando há meses clareados.
    generateLabels: (grafico: Chart) =>
      grafico.data.datasets.map((d, i) => {
        const cor = Array.isArray(d.backgroundColor)
          ? String(d.backgroundColor[0])
          : String(d.borderColor);
        return {
          text: d.label ?? '',
          fillStyle: cor.slice(0, 7),
          strokeStyle: cor.slice(0, 7),
          fontColor: '#5d6967',
          lineWidth: 0,
          pointStyle: 'circle' as const,
          hidden: !grafico.isDatasetVisible(i),
          datasetIndex: i,
        };
      }),
    usePointStyle: true,
    boxHeight: 7,
  },
};
const eixoValor = {
  ticks: { callback: (v: string | number) => curto(Number(v)), maxTicksLimit: 6 },
  border: { display: false },
};
const eixoMes = {
  grid: { display: false },
  ticks: { maxRotation: 0, autoSkip: false, font: { size: 10 } },
};

/** Meses não escolhidos ficam mais claros. */
const destaque = (cor: string, escolhido: number, total: number) =>
  Array.from({ length: total }, (_, i) => (escolhido < 0 || i === escolhido ? cor : cor + '66'));

const inicial = (mes: string) => rotuloMes(mes).slice(0, 3);

/** Escreve o valor no fim do ano, para ler sem precisar tocar. */
function rotulosDeFimDeAno(meses: MesProjetado[]): Plugin {
  return {
    id: 'fimDeAno',
    afterDatasetsDraw(chart: Chart) {
      const { ctx, chartArea } = chart;
      const pontos = chart.getDatasetMeta(0).data;
      ctx.save();
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = TINTA;
      ctx.textAlign = 'right';
      meses.forEach((m, i) => {
        if (!m.mes.endsWith('-12')) return;
        const valor = Number(chart.data.datasets[0].data[i]);
        const y = Math.max(chartArea.top + 12, pontos[i].y - 10);
        // O contorno branco mantém o número legível quando cruza uma linha.
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#ffffff';
        ctx.strokeText(curto(valor), pontos[i].x, y);
        ctx.fillText(curto(valor), pontos[i].x, y);
        ctx.beginPath();
        ctx.arc(pontos[i].x, pontos[i].y, 4, 0, 2 * Math.PI);
        ctx.fillStyle = CORES.azul;
        ctx.fill();
        ctx.fillStyle = TINTA;
      });
      ctx.restore();
    },
  };
}

export function graficoSaldo(sem: MesProjetado[], com: MesProjetado[]): ChartConfiguration {
  const meses = sem.filter((m) => m.saldo !== null);
  const saldoCom = new Map(com.map((m) => [m.mes, m.saldo]));
  const serie = (label: string, data: number[], cor: string, preencher: boolean) => ({
    label,
    data,
    borderColor: cor,
    backgroundColor: cor + '1a',
    fill: preencher,
    borderWidth: 2,
    pointRadius: 0,
    pointHitRadius: 12,
  });
  return {
    type: 'line',
    data: {
      labels: meses.map((m) => rotuloMes(m.mes)),
      datasets: [
        serie(
          'Sem reajuste',
          meses.map((m) => m.saldo! / 100),
          CORES.azul,
          true,
        ),
        serie(
          'Com reajuste',
          meses.map((m) => (saldoCom.get(m.mes) ?? 0) / 100),
          CORES.laranja,
          false,
        ),
      ],
    },
    options: {
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 8, right: 4 } },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 14 } },
        y: eixoValor,
      },
      plugins: { legend: legenda, tooltip: dica },
    },
    plugins: [rotulosDeFimDeAno(meses)],
  };
}

export function graficoMensal(meses: MesProjetado[], escolhido: number): ChartConfiguration {
  const serie = (label: string, data: number[], cor: string) => ({
    label,
    data,
    backgroundColor: destaque(cor, escolhido, data.length),
    borderRadius: 3,
    maxBarThickness: 14,
  });
  return {
    type: 'bar',
    data: {
      labels: meses.map((m) => inicial(m.mes)),
      datasets: [
        serie(
          'Receitas',
          meses.map((m) => m.receitas / 100),
          CORES.azul,
        ),
        serie(
          'Despesas',
          meses.map((m) => m.despesas / 100),
          CORES.laranja,
        ),
      ],
    },
    options: {
      scales: { x: eixoMes, y: { ...eixoValor, beginAtZero: true } },
      plugins: { legend: legenda, tooltip: dica },
    },
  };
}

export function terminamNoMes(parcelamentos: Parcelamento[], mes: string): Parcelamento[] {
  return parcelamentos.filter((p) => ultimaParcela(p) === mes);
}

/** Barras empilhadas de um ano; o mês em que alguma parcela termina ganha um ✓. */
export function graficoComposicao(
  meses: MesProjetado[],
  parcelamentos: Parcelamento[],
  escolhido: number,
): ChartConfiguration {
  return {
    type: 'bar',
    data: {
      labels: meses.map((m) => [
        inicial(m.mes),
        terminamNoMes(parcelamentos, m.mes).length ? '✓' : '',
      ]),
      datasets: GRUPOS.map((g) => ({
        label: g.rotulo,
        data: meses.map((m) => m.despesasPorGrupo[g.grupo] / 100),
        backgroundColor: destaque(g.cor, escolhido, meses.length),
        borderColor: '#ffffff',
        borderWidth: { top: 2, right: 0, bottom: 0, left: 0 },
        maxBarThickness: 22,
      })),
    },
    options: {
      scales: {
        x: { ...eixoMes, stacked: true },
        y: { ...eixoValor, stacked: true, beginAtZero: true },
      },
      plugins: {
        legend: legenda,
        tooltip: {
          ...dica,
          callbacks: {
            ...dica.callbacks,
            title: (itens: TooltipItem<'bar'>[]) => rotuloMes(meses[itens[0].dataIndex].mes),
            footer: (itens: TooltipItem<'bar'>[]) =>
              terminamNoMes(parcelamentos, meses[itens[0].dataIndex].mes).map(
                (p) => `Última parcela: ${p.descricao}`,
              ),
          },
        },
      },
    } as ChartConfiguration<'bar'>['options'],
  } as ChartConfiguration;
}

export interface Fatia {
  categoria: string;
  centavos: number;
  cor: string;
}

/** Rosca com o total no centro. */
export function graficoRosca(lista: Fatia[], total: number): ChartConfiguration {
  const centro: Plugin = {
    id: 'centro',
    afterDraw(chart: Chart) {
      const { ctx, chartArea } = chart;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#5d6967';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('Total', x, y - 10);
      ctx.fillStyle = TINTA;
      ctx.font = '600 17px system-ui, sans-serif';
      ctx.fillText(reais(total / 100), x, y + 14);
      ctx.restore();
    },
  };
  return {
    type: 'doughnut',
    data: {
      labels: lista.map((f) => f.categoria),
      datasets: [
        {
          data: lista.map((f) => f.centavos / 100),
          backgroundColor: lista.map((f) => f.cor),
          borderColor: '#ffffff',
          borderWidth: 2,
        },
      ],
    },
    options: {
      cutout: '70%',
      onClick: undefined,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (i: TooltipItem<'doughnut'>) => `${i.label}: ${reais(Number(i.raw))}`,
          },
        },
      },
    } as ChartConfiguration<'doughnut'>['options'],
    plugins: [centro],
  } as ChartConfiguration;
}
