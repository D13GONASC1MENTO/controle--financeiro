import { Injectable, computed, inject } from '@angular/core';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { NOMES_ABAS, ValoresConfiguracao } from '../../core/modelos/registros';

@Injectable({ providedIn: 'root' })
export class ConfiguracoesStore {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);

  readonly valores = this.dados.configuracao;

  /** Quantos registros ativos existem, por aba. */
  readonly contagens = computed(() =>
    NOMES_ABAS.filter((aba) => aba !== 'Configuracoes').map((aba) => ({
      aba,
      total: this.dados.todos(aba).filter((r) => !r.deleted).length,
    })),
  );

  salvar(valores: ValoresConfiguracao): Promise<void> {
    return this.repositorio.salvarConfiguracoes(valores);
  }
}
