import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { diaMes } from '../../../compartilhado/formatacao/datas';
import { reais } from '../../../compartilhado/formatacao/numeros';
import { CATEGORIAS } from '../../../compartilhado/formatacao/rotulos';
import { classificar } from '../../../core/analise/classificar';
import { BancoLocal } from '../../../core/banco/banco-local';
import { DadosStore } from '../../../core/banco/dados-store';
import { Repositorio } from '../../../core/banco/repositorio';
import { previstosDoMes } from '../../../core/projecao/previstos';
import { AlertasStore } from '../../alertas/alertas-store';
import { Extrato, decodificar, lerExtrato } from './extrato';
import { Proposta, propor } from './sugestoes';

/** Escolhe o arquivo, mostra o que será lançado e grava o lote de uma vez. */
@Component({
  selector: 'app-importar-extrato',
  imports: [MatButtonModule],
  templateUrl: './importar.html',
  styleUrl: './importar.scss',
})
export class ImportarExtrato {
  private readonly banco = inject(BancoLocal);
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);
  private readonly alertas = inject(AlertasStore);
  private readonly avisar = inject(MatSnackBar);

  protected readonly reais = reais;
  protected readonly diaMes = diaMes;
  private readonly extrato = signal<Extrato | null>(null);
  protected readonly inverter = signal(false);
  protected readonly cartao = signal('');
  protected readonly cartoes = this.dados.cartoes;
  protected readonly propostas = signal<Proposta[]>([]);
  protected readonly erro = signal('');
  protected readonly gravando = signal(false);
  protected readonly marcadas = computed(() => this.propostas().filter((p) => p.marcada).length);

  protected async escolher(campo: HTMLInputElement): Promise<void> {
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    this.erro.set('');
    this.propostas.set([]);
    try {
      const extrato = lerExtrato(decodificar(await arquivo.arrayBuffer()));
      this.extrato.set(extrato);
      this.inverter.set(extrato.inverterSugerido);
      await this.montar();
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não consegui ler o arquivo.');
    }
  }

  protected async trocarSinal(inverter: boolean): Promise<void> {
    this.inverter.set(inverter);
    await this.montar();
  }

  private async montar(): Promise<void> {
    // Inclui os excluídos, para não trazer de volta o que você apagou.
    const existentes = await this.banco.Lancamentos.toArray();
    this.propostas.set(
      propor(
        this.extrato()!.linhas,
        this.inverter(),
        existentes,
        (mes) => previstosDoMes(this.dados.plano(), mes, true),
        this.cartoes().find((c) => c.id === this.cartao()),
      ),
    );
  }

  protected async trocarCartao(id: string): Promise<void> {
    this.cartao.set(id);
    await this.montar();
  }

  protected categorias(p: Proposta): string[] {
    return [...new Set([p.dados.categoria, ...CATEGORIAS[p.dados.tipo]])];
  }

  protected superfluo(p: Proposta): boolean {
    const { descricao, categoria } = p.dados;
    return classificar(descricao ?? categoria, categoria, this.dados.regras()).superfluo;
  }

  /** Vale para este nome de gasto em todos os meses, mesmo que você não importe a linha. */
  protected marcarSuperfluo(p: Proposta, superfluo: boolean): Promise<void> {
    return this.alertas.marcar(p.dados.descricao ?? p.dados.categoria, superfluo, 0);
  }

  protected alterar(indice: number, mudanca: { marcada?: boolean; categoria?: string }): void {
    this.propostas.update((lista) =>
      lista.map((p, i) =>
        i !== indice
          ? p
          : {
              ...p,
              marcada: mudanca.marcada ?? p.marcada,
              dados: { ...p.dados, categoria: mudanca.categoria ?? p.dados.categoria },
            },
      ),
    );
  }

  protected async importar(): Promise<void> {
    const lote = this.propostas()
      .filter((p) => p.marcada)
      .map((p) => ({ dados: p.dados }));
    this.gravando.set(true);
    try {
      await this.repositorio.salvarVarios('Lancamentos', lote);
      this.propostas.set([]);
      this.avisar.open(`${lote.length} lançamentos importados.`, undefined, { duration: 4000 });
    } finally {
      this.gravando.set(false);
    }
  }
}
