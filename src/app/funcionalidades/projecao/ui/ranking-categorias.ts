import { Component, input } from '@angular/core';
import { reais } from '../../../compartilhado/formatacao/numeros';
import { Categoria } from '../resumos';

/** Categorias da maior para a menor; toque para ver os itens de cada uma. */
@Component({
  selector: 'app-ranking-categorias',
  template: `
    @for (c of categorias(); track c.categoria) {
      <details>
        <summary>
          <span class="topo">
            <i [style.background]="c.cor"></i>
            <span class="nome">{{ c.categoria }}</span>
            <b>{{ reais(c.centavos / 100) }}</b>
            <small>{{ c.pct }}%</small>
          </span>
          <span class="barra"
            ><i
              [style.width.%]="(c.centavos / categorias()[0].centavos) * 100"
              [style.background]="c.cor"
            ></i
          ></span>
        </summary>
        <ul>
          @for (l of c.linhas; track l.descricao) {
            <li>
              <span>{{ l.descricao }}{{ l.vezes > 1 ? ' (' + l.vezes + 'x)' : '' }}</span
              ><span>{{ reais(l.centavos / 100) }}</span>
            </li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-top: 12px;
      min-width: 0;
    }
    summary {
      display: grid;
      gap: 6px;
      padding: 8px 0;
    }
    summary::after {
      display: none;
    }
    .topo,
    li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .topo i {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      flex: none;
    }
    .nome {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    b {
      font-weight: 600;
      white-space: nowrap;
    }
    small {
      width: 34px;
      text-align: right;
    }
    .barra {
      display: block;
      height: 4px;
      border-radius: 4px;
      background: var(--mat-sys-surface-container);
    }
    .barra i {
      display: block;
      height: 100%;
      border-radius: 4px;
    }
    ul {
      list-style: none;
      margin: 0 0 8px;
      padding: 0 0 0 18px;
      color: var(--mat-sys-on-surface-variant);
    }
    li {
      justify-content: space-between;
      padding: 3px 0;
    }
  `,
})
export class RankingCategorias {
  readonly categorias = input.required<Categoria[]>();
  protected readonly reais = reais;
}
