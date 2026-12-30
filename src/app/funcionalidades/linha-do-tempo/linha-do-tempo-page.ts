import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { mesDe, rotuloMes } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { DadosStore } from '../../core/banco/dados-store';
import { projetar } from '../../core/projecao/motor';
import { ultimaParcela } from '../../core/projecao/previstos';

@Component({
  selector: 'app-linha-do-tempo-page',
  imports: [MatButtonModule],
  templateUrl: './linha-do-tempo-page.html',
  styleUrl: './linha-do-tempo-page.scss',
})
export class LinhaDoTempoPage {
  private readonly dados = inject(DadosStore);

  protected readonly reais = reais;
  protected readonly rotuloMes = rotuloMes;
  protected readonly comReajuste = signal(true);
  protected readonly quantos = signal(24);

  /** Parcelamentos em andamento ou futuros, com a posição da barra entre hoje e a última quitação. */
  protected readonly parcelas = computed(() => {
    const atual = mesDe(this.dados.hoje());
    const indice = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7));
    const ativas = this.dados
      .parcelamentos()
      .filter((p) => ultimaParcela(p) >= atual)
      .sort((a, b) => ultimaParcela(a).localeCompare(ultimaParcela(b)));
    if (!ativas.length) return [];
    const total = indice(ultimaParcela(ativas[ativas.length - 1])) - indice(atual) + 1;
    return ativas.map((p) => {
      const inicio = Math.max(0, indice(p.mesPrimeiraParcela) - indice(atual));
      const fim = indice(ultimaParcela(p)) - indice(atual) + 1;
      const restantes = fim - inicio;
      return {
        p,
        fim: ultimaParcela(p),
        restantes,
        falta: restantes * p.valorParcela,
        esquerda: (inicio / total) * 100,
        largura: ((fim - inicio) / total) * 100,
      };
    });
  });

  private readonly todos = computed(() => {
    const atual = mesDe(this.dados.hoje());
    const parcelas = this.dados.parcelamentos();
    return projetar(this.dados.dados(), this.comReajuste(), this.dados.hoje())
      .meses.filter((m) => m.mes >= atual)
      .map((m) => ({
        ...m,
        terminam: parcelas.filter((p) => ultimaParcela(p) === m.mes),
      }));
  });
  protected readonly meses = computed(() => this.todos().slice(0, this.quantos()));
  protected readonly temMais = computed(() => this.todos().length > this.quantos());
}
