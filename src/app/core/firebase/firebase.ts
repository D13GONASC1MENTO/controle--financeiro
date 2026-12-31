import { Injectable } from '@angular/core';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { configFirebase, usarEmuladores } from './config';

/** Conexão única com o Firebase, criada no primeiro uso. */
@Injectable({ providedIn: 'root' })
export class Firebase {
  private readonly app = initializeApp(configFirebase());
  readonly auth = getAuth(this.app);
  /** O cache fica no aparelho: o app abre, lê e grava sem internet. */
  readonly banco = initializeFirestore(this.app, {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  constructor() {
    this.auth.languageCode = 'pt-BR';
    if (!usarEmuladores()) return;
    connectAuthEmulator(this.auth, 'http://127.0.0.1:9199', { disableWarnings: true });
    connectFirestoreEmulator(this.banco, '127.0.0.1', 8180);
  }
}
