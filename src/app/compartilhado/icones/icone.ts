import { Component, input } from '@angular/core';

/** Ícones desenhados no próprio app, para funcionar sem internet. */
const DESENHOS = {
  lancar: 'M12 5v14M5 12h14',
  mes: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  projecao: 'M4 19h16M5 15l5-5 3 3 6-7',
  linha: 'M4 6h9M8 12h10M5 18h7',
  mais: 'M5 12h.5M12 12h.5M19 12h.5',
  buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  alerta: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  planejar: 'M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1',
  ajustes: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  anterior: 'M15 5l-7 7 7 7',
  proximo: 'M9 5l7 7-7 7',
  apagar: 'M9 5h11v14H9l-6-7zM12 9l5 6M17 9l-5 6',
  excluir: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
} as const;

export type NomeIcone = keyof typeof DESENHOS;

@Component({
  selector: 'app-icone',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="desenho()" /></svg>`,
  styles: `
    :host {
      display: inline-flex;
      width: 24px;
      height: 24px;
    }
    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icone {
  readonly nome = input.required<NomeIcone>();
  protected desenho() {
    return DESENHOS[this.nome()];
  }
}
