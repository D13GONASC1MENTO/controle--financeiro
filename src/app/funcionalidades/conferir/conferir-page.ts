import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { reais } from '../../compartilhado/formatacao/numeros';
import { AJUSTE_DE_SALDO } from '../../compartilhado/formatacao/rotulos';
import { Campo, CamposForm, ValoresCampos } from '../../compartilhado/formularios/campos-form';
import { saldoEm } from '../../core/analise/analise';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { projetar } from '../../core/projecao/motor';

const CAMPOS: Campo[] = [
  { nome: 'banco', rotulo: 'Quanto o banco mostra agora (R$)', tipo: 'valor', min: -1e12 },
];

/** Compara o saldo do app com o do banco e cria um ajuste com a diferença. */
@Component({
  selector: 'app-conferir-page',
  imports: [CamposForm, MatButtonModule],
  template: `
    <h1>Conferir saldo</h1>
    @if (comecou()) {
      <p>Pelo app, você tem {{ reais(saldo() / 100) }} hoje.</p>
      <p>Antes de conferir, marque as contas que já pagou.</p>
    } @else {
      <p>Informe o saldo de hoje para o app começar a contar a partir dele.</p>
    }
    @if (diferenca(); as d) {
      <section class="cartao" aria-live="polite">
        <p>
          O banco tem {{ reais(abs(d) / 100) }} a {{ d > 0 ? 'mais' : 'menos' }} que o app. O ajuste
          não conta como receita nem despesa.
        </p>
        <button matButton="filled" (click)="ajustar(d)">Criar ajuste</button>
        <button matButton (click)="diferenca.set(0)">Cancelar</button>
      </section>
    } @else {
      <app-campos-form
        [campos]="campos"
        [valores]="vazio"
        rotuloSalvar="Conferir"
        [podeCancelar]="false"
        (salvar)="conferir($event)"
      />
    }
  `,
})
export class ConferirPage {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);
  private readonly avisar = inject(MatSnackBar);

  protected readonly campos = CAMPOS;
  protected readonly vazio: ValoresCampos = {};
  protected readonly reais = reais;
  protected readonly abs = Math.abs;
  protected readonly diferenca = signal(0);

  protected readonly comecou = computed(
    () => this.dados.configuracao().dataSaldoInicial <= this.dados.hoje(),
  );
  private readonly meses = computed(
    () => projetar(this.dados.dados(), true, this.dados.hoje()).meses,
  );
  protected readonly saldo = computed(() => {
    const c = this.dados.configuracao();
    return saldoEm(this.meses(), c.saldoInicial, c.dataSaldoInicial, this.dados.hoje());
  });

  protected async conferir(valores: ValoresCampos): Promise<void> {
    const banco = Math.round(Number(valores['banco']) * 100);
    const hoje = this.dados.hoje();
    if (!this.comecou()) {
      // O que já está lançado hoje faz parte do saldo do banco: não conta duas vezes.
      const dados = this.dados.dados();
      const meses = projetar(
        {
          ...dados,
          configuracao: { ...dados.configuracao, saldoInicial: 0, dataSaldoInicial: hoje },
        },
        true,
        hoje,
      ).meses;
      await this.repositorio.salvarConfiguracoes({
        saldoInicial: (banco - saldoEm(meses, 0, hoje, hoje)) / 100,
        dataSaldoInicial: hoje,
      });
      this.avisar.open('Saldo registrado.', undefined, { duration: 3000 });
    } else if (banco === this.saldo()) {
      this.avisar.open('Está tudo batendo.', undefined, { duration: 3000 });
    } else {
      this.diferenca.set(banco - this.saldo());
    }
  }

  protected async ajustar(centavos: number): Promise<void> {
    this.diferenca.set(0);
    await this.repositorio.salvar('Lancamentos', {
      data: this.dados.hoje(),
      tipo: centavos > 0 ? 'receita' : 'despesa',
      categoria: AJUSTE_DE_SALDO,
      descricao: AJUSTE_DE_SALDO,
      valor: Math.abs(centavos) / 100,
      formaPagamento: null,
      status: 'pago',
      origemId: null,
      competencia: null,
      idExterno: null,
    });
    this.avisar.open('Saldo ajustado.', undefined, { duration: 3000 });
  }
}
