import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { rotuloMes, somarMeses } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { Campo, CamposForm, ValoresCampos } from '../../compartilhado/formularios/campos-form';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { gastoMensal, porMes } from '../../core/calculadoras/metas';
import { Meta } from '../../core/modelos/registros';
import { projetar } from '../../core/projecao/motor';

const CAMPOS: Campo[] = [
  { nome: 'nome', rotulo: 'Objetivo', tipo: 'texto' },
  { nome: 'valorAlvo', rotulo: 'Quanto quer juntar (R$)', tipo: 'valor' },
  { nome: 'guardado', rotulo: 'Quanto já tem guardado (R$)', tipo: 'valor', min: 0 },
  { nome: 'prazo', rotulo: 'Até quando', tipo: 'mes' },
];
const RESERVA = 'Reserva de emergência';

@Component({
  selector: 'app-metas-page',
  imports: [CamposForm, MatButtonModule],
  templateUrl: './metas-page.html',
  styles: '.trilho { margin: 4px 0 10px; }',
})
export class MetasPage {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);
  private readonly avisar = inject(MatSnackBar);

  protected readonly campos = CAMPOS;
  protected readonly reais = reais;
  protected readonly rotuloMes = rotuloMes;
  protected readonly edicao = signal<{ id?: string; valores: ValoresCampos } | null>(null);

  private readonly meses = computed(
    () => projetar(this.dados.dados(), true, this.dados.hoje()).meses,
  );
  /** Seis meses de despesas. */
  protected readonly reserva = computed(
    () => (gastoMensal(this.meses(), this.dados.hoje()) * 6) / 100,
  );
  protected readonly temReserva = computed(() =>
    this.dados.metas().some((m) => m.nome === RESERVA),
  );
  protected readonly metas = computed(() =>
    this.dados
      .metas()
      .map((meta) => ({
        meta,
        porMes: porMes(meta, this.dados.hoje()),
        pct: Math.min(100, Math.round((meta.guardado / meta.valorAlvo) * 100)),
      }))
      .sort((a, b) => a.meta.prazo.localeCompare(b.meta.prazo)),
  );
  protected readonly total = computed(() => this.metas().reduce((s, m) => s + m.porMes, 0));

  protected novo(valores: ValoresCampos = { guardado: 0 }): void {
    this.edicao.set({ valores });
  }

  protected criarReserva(): void {
    this.novo({
      nome: RESERVA,
      valorAlvo: this.reserva(),
      guardado: 0,
      prazo: somarMeses(this.dados.hoje().slice(0, 7), 12),
    });
  }

  protected editar(m: Meta): void {
    this.edicao.set({ id: m.id, valores: { ...m } as unknown as ValoresCampos });
    scrollTo({ top: 0 });
  }

  protected async salvar(valores: ValoresCampos): Promise<void> {
    const id = this.edicao()?.id;
    this.edicao.set(null);
    await this.repositorio.salvar('Metas', valores as never, id);
  }

  protected async excluir(m: Meta): Promise<void> {
    await this.repositorio.excluir('Metas', m.id);
    this.avisar.open(`${m.nome} foi para a lixeira.`, undefined, { duration: 4000 });
  }
}
