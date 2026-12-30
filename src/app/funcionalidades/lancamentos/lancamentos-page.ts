import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { diaMes, mesDe, rotuloMes, somarMeses } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { AJUSTE_DE_SALDO } from '../../compartilhado/formatacao/rotulos';
import { Icone } from '../../compartilhado/icones/icone';
import { DadosStore } from '../../core/banco/dados-store';
import { Lancamento } from '../../core/modelos/registros';
import { Movimento } from '../../core/projecao/previstos';
import { LancamentosStore } from './lancamentos-store';

@Component({
  selector: 'app-lancamentos-page',
  imports: [RouterLink, MatButtonModule, Icone],
  templateUrl: './lancamentos-page.html',
})
export class LancamentosPage {
  private readonly dados = inject(DadosStore);
  private readonly store = inject(LancamentosStore);
  private readonly avisar = inject(MatSnackBar);

  protected readonly mes = signal(mesDe(this.dados.hoje()));
  protected readonly rotulo = computed(() => rotuloMes(this.mes()));
  protected readonly reais = reais;
  protected readonly diaMes = diaMes;

  protected readonly lancamentos = computed(() =>
    this.dados
      .lancamentos()
      .filter((l) => mesDe(l.data) === this.mes())
      .sort((a, b) => b.data.localeCompare(a.data) || b.updatedAt.localeCompare(a.updatedAt)),
  );
  protected readonly emAberto = computed(() =>
    this.store.emAberto(this.mes()).sort((a, b) => a.data.localeCompare(b.data)),
  );
  protected readonly totais = computed(() => {
    const somar = (tipo: string) =>
      this.lancamentos()
        .filter((l) => l.tipo === tipo && l.categoria !== AJUSTE_DE_SALDO)
        .reduce((s, l) => s + Math.round(l.valor * 100), 0) / 100;
    return { receitas: somar('receita'), despesas: somar('despesa') };
  });

  protected andar(passo: number): void {
    this.mes.update((m) => somarMeses(m, passo));
  }

  /** Cria o lançamento ligado ao item previsto, para ele não ser somado duas vezes. */
  protected async pagar(p: Movimento): Promise<void> {
    const hoje = this.dados.hoje();
    const data = mesDe(hoje) === p.mes ? hoje : p.data;
    const id = await this.store.salvar({
      data,
      tipo: p.tipo,
      categoria: p.categoria,
      descricao: p.descricao,
      valor: p.centavos / 100,
      formaPagamento: null,
      status: 'pago',
      origemId: p.origemId,
      competencia: p.mes,
      idExterno: null,
    });
    this.avisar
      .open(
        `${p.descricao} marcada como ${p.tipo === 'receita' ? 'recebida' : 'paga'}`,
        'Desfazer',
        { duration: 5000 },
      )
      .onAction()
      .subscribe(() => void this.store.excluir(id));
  }

  protected async excluir(l: Lancamento): Promise<void> {
    await this.store.excluir(l.id);
    this.avisar
      .open('Lançamento excluído', 'Desfazer', { duration: 5000 })
      .onAction()
      // Salvar de novo com o mesmo id desfaz a exclusão.
      .subscribe(() => {
        const { id, updatedAt, syncStatus, deleted, ...dados } = l;
        void this.store.salvar(dados, id);
      });
  }
}
