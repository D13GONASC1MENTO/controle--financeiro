import { Injectable, computed, inject, signal } from '@angular/core';
import { hojeIso } from '../../compartilhado/formatacao/datas';
import { VALORES_INICIAIS } from '../modelos/configuracoes-iniciais';
import {
  Cartao,
  Configuracao,
  Meta,
  Lancamento,
  Parcelamento,
  ProvisaoAnual,
  Recorrencia,
  Regra,
  ValoresConfiguracao,
} from '../modelos/registros';
import { DadosProjecao } from '../projecao/motor';
import { BancoLocal } from './banco-local';
import { consultaAoVivo } from './consulta-ao-vivo';

/** Registros ativos do celular em Signals, para todas as telas. */
@Injectable({ providedIn: 'root' })
export class DadosStore {
  private readonly banco = inject(BancoLocal);

  private ativos<T extends { deleted: boolean }>(consulta: () => Promise<T[]>) {
    return consultaAoVivo(async () => (await consulta()).filter((r) => !r.deleted), [] as T[]);
  }

  readonly lancamentos = this.ativos<Lancamento>(() => this.banco.Lancamentos.toArray());
  readonly recorrencias = this.ativos<Recorrencia>(() => this.banco.Recorrencias.toArray());
  readonly parcelamentos = this.ativos<Parcelamento>(() => this.banco.Parcelamentos.toArray());
  readonly provisoes = this.ativos<ProvisaoAnual>(() => this.banco.Provisoes_Anuais.toArray());
  readonly cartoes = this.ativos<Cartao>(() => this.banco.Cartoes.toArray());
  readonly metas = this.ativos<Meta>(() => this.banco.Metas.toArray());
  readonly regras = this.ativos<Regra>(() => this.banco.Regras.toArray());
  private readonly registrosConfig = this.ativos<Configuracao>(() =>
    this.banco.Configuracoes.toArray(),
  );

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
  }
}
