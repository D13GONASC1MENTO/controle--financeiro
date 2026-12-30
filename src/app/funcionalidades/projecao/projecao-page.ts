import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { anoDe, mesDe, nomeMes, rotuloMes } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { Grafico } from '../../compartilhado/grafico/grafico';
import { DadosStore } from '../../core/banco/dados-store';
import { projetar } from '../../core/projecao/motor';
import {
  graficoComposicao,
  graficoMensal,
  graficoRosca,
  graficoSaldo,
  terminamNoMes,
} from './graficos';
import { categorias, secoesDoMes } from './resumos';
import { DetalheMes } from './ui/detalhe-mes';
import { RankingCategorias } from './ui/ranking-categorias';

@Component({
  selector: 'app-projecao-page',
  imports: [Grafico, RouterLink, DetalheMes, RankingCategorias],
  templateUrl: './projecao-page.html',
  styleUrl: './projecao-page.scss',
})
export class ProjecaoPage {
  private readonly dados = inject(DadosStore);

  protected readonly reais = reais;
  protected readonly inteiro = (centavos: number) =>
    Math.round(centavos / 100).toLocaleString('pt-BR');
  protected readonly rotuloMes = rotuloMes;
  protected readonly nomeMes = nomeMes;

  /** Uma pergunta por vez, em vez de tudo numa página só. */
  protected readonly visoes = [
    { id: 'saldo', nome: 'Saldo' },
    { id: 'meses', nome: 'Meses' },
    { id: 'categorias', nome: 'Categorias' },
  ] as const;
  protected readonly visao = signal<'saldo' | 'meses' | 'categorias'>('saldo');

  protected readonly comReajuste = signal(false);
  private readonly sem = computed(() => projetar(this.dados.dados(), false, this.dados.hoje()));
  private readonly com = computed(() => projetar(this.dados.dados(), true, this.dados.hoje()));
  private readonly projecao = computed(() => (this.comReajuste() ? this.com() : this.sem()));
  protected readonly anos = computed(() => this.projecao().anos);

  protected readonly vazio = computed(() => {
    const d = this.dados.dados();
    return (
      !d.lancamentos.length &&
      !d.recorrencias.length &&
      !d.parcelamentos.length &&
      !d.provisoes.length
    );
  });

  /** Um único ano escolhido vale para a tela toda. Começa no primeiro com 3 meses ou mais. */
  private readonly primeiroAno = computed(() => {
    const meses = this.projecao().meses;
    const cheio = this.anos().find((a) => meses.filter((m) => anoDe(m.mes) === a.ano).length >= 3);
    return cheio?.ano ?? this.anos()[0]?.ano ?? anoDe(this.dados.hoje());
  });
  protected readonly ano = linkedSignal(() => this.primeiroAno());
  private readonly indiceAno = computed(() => this.anos().findIndex((a) => a.ano === this.ano()));
  protected readonly resumo = computed(() => this.anos()[this.indiceAno()]);
  protected readonly anterior = computed(() => this.anos()[this.indiceAno() - 1]);
  protected readonly meses = computed(() =>
    this.projecao().meses.filter((m) => anoDe(m.mes) === this.ano()),
  );

  /** Mês em detalhe: o atual, se for do ano escolhido; senão, o primeiro. */
  private readonly mesInicial = computed(() => {
    const atual = mesDe(this.dados.hoje());
    return anoDe(atual) === this.ano() ? atual : `${this.ano()}-01`;
  });
  protected readonly mes = linkedSignal(() => this.mesInicial());
  private readonly indiceMes = computed(() => this.meses().findIndex((m) => m.mes === this.mes()));
  protected readonly detalhe = computed(() => this.meses()[this.indiceMes()]);
  protected readonly secoes = computed(() => (this.detalhe() ? secoesDoMes(this.detalhe()) : []));
  protected readonly terminam = computed(() =>
    terminamNoMes(this.dados.parcelamentos(), this.mes()),
  );

  protected readonly economia = computed(() =>
    this.resumo() ? this.resumo().receitas - this.resumo().despesas : 0,
  );
  protected readonly taxa = computed(() => {
    const r = this.resumo();
    return r?.receitas ? Math.round((this.economia() / r.receitas) * 100) : 0;
  });
  protected readonly metaAnual = computed(() => {
    const c = this.dados.configuracao();
    return Math.round((c.metaEconomiaAnual || c.metaEconomiaMensal * 12) * 100);
  });
  protected readonly pctMeta = computed(() =>
    this.metaAnual() ? Math.max(0, Math.round((this.economia() / this.metaAnual()) * 100)) : 0,
  );

  protected readonly graficoSaldo = computed(() =>
    graficoSaldo(this.sem().meses, this.com().meses),
  );
  protected readonly graficoMensal = computed(() => graficoMensal(this.meses(), this.indiceMes()));
  protected readonly graficoComposicao = computed(() =>
    graficoComposicao(this.meses(), this.dados.parcelamentos(), this.indiceMes()),
  );

  protected readonly periodo = signal<'ano' | 'mes'>('ano');
  protected readonly categorias = computed(() =>
    categorias(this.periodo() === 'ano' ? this.meses() : this.detalhe() ? [this.detalhe()] : []),
  );
  protected readonly graficoRosca = computed(() => {
    const lista = this.categorias();
    const resto = lista.slice(5).reduce((s, c) => s + c.centavos, 0);
    const fatias = resto
      ? [...lista.slice(0, 5), { categoria: 'Demais', centavos: resto, cor: '#9e9e9e' }]
      : lista;
    return graficoRosca(
      fatias,
      lista.reduce((s, c) => s + c.centavos, 0),
    );
  });

  protected escolherMes(indice: number): void {
    const m = this.meses()[indice];
    if (m) this.mes.set(m.mes);
  }
}
