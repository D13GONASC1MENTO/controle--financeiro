import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { anoDe, hojeIso } from '../../compartilhado/formatacao/datas';
import { NOME_DA_ABA } from '../../compartilhado/formatacao/rotulos';
import { DadosStore } from '../../core/banco/dados-store';
import { Sessao } from '../../core/firebase/sessao';
import { ValoresConfiguracao } from '../../core/modelos/registros';
import { ServicoBackup } from './backup/servico-backup';
import { ConfiguracoesStore } from './configuracoes-store';
import { ImportarExtrato } from './importacao/importar';
import { BackupPainel } from './ui/backup-painel';
import { MetasForm } from './ui/metas-form';
import { OpcoesPlanilha, PlanilhaPainel } from './ui/planilha-painel';

@Component({
  selector: 'app-configuracoes-page',
  imports: [MatButtonModule, MetasForm, BackupPainel, PlanilhaPainel, ImportarExtrato],
  templateUrl: './configuracoes-page.html',
  styleUrl: './configuracoes-page.scss',
})
export class ConfiguracoesPage {
  protected readonly sessao = inject(Sessao);
  protected readonly dados = inject(DadosStore);
  protected readonly store = inject(ConfiguracoesStore);
  private readonly avisar = inject(MatSnackBar);
  private readonly backup = inject(ServicoBackup);
  protected readonly nomes = NOME_DA_ABA;
  protected readonly gerando = signal(false);

  protected readonly anoAtual = computed(() => anoDe(this.dados.hoje()));
  protected readonly anos = computed(() => {
    const { dataSaldoInicial, anoFinalProjecao } = this.dados.configuracao();
    const inicio = anoDe(dataSaldoInicial);
    return Array.from({ length: Math.max(0, anoFinalProjecao - inicio + 1) }, (_, i) => inicio + i);
  });

  /** Sair apaga a cópia do aparelho: o que ainda não foi enviado se perderia. */
  protected async sair(): Promise<void> {
    if (this.dados.pendentes()) {
      this.avisar.open('Há alterações não enviadas. Conecte-se à internet antes de sair.', 'Ok');
      return;
    }
    await this.sessao.sair();
  }

  protected async salvar(valores: ValoresConfiguracao): Promise<void> {
    await this.store.salvar(valores);
    this.avisar.open('Salvo.', undefined, { duration: 2500 });
  }

  protected async exportarPlanilha(opcoes: OpcoesPlanilha): Promise<void> {
    this.gerando.set(true);
    try {
      // Só carrega o gerador quando você pede.
      const { gerarPlanilha } = await import('./planilha/planilha');
      const bytes = gerarPlanilha((aba) => this.dados.todos(aba), {
        ...opcoes,
        configuracao: this.dados.configuracao(),
        hoje: this.dados.hoje(),
        agora: new Date(),
      });
      const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      baixar(new Blob([bytes], { type: tipo }), `financas-${hojeIso()}.xlsx`);
    } catch (e) {
      console.error(e);
      this.avisar.open('Não consegui gerar a planilha.', 'Ok');
    } finally {
      this.gerando.set(false);
    }
  }

  protected exportar(): void {
    const conteudo = JSON.stringify(this.backup.gerar(), null, 2);
    baixar(new Blob([conteudo], { type: 'application/json' }), `financas-backup-${hojeIso()}.json`);
  }

  protected async restaurar(arquivo: File): Promise<void> {
    try {
      const total = await this.backup.restaurar(await arquivo.text());
      this.avisar.open(`${total} registros restaurados.`, 'Ok', { duration: 5000 });
    } catch (e) {
      this.avisar.open(e instanceof Error ? e.message : 'Não consegui restaurar.', 'Ok');
    }
  }
}

function baixar(conteudo: Blob, nome: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(conteudo);
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
