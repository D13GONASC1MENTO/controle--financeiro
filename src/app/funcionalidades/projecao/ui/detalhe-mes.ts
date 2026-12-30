import { Component, input } from '@angular/core';
import { reais } from '../../../compartilhado/formatacao/numeros';
import { Parcelamento } from '../../../core/modelos/registros';
import { MesProjetado } from '../../../core/projecao/motor';
import { Secao } from '../resumos';

/** Tudo o que entra e sai em um mês, item por item. */
@Component({
  selector: 'app-detalhe-mes',
  template: `
    <dl class="totais">
      <div>
        <dt>Entra</dt>
        <dd>{{ reais(mes().receitas / 100) }}</dd>
      </div>
      <div>
        <dt>Sai</dt>
        <dd>{{ reais(mes().despesas / 100) }}</dd>
      </div>
      <div>
        <dt>Sobra</dt>
        <dd [class.negativo]="mes().receitas < mes().despesas">
          {{ reais((mes().receitas - mes().despesas) / 100) }}
        </dd>
      </div>
      @if (mes().saldo !== null) {
        <div>
          <dt>Saldo no fim do mês</dt>
          <dd [class.negativo]="mes().saldo! < 0">{{ reais(mes().saldo! / 100) }}</dd>
        </div>
      }
    </dl>
    @for (s of secoes(); track s.titulo) {
      <h3>
        <span>{{ s.titulo }}</span><span>{{ reais(s.total / 100) }}</span>
      </h3>
      <ul>
        @for (l of s.linhas; track l.descricao) {
          <li>
            <span>{{ l.descricao }}{{ l.vezes > 1 ? ' (' + l.vezes + 'x)' : '' }}</span
            ><span>{{ reais(l.centavos / 100) }}</span>
          </li>
        }
      </ul>
    } @empty {
      <p>Nada previsto nem lançado neste mês.</p>
    }
    @for (p of terminam(); track p.id) {
      <p class="fim">
        ✓ Última parcela de {{ p.descricao }}: depois sobram {{ reais(p.valorParcela) }} a mais por
        mês.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .totais {
      margin: 8px 0;
    }
    .totais div,
    h3,
    li {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .totais div {
      padding: 3px 0;
    }
    dd {
      margin: 0;
      font-weight: 600;
      white-space: nowrap;
    }
    h3 {
      margin: 14px 0 4px;
      padding-bottom: 4px;
      border-bottom: 2px solid var(--mat-sys-outline-variant);
      font: var(--mat-sys-title-small);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      padding: 4px 0;
    }
    li span:first-child {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    li span:last-child {
      white-space: nowrap;
    }
    .negativo {
      color: var(--mat-sys-error);
    }
    .fim {
      color: #006c10;
      font-weight: 500;
    }
  `,
})
export class DetalheMes {
  readonly mes = input.required<MesProjetado>();
  readonly secoes = input.required<Secao[]>();
  readonly terminam = input.required<Parcelamento[]>();
  protected readonly reais = reais;
}
