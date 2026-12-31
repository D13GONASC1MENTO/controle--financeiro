import { Injectable, inject } from '@angular/core';
import { collection, doc, onSnapshot, writeBatch } from 'firebase/firestore';
import { Firebase } from '../firebase/firebase';
import { NomeAba, Registro } from '../modelos/registros';

export interface ItemGravacao {
  aba: NomeAba;
  registro: Registro;
}

export interface Leitura {
  registros: Registro[];
  /** Quantos ainda não chegaram ao servidor. */
  pendentes: number;
  /** false quando veio só da cópia deste aparelho. */
  doServidor: boolean;
}

const MAX_POR_LOTE = 400;

/** Fala com o Firestore: usuarios/{uid}/{aba}/{id}. Não conhece as telas. */
@Injectable({ providedIn: 'root' })
export class BancoNuvem {
  private readonly firebase = inject(Firebase);

  observar(
    uid: string,
    aba: NomeAba,
    receber: (leitura: Leitura) => void,
    falhar: (erro: unknown) => void,
  ): () => void {
    return onSnapshot(
      collection(this.firebase.banco, 'usuarios', uid, aba),
      { includeMetadataChanges: true },
      (s) =>
        receber({
          registros: s.docs.map((d) => d.data() as Registro),
          pendentes: s.docs.filter((d) => d.metadata.hasPendingWrites).length,
          doServidor: !s.metadata.fromCache,
        }),
      falhar,
    );
  }

  /**
   * Grava no aparelho na hora. A promessa só termina quando o servidor confirma,
   * então sem internet ela fica em aberto: as telas não devem esperar por ela.
   */
  async gravar(uid: string, itens: ItemGravacao[]): Promise<void> {
    const envios: Promise<void>[] = [];
    for (let i = 0; i < itens.length; i += MAX_POR_LOTE) {
      const lote = writeBatch(this.firebase.banco);
      for (const { aba, registro } of itens.slice(i, i + MAX_POR_LOTE)) {
        lote.set(doc(this.firebase.banco, 'usuarios', uid, aba, registro.id), registro);
      }
      envios.push(lote.commit());
    }
    await Promise.all(envios);
  }
}
