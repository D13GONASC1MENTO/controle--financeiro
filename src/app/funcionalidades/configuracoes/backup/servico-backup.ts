import { Injectable, inject } from '@angular/core';
import { DadosStore } from '../../../core/banco/dados-store';
import { Repositorio } from '../../../core/banco/repositorio';
import { NOMES_ABAS } from '../../../core/modelos/registros';
import { Backup, lerBackup } from './backup';

@Injectable({ providedIn: 'root' })
export class ServicoBackup {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);

  gerar(): Backup {
    const dados = Object.fromEntries(
      NOMES_ABAS.map((aba) => [aba, this.dados.todos(aba)]),
    ) as unknown as Backup['dados'];
    return { app: 'controle-financeiro', versao: 1, exportadoEm: new Date().toISOString(), dados };
  }

  /** Devolve quantos registros mudaram. */
  restaurar(conteudo: string): Promise<number> {
    return this.repositorio.restaurar(lerBackup(conteudo).dados);
  }
}
