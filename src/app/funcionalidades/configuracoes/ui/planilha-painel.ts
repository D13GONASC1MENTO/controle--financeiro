import { Component, input, linkedSignal, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

export interface OpcoesPlanilha {
  ano: number;
  comReajuste: boolean;
}

@Component({
  selector: 'app-planilha-painel',
  imports: [MatButtonModule],
  template: `
    <p>
      Gera um arquivo do Excel (.xlsx), que também abre no Google Planilhas. É uma cópia: mudar o
      arquivo não muda o app.
    </p>
    <label>
      Ano do painel
      <select (change)="ano.set(+$any($event.target).value)">
        @for (a of anos(); track a) {
          <option [value]="a" [selected]="a === ano()">{{ a }}</option>
        }
      </select>
    </label>
    <label class="linha">
      <input
        type="checkbox"
        [checked]="comReajuste()"
        (change)="comReajuste.set($any($event.target).checked)"
      />
      Com reajuste anual
    </label>
    <button
      matButton="filled"
      [disabled]="ocupado()"
      (click)="exportar.emit({ ano: ano(), comReajuste: comReajuste() })"
    >
      {{ ocupado() ? 'Gerando…' : 'Exportar planilha' }}
    </button>
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
    }
  `,
})
export class PlanilhaPainel {
  readonly anos = input.required<number[]>();
  readonly anoAtual = input.required<number>();
  readonly ocupado = input(false);
  readonly exportar = output<OpcoesPlanilha>();

  protected readonly ano = linkedSignal(() =>
    this.anos().includes(this.anoAtual()) ? this.anoAtual() : (this.anos()[0] ?? this.anoAtual()),
  );
  protected readonly comReajuste = signal(false);
}
