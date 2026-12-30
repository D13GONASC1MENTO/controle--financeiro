import { DatePipe } from '@angular/common';
import { hojeIso } from '../../compartilhado/formatacao/datas';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sincronizacao } from '../../core/sincronizacao/sincronizacao';
import { NOME_DA_ABA } from '../../compartilhado/formatacao/rotulos';
import { ValoresConfiguracao } from '../../core/modelos/registros';
import { ConfiguracoesStore } from './configuracoes-store';
import { ServicoBackup } from './backup/servico-backup';
import { ImportarExtrato } from './importacao/importar';
import { BackupPainel } from './ui/backup-painel';
import { ConexaoForm } from './ui/conexao-form';
import { MetasForm } from './ui/metas-form';

@Component({
  selector: 'app-configuracoes-page',
  imports: [
    DatePipe,
    MatButtonModule,
    MatCardModule,
    ConexaoForm,
    MetasForm,
    BackupPainel,
    ImportarExtrato,
  ],
  templateUrl: './configuracoes-page.html',
  styleUrl: './configuracoes-page.scss',
})
export class ConfiguracoesPage {
  protected readonly sync = inject(Sincronizacao);
  protected readonly store = inject(ConfiguracoesStore);
  private readonly avisar = inject(MatSnackBar);
  private readonly backup = inject(ServicoBackup);
  protected readonly nomes = NOME_DA_ABA;

  protected async conectar(acesso: { url: string; token: string }): Promise<void> {
    this.informar(await this.sync.conectar(acesso.url, acesso.token), 'Conectado à planilha.');
  }

  protected async sincronizar(): Promise<void> {
    this.informar(await this.sync.sincronizar({ manual: true }), 'Tudo sincronizado.');
  }

  protected async adotarPlanilha(): Promise<void> {
    this.informar(await this.sync.adotarPlanilhaAtual(), 'Dados enviados à nova planilha.');
  }

  protected async salvar(valores: ValoresConfiguracao): Promise<void> {
    await this.store.salvar(valores);
    this.avisar.open('Salvo no celular.', undefined, { duration: 2500 });
  }

  protected async exportar(): Promise<void> {
    const conteudo = JSON.stringify(await this.backup.gerar(), null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
    link.download = `financas-backup-${hojeIso()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  protected async restaurar(arquivo: File): Promise<void> {
    try {
      const total = await this.backup.restaurar(await arquivo.text());
      this.avisar.open(`${total} registros restaurados.`, 'Ok', { duration: 5000 });
    } catch (e) {
      this.avisar.open(e instanceof Error ? e.message : 'Não consegui restaurar.', 'Ok');
    }
  }

  /** Em caso de falha, a mensagem já aparece no cartão da planilha. */
  private informar(deuCerto: boolean, mensagem: string): void {
    if (deuCerto) this.avisar.open(mensagem, undefined, { duration: 2500 });
  }
}
