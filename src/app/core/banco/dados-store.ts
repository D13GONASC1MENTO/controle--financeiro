import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { hojeIso } from '../../compartilhado/formatacao/datas';
import { Sessao } from '../firebase/sessao';
import { VALORES_INICIAIS } from '../modelos/configuracoes-iniciais';
import { NOMES_ABAS, NomeAba, RegistrosPorAba, ValoresConfiguracao } from '../modelos/registros';
import { DadosProjecao } from '../projecao/motor';
import { BancoNuvem, Leitura } from './banco-nuvem';

type Leituras = Partial<Record<NomeAba, Leitura>>;

/** Os registros da conta em Signals, para todas as telas. */
@Injectable({ providedIn: 'root' })
export class DadosStore {
  private readonly banco = inject(BancoNuvem);
  private readonly sessao = inject(Sessao);
  private readonly leituras = signal<Leituras>({});
  private readonly _falha = signal('');
  private readonly _online = signal(navigator.onLine);

  readonly falha = this._falha.asReadonly();
  readonly online = this._online.asReadonly();
  /** Já há o que mostrar, nem que seja a cópia do aparelho. */
  readonly carregado = computed(() => NOMES_ABAS.every((aba) => this.leituras()[aba]));
  /** O que está na tela foi conferido com o servidor. */
  readonly conferido = computed(() => NOMES_ABAS.every((aba) => this.leituras()[aba]?.doServidor));
  readonly pendentes = computed(() =>
    NOMES_ABAS.reduce((s, aba) => s + (this.leituras()[aba]?.pendentes ?? 0), 0),
  );

  /** Um sinal por aba: mexer em Metas não recalcula o que só usa Lancamentos. */
  private readonly porAba = Object.fromEntries(
    NOMES_ABAS.map((aba) => [
      aba,
      computed(() => this.leituras()[aba]?.registros ?? [], { equal: mesmosRegistros }),
    ]),
  ) as unknown as { [A in NomeAba]: () => RegistrosPorAba[A][] };

  /** Todos os registros de uma aba, inclusive os excluídos. */
  todos<A extends NomeAba>(aba: A): RegistrosPorAba[A][] {
    return this.porAba[aba]();
  }

  private ativos<A extends NomeAba>(aba: A) {
    return computed(() => this.todos(aba).filter((r) => !r.deleted));
  }

  readonly lancamentos = this.ativos('Lancamentos');
  readonly recorrencias = this.ativos('Recorrencias');
  readonly parcelamentos = this.ativos('Parcelamentos');
  readonly provisoes = this.ativos('Provisoes_Anuais');
  readonly cartoes = this.ativos('Cartoes');
  readonly metas = this.ativos('Metas');
  readonly regras = this.ativos('Regras');
  private readonly registrosConfig = this.ativos('Configuracoes');

  readonly configuracao = computed<ValoresConfiguracao>(() => ({
    ...VALORES_INICIAIS,
    ...Object.fromEntries(this.registrosConfig().map((r) => [r.chave, r.valor])),
  }));

  readonly plano = computed(() => ({
    recorrencias: this.recorrencias(),
    parcelamentos: this.parcelamentos(),
    provisoes: this.provisoes(),
    cartoes: this.cartoes(),
  }));

  readonly dados = computed<DadosProjecao>(() => ({
    ...this.plano(),
    lancamentos: this.lancamentos(),
    configuracao: this.configuracao(),
  }));

  /** Atualizado quando o app volta à tela, para virar o dia sem recarregar. */
  private readonly _hoje = signal(hojeIso());
  readonly hoje = this._hoje.asReadonly();

  constructor() {
    document.addEventListener('visibilitychange', () => this._hoje.set(hojeIso()));
    addEventListener('online', () => this._online.set(true));
    addEventListener('offline', () => this._online.set(false));

    const uid = computed(() => this.sessao.usuario()?.uid);
    effect((aoTrocar) => {
      const atual = uid();
      untracked(() => {
        this.leituras.set({});
        this._falha.set('');
      });
      if (!atual) return;
      const cancelar = NOMES_ABAS.map((aba) =>
        this.banco.observar(
          atual,
          aba,
          (leitura) => this.leituras.update((l) => ({ ...l, [aba]: leitura })),
          (erro) => this.informarFalha(erro),
        ),
      );
      aoTrocar(() => cancelar.forEach((c) => c()));
    });
  }

  informarFalha(erro: unknown): void {
    console.error(erro);
    const codigo = (erro as { code?: string }).code;
    this._falha.set(
      codigo === 'permission-denied'
        ? 'O servidor recusou o acesso. A última alteração pode não ter sido salva. Confira se as regras do Firestore foram publicadas.'
        : 'Falha ao falar com o servidor. A última alteração pode não ter sido salva.',
    );
  }
}

/** Avisos só de sincronização chegam com o mesmo conteúdo e não devem refazer as contas. */
function mesmosRegistros(a: { id: string }[], b: { id: string }[]): boolean {
  return (
    a.length === b.length &&
    a.every((r, i) => r.id === b[i].id && JSON.stringify(r) === JSON.stringify(b[i]))
  );
}
