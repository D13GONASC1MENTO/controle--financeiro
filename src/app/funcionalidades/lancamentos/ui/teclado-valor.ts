import { Component, model } from '@angular/core';
import { Icone } from '../../../compartilhado/icones/icone';

const LIMITE = 999_999_999;

/** Teclado grande, ao alcance do polegar. O valor é digitado em centavos: 1234 vira 12,34. */
@Component({
  selector: 'app-teclado-valor',
  imports: [Icone],
  template: `
    @for (tecla of teclas; track tecla) {
      <button type="button" (click)="digitar(tecla)">{{ tecla }}</button>
    }
    <button type="button" aria-label="Apagar" (click)="apagar()">
      <app-icone nome="apagar" />
    </button>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 2px;
    }
    button {
      height: 50px;
      border: 0;
      border-radius: 12px;
      background: none;
      cursor: pointer;
      color: inherit;
      font:
        500 22px system-ui,
        sans-serif;
      display: grid;
      place-items: center;
      touch-action: manipulation;
    }
    @media (max-height: 740px) {
      button {
        height: 42px;
      }
    }
    button:hover,
    button:active {
      background: var(--mat-sys-surface-container);
    }
  `,
  host: { '(window:keydown)': 'teclaFisica($event)' },
})
export class TecladoValor {
  readonly centavos = model.required<number>();
  protected readonly teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'];

  protected digitar(tecla: string): void {
    const novo = Number(`${this.centavos()}${tecla}`);
    if (novo <= LIMITE) this.centavos.set(novo);
  }

  /** No computador, dá para digitar o valor direto no teclado. */
  protected teclaFisica(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if ((e.target as Element | null)?.closest?.('input, select, textarea')) return;
    if (/^\d$/.test(e.key)) this.digitar(e.key);
    else if (e.key === 'Backspace') this.apagar();
  }

  protected apagar(): void {
    this.centavos.set(Math.floor(this.centavos() / 10));
  }
}
