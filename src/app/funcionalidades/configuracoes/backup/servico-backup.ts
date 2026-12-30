import { Injectable, inject } from '@angular/core';
import { BancoLocal } from '../../../core/banco/banco-local';
import { Repositorio } from '../../../core/banco/repositorio';
import { NOMES_ABAS } from '../../../core/modelos/registros';
import { Backup, lerBackup } from './backup';

@Injectable({ providedIn: 'root' })
export class ServicoBackup {
  private readonly banco = inject(BancoLocal);
  private readonly repositorio = inject(Repositorio);

  /** Só os dados financeiros: endereço e chave secreta ficam de fora. */
  async gerar(): Promise<Backup> {
    const dados = {} as Backup['dados'];
    for (const aba of NOMES_ABAS) {
      const registros = await this.banco.tabela(aba).toArray();
      dados[aba] = registros.map(({ syncStatus, ...r }) => r);
    }
    return { app: 'controle-financeiro', versao: 1, exportadoEm: new Date().toISOString(), dados };
  }

  /** Devolve quantos registros mudaram. */
  restaurar(conteudo: string): Promise<number> {
    return this.repositorio.restaurar(lerBackup(conteudo).dados);
  }
}
