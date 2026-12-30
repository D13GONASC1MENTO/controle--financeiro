import { Component, input, linkedSignal, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { formatarValor, lerValor } from '../formatacao/numeros';

export interface Campo {
  nome: string;
  rotulo: string;
  tipo: 'texto' | 'valor' | 'percentual' | 'inteiro' | 'data' | 'mes' | 'opcao';
  opcional?: boolean;
  min?: number;
  max?: number;
  opcoes?: readonly { valor: string; rotulo: string }[];
  sugestoes?: readonly string[];
  ajuda?: string;
}

export type ValoresCampos = Record<string, string | number | null>;

/** Formulário genérico: mostra os campos, valida e devolve os valores já convertidos. */
@Component({
  selector: 'app-campos-form',
  imports: [MatButtonModule],
  template: `
    <form (submit)="enviar($event)">
      @for (c of campos(); track c.nome) {
        <label>
          {{ c.rotulo }}
          @if (c.tipo === 'opcao') {
            <select (change)="mudar(c.nome, $any($event.target).value)">
              @for (o of c.opcoes; track o.valor) {
                <option [value]="o.valor" [selected]="o.valor === textos()[c.nome]">
                  {{ o.rotulo }}
                </option>
              }
            </select>
          } @else {
            <input
              [type]="c.tipo === 'data' ? 'date' : c.tipo === 'mes' ? 'month' : 'text'"
              [attr.inputmode]="
                c.tipo === 'valor' || c.tipo === 'percentual'
                  ? 'decimal'
                  : c.tipo === 'inteiro'
                    ? 'numeric'
                    : null
              "
              [attr.list]="c.sugestoes ? 'lista-' + c.nome : null"
              [value]="textos()[c.nome]"
              (input)="mudar(c.nome, $any($event.target).value)"
            />
            @if (c.sugestoes) {
              <datalist [id]="'lista-' + c.nome">
                @for (s of c.sugestoes; track s) {
                  <option [value]="s"></option>
                }
              </datalist>
            }
          }
          @if (c.ajuda) {
            <small>{{ c.ajuda }}</small>
          }
          @if (erros()[c.nome]) {
            <small class="falha">{{ erros()[c.nome] }}</small>
          }
        </label>
      }
      <button matButton="filled" type="submit">{{ rotuloSalvar() }}</button>
      @if (podeCancelar()) {
        <button matButton type="button" (click)="cancelar.emit()">Cancelar</button>
      }
    </form>
  `,
})
export class CamposForm {
  readonly campos = input.required<readonly Campo[]>();
  readonly valores = input.required<ValoresCampos>();
  readonly rotuloSalvar = input('Salvar');
  readonly podeCancelar = input(true);
  readonly salvar = output<ValoresCampos>();
  readonly cancelar = output<void>();

  protected readonly erros = signal<Record<string, string>>({});
  protected readonly textos = linkedSignal<Record<string, string>>(() =>
    Object.fromEntries(
      this.campos().map((c) => {
        const v = this.valores()[c.nome];
        if (v === null || v === undefined) return [c.nome, c.opcoes?.[0].valor ?? ''];
        if (c.tipo === 'valor') return [c.nome, formatarValor(Number(v))];
        return [c.nome, c.tipo === 'percentual' ? String(v).replace('.', ',') : String(v)];
      }),
    ),
  );

  protected mudar(nome: string, valor: string): void {
    this.textos.update((t) => ({ ...t, [nome]: valor }));
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const saida: ValoresCampos = {};
    const erros: Record<string, string> = {};
    for (const c of this.campos()) {
      const texto = this.textos()[c.nome].trim();
      if (!texto) {
        if (!c.opcional) erros[c.nome] = 'Preencha este campo.';
        saida[c.nome] = null;
      } else if (c.tipo === 'valor' || c.tipo === 'percentual' || c.tipo === 'inteiro') {
        const n = lerValor(texto);
        const min = c.min ?? (c.tipo === 'valor' ? 0.01 : -Infinity);
        if (
          n === null ||
          (c.tipo === 'inteiro' && !Number.isInteger(n)) ||
          n < min ||
          n > (c.max ?? Infinity)
        ) {
          erros[c.nome] = 'Valor inválido.';
        }
        saida[c.nome] = n;
      } else {
        saida[c.nome] = texto;
      }
    }
    this.erros.set(erros);
    if (!Object.keys(erros).length) this.salvar.emit(saida);
  }
}
