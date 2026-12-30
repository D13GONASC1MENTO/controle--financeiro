import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { mesDe, rotuloMes, somarMeses } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { Icone } from '../../compartilhado/icones/icone';
import { analisar, folga } from '../../core/analise/analise';
import { DadosStore } from '../../core/banco/dados-store';
import { AlertasStore } from './alertas-store';

@Component({
  selector: 'app-alertas-page',
  imports: [MatButtonModule, Icone],
  templateUrl: './alertas-page.html',
  styleUrl: './alertas-page.scss',
})
export class AlertasPage {
  private readonly dados = inject(DadosStore);
  protected readonly store = inject(AlertasStore);

  protected readonly reais = reais;
  protected readonly cortes = [0, 25, 50, 100];
  protected readonly mes = signal(mesDe(this.dados.hoje()));
  protected readonly rotulo = computed(() => rotuloMes(this.mes()));
  protected readonly analise = computed(() =>
    analisar(this.store.meses(), this.mes(), this.dados.regras()),
  );
  protected readonly superfluos = computed(() => this.analise().gastos.filter((g) => g.superfluo));
  protected readonly demais = computed(() => this.analise().gastos.filter((g) => !g.superfluo));
  protected readonly folga = computed(() =>
    folga(this.store.meses(), this.dados.configuracao(), this.dados.hoje()),
  );

  protected andar(passo: number): void {
    this.mes.update((m) => somarMeses(m, passo));
  }
}
