import { Component, computed, signal } from '@angular/core';
import { reais } from '../../compartilhado/formatacao/numeros';
import { Campo, CamposForm, ValoresCampos } from '../../compartilhado/formularios/campos-form';
import {
  avistaOuParcelado,
  financiarOuJuntar,
  simularAportes,
} from '../../core/calculadoras/calculadoras';

const valor = (nome: string, rotulo: string, min?: number): Campo => ({
  nome,
  rotulo,
  tipo: 'valor',
  min,
});
const pct = (nome: string, rotulo: string): Campo => ({
  nome,
  rotulo,
  tipo: 'percentual',
  min: 0,
  max: 100,
});
const inteiro = (nome: string, rotulo: string): Campo => ({
  nome,
  rotulo,
  tipo: 'inteiro',
  min: 1,
  max: 600,
});

const cent = (v: ValoresCampos, n: string) => Math.round(Number(v[n]) * 100);
const texto = (centavos: number) => reais(centavos / 100);

interface Calculadora {
  titulo: string;
  campos: Campo[];
  iniciais: ValoresCampos;
  calcular: (v: ValoresCampos) => string[];
}

const CALCULADORAS: Calculadora[] = [
  {
    titulo: 'Juntar',
    campos: [
      valor('inicial', 'Valor inicial (R$)', 0),
      valor('aporte', 'Aporte por mês (R$)', 0),
      pct('taxa', 'Rendimento ao ano (%)'),
      inteiro('meses', 'Por quantos meses'),
    ],
    iniciais: { inicial: 0, taxa: 10, meses: 24 },
    calcular: (v) => {
      const fim = simularAportes({
        inicial: cent(v, 'inicial'),
        aporteMensal: cent(v, 'aporte'),
        rendimentoAnual: Number(v['taxa']) * 100,
        meses: Number(v['meses']),
      }).at(-1)!;
      return [
        `Você terá ${texto(fim.saldo)}.`,
        `Do seu bolso: ${texto(fim.aportado)}. Rendimento: ${texto(fim.juros)} (sem descontar imposto).`,
      ];
    },
  },
  {
    titulo: 'À vista?',
    campos: [
      valor('avista', 'Preço à vista (R$)'),
      valor('parcela', 'Valor da parcela (R$)'),
      inteiro('parcelas', 'Número de parcelas'),
      pct('taxa', 'Seu dinheiro rende ao ano (%)'),
    ],
    iniciais: { taxa: 10 },
    calcular: (v) => {
      const r = avistaOuParcelado({
        precoAvista: cent(v, 'avista'),
        valorParcela: cent(v, 'parcela'),
        parcelas: Number(v['parcelas']),
        rendimentoAnual: Number(v['taxa']) * 100,
        primeiraHoje: false,
      });
      const melhor =
        r.melhor === 'igual'
          ? 'Tanto faz.'
          : r.melhor === 'avista'
            ? 'Pague à vista.'
            : 'Parcele e deixe o dinheiro aplicado.';
      return [
        melhor,
        `Parcelado você paga ${texto(r.totalParcelado)}.`,
        `Juros embutidos: ${(r.jurosEmbutidosMensal * 100).toFixed(2).replace('.', ',')}% ao mês.`,
      ];
    },
  },
  {
    titulo: 'Financiar?',
    campos: [
      valor('bem', 'Valor do bem (R$)'),
      valor('entrada', 'Entrada (R$)', 0),
      pct('juros', 'Juros do financiamento ao mês (%)'),
      inteiro('prazo', 'Prazo em meses'),
      pct('rende', 'Seu dinheiro rende ao mês (%)'),
    ],
    iniciais: { entrada: 0, juros: 1.5, prazo: 48, rende: 0.8 },
    calcular: (v) => {
      const r = financiarOuJuntar({
        valorBem: cent(v, 'bem'),
        entrada: cent(v, 'entrada'),
        jurosFinanciamento: Number(v['juros']) * 100,
        prazoMeses: Number(v['prazo']),
        rendimentoMensal: Number(v['rende']) * 100,
      });
      return [
        `Financiando: parcela de ${texto(r.parcela)}, total de ${texto(r.totalFinanciado)} (${texto(r.jurosFinanciamento)} a mais).`,
        Number.isFinite(r.mesesJuntando)
          ? `Guardando a mesma parcela, você compra à vista em ${r.mesesJuntando} meses.`
          : 'Guardando a mesma parcela, não dá para juntar o valor.',
      ];
    },
  },
];

@Component({
  selector: 'app-calculadoras-page',
  imports: [CamposForm],
  template: `
    <h1>Calculadoras</h1>
    <div class="segmentos" role="group" aria-label="Calculadora">
      @for (c of calculadoras; track c.titulo) {
        <button type="button" [attr.aria-pressed]="atual() === c" (click)="trocar(c)">
          {{ c.titulo }}
        </button>
      }
    </div>
    @for (c of [atual()]; track c.titulo) {
      <app-campos-form
        [campos]="c.campos"
        [valores]="c.iniciais"
        rotuloSalvar="Calcular"
        [podeCancelar]="false"
        (salvar)="valores.set($event)"
      />
    }
    @if (resultado().length) {
      <section class="cartao" aria-live="polite">
        @for (linha of resultado(); track $index) {
          <p>{{ linha }}</p>
        }
      </section>
    }
  `,
})
export class CalculadorasPage {
  protected readonly calculadoras = CALCULADORAS;
  protected readonly atual = signal(CALCULADORAS[0]);
  protected readonly valores = signal<ValoresCampos | null>(null);
  protected readonly resultado = computed(() => {
    const v = this.valores();
    return v ? this.atual().calcular(v) : [];
  });

  protected trocar(c: Calculadora): void {
    this.valores.set(null);
    this.atual.set(c);
  }
}
