import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../compartilhado/icones/icone';
import { DadosStore } from '../../core/banco/dados-store';

@Component({
  selector: 'app-mais-page',
  imports: [RouterLink, Icone],
  template: `
    <h1>Mais</h1>
    @if (passos().some(pendente)) {
      <section class="cartao">
        <h2>Comece por aqui</h2>
        <ul class="lista">
          @for (p of passos(); track p.nome) {
            <li>
              <a class="principal" [routerLink]="p.rota">{{ p.feito ? '✓' : '○' }} {{ p.nome }}</a>
            </li>
          }
        </ul>
      </section>
    }
    <ul class="lista">
      @for (i of itens; track i.rota) {
        <li>
          <a class="principal" [routerLink]="i.rota"
            >{{ i.nome }}<small>{{ i.detalhe }}</small></a
          >
          <app-icone nome="proximo" />
        </li>
      }
    </ul>
  `,
  styles: `
    app-icone {
      width: 18px;
      height: 18px;
      color: var(--mat-sys-outline);
    }
    li {
      position: relative;
    }
    a::after {
      content: '';
      position: absolute;
      inset: 0 -16px;
    }
  `,
})
export class MaisPage {
  private readonly dados = inject(DadosStore);

  protected readonly itens = [
    { rota: '/planejar', nome: 'Planejar', detalhe: 'Contas fixas, parcelas e gastos anuais' },
    { rota: '/conferir', nome: 'Conferir saldo', detalhe: 'Bater o app com o banco' },
    { rota: '/cartoes', nome: 'Cartões', detalhe: 'Faturas e limite' },
    { rota: '/metas', nome: 'Metas', detalhe: 'Reserva de emergência e objetivos' },
    { rota: '/linha', nome: 'Linha do tempo', detalhe: 'Quando cada parcela termina' },
    {
      rota: '/calculadoras',
      nome: 'Calculadoras',
      detalhe: 'Juros, à vista ou parcelado, financiar',
    },
    { rota: '/lixeira', nome: 'Lixeira', detalhe: 'Recuperar o que foi excluído' },
    {
      rota: '/configuracoes',
      nome: 'Configurações',
      detalhe: 'Conta, saldo, extrato, planilha e backup',
    },
  ];

  protected readonly passos = computed(() => [
    {
      nome: 'Informar o saldo de hoje',
      rota: '/configuracoes',
      feito: this.dados.configuracao().saldoInicial !== 0,
    },
    {
      nome: 'Cadastrar o salário',
      rota: '/planejar',
      feito: this.dados.recorrencias().some((r) => r.tipo === 'receita'),
    },
    {
      nome: 'Cadastrar as contas fixas',
      rota: '/planejar',
      feito: this.dados.recorrencias().some((r) => r.tipo === 'despesa'),
    },
  ]);
  protected readonly pendente = (p: { feito: boolean }) => !p.feito;
}
