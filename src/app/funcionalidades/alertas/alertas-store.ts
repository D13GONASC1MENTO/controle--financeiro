import { Injectable, computed, inject } from '@angular/core';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { chaveTexto } from '../../core/analise/classificar';
import { projetar } from '../../core/projecao/motor';

@Injectable({ providedIn: 'root' })
export class AlertasStore {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);

  readonly meses = computed(() => projetar(this.dados.dados(), true, this.dados.hoje()).meses);

  /** Guarda a sua marcação para este nome de gasto, agora e nos próximos meses. */
  async marcar(descricao: string, superfluo: boolean, reducaoPct: number): Promise<void> {
    const termo = chaveTexto(descricao);
    if (!termo) return;
    const atual = this.dados
      .regras()
      .find((r) => r.alvo === 'texto' && chaveTexto(r.termo) === termo);
    await this.repositorio.salvar(
      'Regras',
      {
        alvo: 'texto',
        termo,
        superfluo: superfluo ? 'sim' : 'nao',
        reducaoPct: superfluo ? reducaoPct : 0,
      },
      atual?.id,
    );
  }
}
