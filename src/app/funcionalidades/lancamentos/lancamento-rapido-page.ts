import { Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { mesDe } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { DadosStore } from '../../core/banco/dados-store';
import { Dados, Lancamento } from '../../core/modelos/registros';
import { LancamentosStore } from './lancamentos-store';
import { LancamentoForm } from './ui/lancamento-form';

@Component({
  selector: 'app-lancamento-rapido-page',
  imports: [LancamentoForm, MatButtonModule],
  template: `
    <h1 [class.oculto]="!id()">{{ id() ? 'Editar lançamento' : 'Lançar' }}</h1>
    @if (id() && !atual()) {
      <p>Lançamento não encontrado.</p>
    } @else {
      <app-lancamento-form
        [hoje]="dados.hoje()"
        [categorias]="store.categorias()"
        [cartoes]="cartoes()"
        [previstos]="previstos()"
        [inicial]="atual()"
        (mesEscolhido)="mes.set($event)"
        (salvar)="salvar($event)"
      />
      @if (atual(); as l) {
        <button matButton class="excluir" (click)="excluir(l)">Excluir lançamento</button>
      }
    }
  `,
  styles: `
    .excluir {
      --mat-button-text-label-text-color: var(--mat-sys-error);
    }
  `,
})
export class LancamentoRapidoPage {
  /** Vem da rota quando é uma edição. */
  readonly id = input<string>();

  protected readonly dados = inject(DadosStore);
  protected readonly store = inject(LancamentosStore);
  private readonly avisar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly form = viewChild(LancamentoForm);

  protected readonly mes = signal(mesDe(this.dados.hoje()));
  protected readonly atual = computed(
    () => this.dados.lancamentos().find((l) => l.id === this.id()) ?? null,
  );
  protected readonly cartoes = computed(() => this.dados.cartoes().map((c) => c.nome));
  protected readonly previstos = computed(() => this.store.emAberto(this.mes(), this.id()));

  protected async excluir(l: Lancamento): Promise<void> {
    await this.router.navigateByUrl('/mes');
    await this.store.excluir(l.id);
    this.avisar
      .open('Lançamento excluído', 'Desfazer', { duration: 5000 })
      .onAction()
      // Salvar de novo com o mesmo id desfaz a exclusão.
      .subscribe(() => {
        const { id, updatedAt, deleted, ...dados } = l;
        void this.store.salvar(dados, id);
      });
  }

  protected async salvar(lancamento: Dados<Lancamento>): Promise<void> {
    const edicao = this.id();
    // Limpa antes de gravar, para um segundo toque não repetir o lançamento.
    if (!edicao) this.form()?.limpar();
    const novoId = await this.store.salvar(lancamento, edicao);
    const texto = `${lancamento.categoria}: ${reais(lancamento.valor)} salvo`;
    if (edicao) {
      this.avisar.open(texto, undefined, { duration: 2500 });
      await this.router.navigateByUrl('/mes');
    } else {
      this.avisar
        .open(texto, 'Desfazer', { duration: 4000, verticalPosition: 'top' })
        .onAction()
        .subscribe(() => void this.store.excluir(novoId));
    }
  }
}
