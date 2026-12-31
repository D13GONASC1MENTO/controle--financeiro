import { Injectable, inject, signal } from '@angular/core';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { Firebase } from './firebase';
import { firebaseConfigurado } from './config';

export interface Usuario {
  uid: string;
  email: string | null;
}

const MENSAGENS: Record<string, string> = {
  'auth/popup-blocked':
    'O navegador bloqueou a janela do Google. Libere os pop-ups e tente de novo.',
  'auth/network-request-failed': 'Sem internet. O primeiro acesso precisa de conexão.',
  'auth/unauthorized-domain': 'Este endereço não está autorizado no Firebase Authentication.',
  'auth/operation-not-allowed': 'O login com Google não está ativado no Firebase.',
};
const DESISTENCIAS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

/** Quem está usando o app. Depois do primeiro login, funciona também sem internet. */
@Injectable({ providedIn: 'root' })
export class Sessao {
  private readonly firebase = firebaseConfigurado() ? inject(Firebase) : null;
  private readonly _usuario = signal<Usuario | null | undefined>(this.firebase ? undefined : null);
  private readonly _erro = signal(
    this.firebase ? '' : 'Falta preencher src/app/core/firebase/config.ts.',
  );

  /** undefined enquanto o Firebase ainda não respondeu; null se ninguém entrou. */
  readonly usuario = this._usuario.asReadonly();
  readonly erro = this._erro.asReadonly();

  constructor() {
    if (!this.firebase) return;
    onAuthStateChanged(this.firebase.auth, (u) =>
      this._usuario.set(u ? { uid: u.uid, email: u.email } : null),
    );
  }

  async entrar(): Promise<void> {
    if (!this.firebase) return;
    this._erro.set('');
    const google = new GoogleAuthProvider();
    google.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(this.firebase.auth, google);
    } catch (e) {
      const codigo = (e as { code?: string }).code ?? '';
      if (DESISTENCIAS.includes(codigo)) return;
      console.error(e);
      this._erro.set(MENSAGENS[codigo] ?? 'Não consegui entrar. Tente de novo.');
    }
  }

  /** Sai e apaga a cópia dos dados deste aparelho. A conta continua com tudo. */
  async sair(): Promise<void> {
    if (!this.firebase) return;
    await signOut(this.firebase.auth);
    try {
      await terminate(this.firebase.banco);
      await clearIndexedDbPersistence(this.firebase.banco);
    } catch (e) {
      console.error('A cópia local não foi apagada (há outra aba aberta?)', e);
    }
    location.reload();
  }
}
