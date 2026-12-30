import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);
Chart.defaults.font.family = 'system-ui, sans-serif';
Chart.defaults.font.size = 12;
Chart.defaults.color = '#5d6967';
Chart.defaults.borderColor = '#e9eded';

/** Cores validadas para daltonismo, sempre usadas nesta ordem. */
export const CORES = {
  azul: '#257de0',
  laranja: '#f47230',
  verde: '#00b894',
  amarelo: '#f2a600',
  rosa: '#ee7fac',
  cinza: '#9e9e9e',
};

/** Desenha um gráfico do Chart.js, refaz quando a configuração muda e informa o ponto tocado. */
@Component({
  selector: 'app-grafico',
  template: `<canvas #tela role="img" [attr.aria-label]="descricao()"></canvas>`,
  styles: `
    :host {
      display: block;
      position: relative;
      min-width: 0;
    }
  `,
  host: { '[style.height.px]': 'altura()' },
})
export class Grafico {
  readonly config = input.required<ChartConfiguration>();
  readonly descricao = input.required<string>();
  readonly altura = input(260);
  readonly tocou = output<number>();
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private grafico?: Chart;

  constructor() {
    effect(() => {
      const config = this.config();
      this.grafico?.destroy();
      this.grafico = new Chart(this.tela().nativeElement, {
        ...config,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          // Vale tocar em qualquer ponto da coluna, não só sobre a barra fina.
          onClick: (evento: { native: Event | null }) => {
            const alvo = this.grafico?.getElementsAtEventForMode(
              evento.native!,
              'index',
              { intersect: false },
              true,
            )[0];
            if (alvo) this.tocou.emit(alvo.index);
          },
          ...config.options,
        },
      } as ChartConfiguration);
    });
    inject(DestroyRef).onDestroy(() => this.grafico?.destroy());
  }
}
