import { Injectable, inject, signal } from '@angular/core';
import { Repositorio } from '../banco/repositorio';
import { NOMES_ABAS, NomeAba, Registro } from '../modelos/registros';

const BANCO = 'controle-financeiro';
const MARCA = 'dados-antigos-enviados';

/** Lê o banco que as versões com planilha guardavam no aparelho. Nunca o altera. */
export async function lerBancoAntigo(): Promise<Partial<Record<NomeAba, Registro[]>>> {
  const banco = await new Promise<IDBDatabase | null>((resolver) => {
    const pedido = indexedDB.open(BANCO);
    // Não existia: cancela, para não deixar um banco vazio no lugar.
    pedido.onupgradeneeded = () => pedido.transaction?.abort();
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => resolver(null);
  });
  if (!banco) return {};
  try {
    const dados: Partial<Record<NomeAba, Registro[]>> = {};
    for (const aba of NOMES_ABAS) {
      if (!banco.objectStoreNames.contains(aba)) continue; // versões mais velhas
      const linhas = await new Promise<Record<string, unknown>[]>((resolver, falhar) => {
        const pedido = banco.transaction(aba).objectStore(aba).getAll();
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => falhar(pedido.error);
      });
      dados[aba] = linhas.map(({ syncStatus, ...r }) => r as unknown as Registro);
    }
    return dados;
  } finally {
    banco.close();
  }
}

/** Oferece, uma vez, levar para a conta o que já estava neste aparelho. */
@Injectable({ providedIn: 'root' })
export class DadosAntigos {
  private readonly repositorio = inject(Repositorio);
  readonly quantos = signal(0);
  readonly enviando = signal(false);
  readonly erro = signal('');

  async procurar(): Promise<void> {
    if (localStorage.getItem(MARCA)) return;
    const dados = await lerBancoAntigo();
    this.quantos.set(
      Object.values(dados)
        .flat()
        .filter((r) => !r.deleted && !r.updatedAt.startsWith('1970')).length,
    );
  }

  async enviar(): Promise<void> {
    this.enviando.set(true);
    this.erro.set('');
    try {
      await this.repositorio.juntar(await lerBancoAntigo());
      this.dispensar();
    } catch (e) {
      console.error(e);
      this.erro.set('Não consegui enviar. Nada foi apagado deste aparelho; tente de novo.');
    } finally {
      this.enviando.set(false);
    }
  }

  dispensar(): void {
    localStorage.setItem(MARCA, new Date().toISOString());
    this.quantos.set(0);
  }
}
