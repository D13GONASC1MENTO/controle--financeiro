import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { mesDe, somarDias } from '../../../compartilhado/formatacao/datas';
import { formatarValor, reais } from '../../../compartilhado/formatacao/numeros';
import { FORMAS_PAGAMENTO } from '../../../compartilhado/formatacao/rotulos';
import {
  Dados,
  Lancamento,
  StatusLancamento,
  TipoMovimento,
} from '../../../core/modelos/registros';
import { Movimento } from '../../../core/projecao/previstos';
import { TecladoValor } from './teclado-valor';

@Component({
  selector: 'app-lancamento-form',
  imports: [MatButtonModule, TecladoValor],
  templateUrl: './lancamento-form.html',
  styleUrl: './lancamento-form.scss',
})
export class LancamentoForm {
  readonly hoje = input.required<string>();
  readonly categorias = input.required<Record<TipoMovimento, string[]>>();
  /** Itens previstos sem pagamento, do mês da data escolhida. */
  readonly previstos = input.required<Movimento[]>();
  readonly inicial = input<Lancamento | null>(null);
  readonly salvar = output<Dados<Lancamento>>();
  readonly mesEscolhido = output<string>();

  readonly cartoes = input<string[]>([]);
  protected readonly formas = computed(() => [...FORMAS_PAGAMENTO, ...this.cartoes()]);
  protected readonly centavos = signal(0);
  protected readonly tipo = signal<TipoMovimento>('despesa');
  protected readonly categoria = signal('');
  protected readonly forma = signal<string>('Pix');
  protected readonly data = signal('');
  protected readonly descricao = signal('');
  protected readonly status = signal<StatusLancamento>('pago');
  protected readonly origemId = signal<string | null>(null);
  protected readonly novaCategoria = signal(false);

  /** As mais usadas primeiro; o resto só quando você pede. */
  protected readonly todasCategorias = signal(false);
  protected readonly categoriasVisiveis = computed(() => {
    const todas = this.categorias()[this.tipo()];
    if (this.todasCategorias()) return todas;
    const primeiras = todas.slice(0, 6);
    const atual = this.categoria();
    return !atual || primeiras.includes(atual) ? primeiras : [...primeiras, atual];
  });
  /** O botão diz o que falta, em vez de só ficar apagado. */
  protected readonly falta = computed(() =>
    !this.centavos()
      ? 'Digite o valor'
      : !this.categoria().trim()
        ? 'Escolha a categoria'
        : !this.data()
          ? 'Escolha a data'
          : '',
  );

  protected readonly valor = computed(() => formatarValor(this.centavos() / 100));
  protected readonly ontem = computed(() => somarDias(this.hoje(), -1));
  protected readonly opcoesPrevistas = computed(() =>
    this.previstos().filter((p) => p.tipo === this.tipo()),
  );
  protected readonly valido = computed(() => !this.falta());
  protected readonly reais = reais;

  private preenchido = '';
  private hojeAnterior = '';

  constructor() {
    effect(() => {
      const l = this.inicial();
      const hoje = this.hoje();
      untracked(() => {
        if (l) {
          // Preenche uma vez só: uma sincronização não pode atropelar a sua edição.
          if (l.id !== this.preenchido) this.preencher(l);
          this.preenchido = l.id;
        } else if (!this.data() || this.data() === this.hojeAnterior) {
          this.data.set(hoje); // vira o dia junto com o app
        }
        this.hojeAnterior = hoje;
      });
    });
    effect(() => {
      if (this.data()) this.mesEscolhido.emit(mesDe(this.data()));
    });
  }

  private preencher(l: Lancamento): void {
    this.centavos.set(Math.round(l.valor * 100));
    this.tipo.set(l.tipo);
    this.categoria.set(l.categoria);
    this.forma.set(l.formaPagamento ?? '');
    this.data.set(l.data);
    this.descricao.set(l.descricao ?? '');
    this.status.set(l.status);
    this.origemId.set(l.origemId);
  }

  protected mudarTipo(tipo: TipoMovimento): void {
    if (tipo === this.tipo()) return;
    this.tipo.set(tipo);
    this.categoria.set('');
    this.origemId.set(null);
  }

  /** Escolher um item previsto já preenche valor, categoria e descrição. */
  protected escolherPrevisto(id: string): void {
    this.origemId.set(id || null);
    const p = this.previstos().find((x) => x.origemId === id);
    if (!p) return;
    if (!this.centavos()) this.centavos.set(p.centavos);
    this.categoria.set(p.categoria);
    this.descricao.set(p.descricao);
  }

  protected enviar(): void {
    if (!this.valido()) return;
    const anterior = this.inicial();
    const origemId = this.origemId();
    this.salvar.emit({
      data: this.data(),
      tipo: this.tipo(),
      categoria: this.categoria().trim(),
      descricao: this.descricao().trim() || null,
      valor: this.centavos() / 100,
      formaPagamento: this.forma() || null,
      status: this.status(),
      origemId,
      competencia: origemId ? mesDe(this.data()) : null,
      idExterno: anterior?.idExterno ?? null,
    });
  }

  /** Volta ao estado vazio, mantendo tipo, forma de pagamento e data. */
  limpar(): void {
    this.centavos.set(0);
    this.categoria.set('');
    this.descricao.set('');
    this.origemId.set(null);
    this.status.set('pago');
    this.novaCategoria.set(false);
    this.todasCategorias.set(false);
  }
}
