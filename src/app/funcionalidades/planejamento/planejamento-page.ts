import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Campo, CamposForm, ValoresCampos } from '../../compartilhado/formularios/campos-form';
import { Icone } from '../../compartilhado/icones/icone';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { AbaPlano, DEFINICOES, ItemPlano, paraItem } from './definicoes';

@Component({
  selector: 'app-planejamento-page',
  imports: [CamposForm, MatButtonModule, Icone],
  templateUrl: './planejamento-page.html',
})
export class PlanejamentoPage {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);
  private readonly avisar = inject(MatSnackBar);

  protected readonly abas = Object.keys(DEFINICOES) as AbaPlano[];
  /** Os campos do formulário; parcelas ganham a escolha do cartão. */
  protected readonly campos = computed<readonly Campo[]>(() => {
    const campos = DEFINICOES[this.aba()].campos;
    const cartoes = this.dados.cartoes();
    if (this.aba() !== 'Parcelamentos' || !cartoes.length) return campos;
    const opcoes = [
      { valor: '', rotulo: 'Nenhum' },
      ...cartoes.map((c) => ({ valor: c.id, rotulo: c.nome })),
    ];
    return [
      ...campos,
      { nome: 'cartaoId', rotulo: 'Cartão', tipo: 'opcao', opcional: true, opcoes },
    ];
  });
  protected readonly definicoes = DEFINICOES;
  protected readonly aba = signal<AbaPlano>('Recorrencias');
  /** Formulário aberto: id nulo significa item novo. */
  protected readonly edicao = signal<{ id?: string; valores: ValoresCampos } | null>(null);

  protected readonly itens = computed(() => {
    const aba = this.aba();
    const registros =
      aba === 'Recorrencias'
        ? this.dados.recorrencias()
        : aba === 'Parcelamentos'
          ? this.dados.parcelamentos()
          : this.dados.provisoes();
    return registros
      .map((r) => paraItem(aba, r))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  });

  protected trocar(aba: AbaPlano): void {
    this.aba.set(aba);
    this.edicao.set(null);
  }

  protected novo(): void {
    this.edicao.set({ valores: DEFINICOES[this.aba()].iniciais(this.dados.hoje()) });
  }

  protected editar(item: ItemPlano): void {
    this.edicao.set({ id: item.id, valores: { ...item.registro } as unknown as ValoresCampos });
    scrollTo({ top: 0 });
  }

  protected async salvar(valores: ValoresCampos): Promise<void> {
    const dados = { ...valores };
    if (this.aba() === 'Provisoes_Anuais') dados['mesPrevisto'] = Number(dados['mesPrevisto']);
    if (dados['dataFim'] && String(dados['dataFim']) < String(dados['dataInicio'])) {
      this.avisar.open('A data final é anterior ao início.', 'Ok');
      return;
    }
    const id = this.edicao()?.id;
    this.edicao.set(null);
    await this.repositorio.salvar(this.aba(), dados as never, id);
    this.avisar.open('Salvo.', undefined, { duration: 2000 });
  }

  protected async excluir(item: ItemPlano): Promise<void> {
    const aba = this.aba();
    await this.repositorio.excluir(aba, item.id);
    this.avisar
      .open(`${item.titulo} excluído`, 'Desfazer', { duration: 5000 })
      .onAction()
      .subscribe(() => {
        const { id, updatedAt, syncStatus, deleted, ...dados } = item.registro;
        void this.repositorio.salvar(aba, dados as never, id);
      });
  }
}
