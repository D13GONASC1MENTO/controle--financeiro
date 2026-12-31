import { isDevMode } from '@angular/core';

/**
 * Cole aqui a configuração do app da Web: Console do Firebase > Configurações do
 * projeto > Seus apps. Estes valores são públicos por natureza; quem protege os
 * dados são o login e o arquivo firestore.rules.
 */
const CONFIG = {
  apiKey: 'AIzaSyCIdT4ezSWHRtAGwPBCYAO8UVJY4iQK6j4',
  authDomain: 'financeiro-993a2.firebaseapp.com',
  projectId: 'financeiro-993a2',
  appId: '1:146856225318:web:aa78458e4bff67023e94e7',
};

/** Sem configuração, o modo de desenvolvimento usa os emuladores locais. */
export const usarEmuladores = (): boolean => !CONFIG.apiKey && isDevMode();
export const firebaseConfigurado = (): boolean => !!CONFIG.apiKey || isDevMode();
export const configFirebase = () =>
  usarEmuladores()
    ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-controle-financeiro' }
    : CONFIG;
