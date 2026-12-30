import { Injectable, computed, inject } from '@angular/core';
import { BancoLocal } from '../../core/banco/banco-local';
import { consultaAoVivo } from '../../core/banco/consulta-ao-vivo';
import { Repositorio } from '../../core/banco/repositorio';
import { VALORES_INICIAIS } from '../../core/modelos/configuracoes-iniciais';
import { Configuracao, NOMES_ABAS, ValoresConfiguracao } from '../../core/modelos/registros';

@Injectable({ providedIn: 'root' })
export class ConfiguracoesStore {
  private readonly banco = inject(BancoLocal);
  private readonly repositorio = inject(Repositorio);

  private readonly registros = consultaAoVivo(
    () => this.banco.Configuracoes.toArray(),
    [] as Configuracao[],
  );

  readonly valores = computed<ValoresConfiguracao>(() => ({
    ...VALORES_INICIAIS,
    ...Object.fromEntries(this.registros().map((r) => [r.chave, r.valor])),
  }));

  /** Quantos registros ativos existem no celular, por aba. */
  readonly contagens = consultaAoVivo(
    () =>
      Promise.all(
        NOMES_ABAS.filter((aba) => aba !== 'Configuracoes').map(async (aba) => ({
          aba,
          total: await this.banco
            .tabela(aba)
            .filter((r) => !r.deleted)
            .count(),
        })),
      ),
    [],
  );

  salvar(valores: ValoresConfiguracao): Promise<void> {
    return this.repositorio.salvarConfiguracoes(valores);
  }
}
