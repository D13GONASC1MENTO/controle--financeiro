import { Injectable, inject } from '@angular/core';
import { IDS_CONFIGURACAO } from '../modelos/configuracoes-iniciais';
import {
  ChaveConfiguracao,
  Dados,
  NOMES_ABAS,
  NomeAba,
  RegistrosPorAba,
  ValoresConfiguracao,
} from '../modelos/registros';
import { BancoLocal } from './banco-local';

/**
 * Único caminho para as telas gravarem dados. Cada gravação e o respectivo item
 * da fila entram na mesma transação: ou os dois ficam salvos, ou nenhum.
 */
@Injectable({ providedIn: 'root' })
export class Repositorio {
  private readonly banco = inject(BancoLocal);

  /** Cria (sem id) ou atualiza (com id) e devolve o id. */
  async salvar<A extends NomeAba>(
    aba: A,
    dados: Dados<RegistrosPorAba[A]>,
    id?: string,
  ): Promise<string> {
    const [salvo] = await this.salvarVarios(aba, [{ id, dados }]);
    return salvo;
  }

  /** Grava um lote inteiro ou nada. */
  async salvarVarios<A extends NomeAba>(
    aba: A,
    itens: { id?: string; dados: Dados<RegistrosPorAba[A]> }[],
  ): Promise<string[]> {
    const tabela = this.banco.tabela(aba);
    return this.banco.transaction('rw', tabela, this.banco.syncQueue, async () => {
      const ids: string[] = [];
      for (const item of itens) {
        const id = item.id ?? crypto.randomUUID();
        const anterior = item.id ? await tabela.get(item.id) : undefined;
        await this.gravar(aba, {
          ...item.dados,
          id,
          updatedAt: proximoInstante(anterior?.updatedAt),
          syncStatus: 'pending',
          deleted: false,
        } as RegistrosPorAba[A]);
        ids.push(id);
      }
      return ids;
    });
  }

  /** Exclusão lógica: o registro some das telas e a exclusão segue para a planilha. */
  async excluir(aba: Exclude<NomeAba, 'Configuracoes'>, id: string): Promise<void> {
    const tabela = this.banco.tabela(aba);
    await this.banco.transaction('rw', tabela, this.banco.syncQueue, async () => {
      const atual = await tabela.get(id);
      if (!atual || atual.deleted) return;
      await this.gravar(aba, {
        ...atual,
        deleted: true,
        syncStatus: 'pending',
        updatedAt: proximoInstante(atual.updatedAt),
      });
    });
  }

  /** Grava só as configurações cujo valor mudou. */
  async salvarConfiguracoes(valores: Partial<ValoresConfiguracao>): Promise<void> {
    const tabela = this.banco.Configuracoes;
    await this.banco.transaction('rw', tabela, this.banco.syncQueue, async () => {
      for (const chave of Object.keys(valores) as ChaveConfiguracao[]) {
        const valor = valores[chave];
        const id = IDS_CONFIGURACAO[chave];
        const atual = await tabela.get(id);
        if (valor === undefined || atual?.valor === valor) continue;
        await this.gravar('Configuracoes', {
          id,
          chave,
          valor,
          descricao: atual?.descricao ?? null,
          updatedAt: proximoInstante(atual?.updatedAt),
          syncStatus: 'pending',
          deleted: false,
        });
      }
    });
  }

  /**
   * Volta os registros ao conteúdo do backup, sem apagar o que foi criado depois.
   * Cada registro restaurado ganha um instante novo, para vencer também na planilha.
   * Uma exclusão do backup só vale se for mais recente que o registro atual.
   */
  async restaurar(dados: Partial<Record<NomeAba, object[]>>): Promise<number> {
    const tabelas = NOMES_ABAS.map((aba) => this.banco.table(aba));
    return this.banco.transaction('rw', [...tabelas, this.banco.syncQueue], async () => {
      let mudaram = 0;
      for (const aba of NOMES_ABAS) {
        for (const item of (dados[aba] ?? []) as RegistrosPorAba[NomeAba][]) {
          const atual = await this.banco.tabela(aba).get(item.id);
          if (atual && mesmoConteudo(atual, item)) continue;
          if (atual && item.deleted && item.updatedAt <= atual.updatedAt) continue;
          // Configuração com data de fábrica nunca foi definida por você.
          if (aba === 'Configuracoes' && item.updatedAt.startsWith('1970')) continue;
          await this.gravar(aba, {
            ...item,
            syncStatus: 'pending',
            updatedAt: proximoInstante(atual?.updatedAt),
          });
          mudaram++;
        }
      }
      return mudaram;
    });
  }

  /** Põe tudo na fila outra vez, por exemplo ao ligar o app a uma planilha nova. */
  async enfileirarTudo(): Promise<void> {
    const tabelas = NOMES_ABAS.map((aba) => this.banco.table(aba));
    await this.banco.transaction('rw', [...tabelas, this.banco.syncQueue], async () => {
      for (const aba of NOMES_ABAS) {
        const tabela = this.banco.tabela(aba);
        await tabela.toCollection().modify({ syncStatus: 'pending' });
        const ids = await tabela.toCollection().primaryKeys();
        await this.banco.syncQueue.bulkPut(
          ids.map((id) => ({
            id,
            aba,
            situacao: 'pending',
            criadoEm: Date.now(),
            mensagemErro: null,
          })),
        );
      }
    });
  }

  private async gravar<A extends NomeAba>(aba: A, registro: RegistrosPorAba[A]): Promise<void> {
    await this.banco.tabela(aba).put(registro);
    await this.banco.syncQueue.put({
      id: registro.id,
      aba,
      situacao: 'pending',
      criadoEm: Date.now(),
      mensagemErro: null,
    });
  }
}

/**
 * Agora, ou 1 ms depois da versão anterior. Assim a sua edição mais nova sempre
 * vence a que ela substitui, mesmo com o relógio do celular atrasado.
 */
export function proximoInstante(anterior?: string): string {
  const minimo = anterior ? Date.parse(anterior) + 1 : 0;
  return new Date(Math.max(Date.now(), minimo)).toISOString();
}

function mesmoConteudo(a: object, b: object): boolean {
  const limpo = (r: object) => {
    const { syncStatus, updatedAt, ...resto } = r as Record<string, unknown>;
    return JSON.stringify(
      Object.entries(resto)
        .filter(([, v]) => v !== null)
        .sort(([x], [y]) => x.localeCompare(y)),
    );
  };
  return limpo(a) === limpo(b);
}
