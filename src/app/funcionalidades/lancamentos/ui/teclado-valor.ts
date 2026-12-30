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
      gap: 6px;
    }
    button {
      height: 48px;
      border: 0;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      color: inherit;
      font:
        500 20px system-ui,
        sans-serif;
      display: grid;
      place-items: center;
      touch-action: manipulation;
    }
    button:active {
      background: var(--mat-sys-surface-container-highest);
    }
  `,
})
export class TecladoValor {
  readonly centavos = model.required<number>();
  protected readonly teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'];

  protected digitar(tecla: string): void {
    const novo = Number(`${this.centavos()}${tecla}`);
    if (novo <= LIMITE) this.centavos.set(novo);
  }

  protected apagar(): void {
    this.centavos.set(Math.floor(this.centavos() / 10));
  }
}
