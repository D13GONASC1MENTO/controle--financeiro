import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { liveQuery } from 'dexie';

/**
 * Transforma uma consulta do Dexie em Signal, atualizado sempre que as tabelas
 * lidas mudarem. Chame no construtor ou em campos de classe.
 */
export function consultaAoVivo<T, I = undefined>(
  consulta: () => Promise<T>,
  inicial: I,
): Signal<T | I> {
  const valor = signal<T | I>(inicial);
  const assinatura = liveQuery(consulta).subscribe({
    next: (v) => valor.set(v),
    error: (erro) => console.error('Falha ao ler o banco local', erro),
  });
  inject(DestroyRef).onDestroy(() => assinatura.unsubscribe());
  return valor.asReadonly();
}
