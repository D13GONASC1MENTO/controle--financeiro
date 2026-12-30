import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { diaMes } from '../../compartilhado/formatacao/datas';
import { reais } from '../../compartilhado/formatacao/numeros';
import { Campo, CamposForm, ValoresCampos } from '../../compartilhado/formularios/campos-form';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { Cartao } from '../../core/modelos/registros';
import { projetar } from '../../core/projecao/motor';
import { Movimento } from '../../core/projecao/previstos';

const CAMPOS: Campo[] = [
  { nome: 'nome', rotulo: 'Nome do cartão', tipo: 'texto' },
  { nome: 'diaFechamento', rotulo: 'Dia do fechamento', tipo: 'inteiro', min: 1, max: 31 },
  { nome: 'diaVencimento', rotulo: 'Dia do vencimento', tipo: 'inteiro', min: 1, max: 31 },
  { nome: 'limite', rotulo: 'Limite (opcional)', tipo: 'valor', opcional: true },
];

@Component({
  selector: 'app-cartoes-page',
  imports: [CamposForm, MatButtonModule],
  templateUrl: './cartoes-page.html',
  styles: `
    .trilho {
      margin: 12px 0 6px;
    }
    details {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    p + details {
      margin-top: 12px;
    }
    summary b {
      margin-left: auto;
      font-weight: 600;
    }
    summary::after {
      margin-left: 4px;
    }
  `,
})
export class CartoesPage {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);
  private readonly avisar = inject(MatSnackBar);

  protected readonly campos = CAMPOS;
  protected readonly reais = reais;
  protected readonly diaMes = diaMes;
  protected readonly min = Math.min;
  protected readonly edicao = signal<{ id?: string; valores: ValoresCampos } | null>(null);

  protected readonly cartoes = computed(() => {
    const hoje = this.dados.hoje();
    const itens = projetar(this.dados.dados(), true, hoje).meses.flatMap((m) => m.itens);
    return this.dados.cartoes().map((cartao) => {
      const faturas = new Map<string, Movimento[]>();
      // Faturas que ainda vão vencer.
      for (const i of itens.filter((x) => x.cartaoId === cartao.id && x.data >= hoje)) {
        faturas.set(i.data, [...(faturas.get(i.data) ?? []), i]);
      }
      const lista = [...faturas]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([vencimento, compras]) => ({
          vencimento,
          compras,
          total: compras.reduce((s, c) => s + c.centavos, 0),
        }));
      const usado = lista.reduce((s, f) => s + f.total, 0);
      return { cartao, faturas: lista, usado };
    });
  });

  protected novo(): void {
    this.edicao.set({ valores: {} });
  }

  protected editar(c: Cartao): void {
    this.edicao.set({ id: c.id, valores: { ...c } as unknown as ValoresCampos });
    scrollTo({ top: 0 });
  }

  protected async salvar(valores: ValoresCampos): Promise<void> {
    const id = this.edicao()?.id;
    const nome = String(valores['nome']);
    if (this.dados.cartoes().some((c) => c.id !== id && c.nome === nome)) {
      this.avisar.open('Já existe um cartão com esse nome.', 'Ok');
      return;
    }
    const anterior = this.dados.cartoes().find((c) => c.id === id)?.nome;
    this.edicao.set(null);
    await this.repositorio.salvar('Cartoes', valores as never, id);
    // As compras são ligadas pelo nome: acompanham a troca.
    if (anterior && anterior !== nome) {
      const compras = this.dados.lancamentos().filter((l) => l.formaPagamento === anterior);
      await this.repositorio.salvarVarios(
        'Lancamentos',
        compras.map(({ id, updatedAt, deleted, ...dados }) => ({
          id,
          dados: { ...dados, formaPagamento: nome },
        })),
      );
    }
  }

  protected async excluir(c: Cartao): Promise<void> {
    await this.repositorio.excluir('Cartoes', c.id);
    this.avisar.open(`${c.nome} foi para a lixeira.`, undefined, { duration: 4000 });
  }
}
