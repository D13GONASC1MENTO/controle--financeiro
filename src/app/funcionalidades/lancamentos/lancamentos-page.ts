import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { diaMes, mesDe, nomeDia, nomeMes } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { AJUSTE_DE_SALDO } from '../../compartilhado/formatacao/rotulos';
import { Icone } from '../../compartilhado/icones/icone';
import { DadosStore } from '../../core/banco/dados-store';
import { Lancamento } from '../../core/modelos/registros';
import { Movimento } from '../../core/projecao/previstos';
import { combina } from './pesquisa';
import { LancamentosStore } from './lancamentos-store';

@Component({
  selector: 'app-lancamentos-page',
  imports: [RouterLink, MatButtonModule, Icone],
  templateUrl: './lancamentos-page.html',
  styles: `
    .pesquisa {
      display: flex;
      gap: 8px;
    }
    .pesquisa input {
      flex: 1;
    }
    h3 {
      margin: 12px 0 6px;
      color: var(--mat-sys-on-surface-variant);
      font-size: 13px;
      font-weight: 500;
    }
    h2 + h3 {
      margin-top: 0;
    }
    .hoje {
      justify-self: center;
      margin: -12px 0;
    }
    // A linha inteira abre o lançamento, não só o texto.
    li {
      position: relative;
    }
    a.principal::after {
      content: '';
      position: absolute;
      inset: 0 -16px;
    }
  `,
})
export class LancamentosPage {
  private readonly dados = inject(DadosStore);
  private readonly store = inject(LancamentosStore);
  private readonly avisar = inject(MatSnackBar);

  protected readonly hoje = this.dados.hoje;
  private readonly mes = this.store.mes;
  protected readonly mesAtual = computed(() => this.mes() === mesDe(this.hoje()));
  protected readonly rotulo = computed(() => nomeMes(this.mes()));
  protected readonly reais = reais;
  protected readonly nomeDia = nomeDia;

  private readonly lancamentos = computed(() =>
    this.dados
      .lancamentos()
      .filter((l) => mesDe(l.data) === this.mes())
      .sort((a, b) => b.data.localeCompare(a.data) || b.updatedAt.localeCompare(a.updatedAt)),
  );
  protected readonly busca = this.store.busca;
  protected readonly encontrados = computed(() => {
    const termo = this.busca() ?? '';
    return this.lancamentos().filter((l) =>
      combina(termo, [l.descricao, l.categoria, l.formaPagamento], Math.round(l.valor * 100)),
    );
  });
  protected readonly resumoBusca = computed(() => {
    const itens = this.encontrados();
    const centavos = itens
      .filter((l) => l.tipo === 'despesa' && l.categoria !== AJUSTE_DE_SALDO)
      .reduce((s, l) => s + Math.round(l.valor * 100), 0);
    const quantos = itens.length === 1 ? '1 lançamento' : `${itens.length} lançamentos`;
    return centavos ? `${quantos}, ${reais(centavos / 100)} em gastos` : quantos;
  });

  protected alternarBusca(): void {
    this.busca.update((b) => (b === null ? '' : null));
  }

  protected readonly dias = computed(() => {
    const dias: { data: string; itens: Lancamento[] }[] = [];
    for (const l of this.encontrados()) {
      if (dias.at(-1)?.data !== l.data) dias.push({ data: l.data, itens: [] });
      dias.at(-1)!.itens.push(l);
    }
    return dias;
  });
  protected readonly emAberto = computed(() => {
    const termo = this.busca() ?? '';
    return this.store
      .emAberto(this.mes())
      .filter((p) => combina(termo, [p.descricao, p.categoria], p.centavos))
      .sort((a, b) => a.data.localeCompare(b.data));
  });
  protected readonly totais = computed(() => {
    const somar = (tipo: string) =>
      this.lancamentos()
        .filter((l) => l.tipo === tipo && l.categoria !== AJUSTE_DE_SALDO)
        .reduce((s, l) => s + Math.round(l.valor * 100), 0) / 100;
    return { receitas: somar('receita'), despesas: somar('despesa') };
  });

  protected andar(passo: number): void {
    this.store.andar(passo);
  }

  protected irParaHoje(): void {
    this.mes.set(mesDe(this.hoje()));
  }

  protected prazo(p: Movimento): string {
    if (p.grupo === 'provisao') return 'Gasto anual';
    if (p.grupo === 'parcela') return 'Parcela';
    if (p.tipo === 'receita') return `Previsto para ${diaMes(p.data)}`;
    return `${p.data < this.hoje() ? 'Venceu' : 'Vence'} ${diaMes(p.data)}`;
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
}
