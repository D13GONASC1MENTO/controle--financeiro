import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Sessao } from '../../core/firebase/sessao';

@Component({
  selector: 'app-entrar-page',
  imports: [MatButtonModule],
  template: `
    <img src="icons/icon-96x96.png" alt="" width="56" height="56" />
    <h1>Seu dinheiro, sem complicação</h1>
    <p>Lance gastos em segundos e veja quanto vai sobrar nos próximos meses.</p>
    <button matButton="filled" [disabled]="abrindo()" (click)="entrar()">Entrar com Google</button>
    @if (sessao.erro()) {
      <p class="falha" role="alert">{{ sessao.erro() }}</p>
    }
    <small>Depois do primeiro acesso, funciona também sem internet.</small>
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
      max-width: 320px;
      margin: 18vh auto 0;
    }
    img {
      border-radius: 14px;
    }
    p {
      color: var(--mat-sys-on-surface-variant);
    }
    button {
      height: 50px;
      margin-top: 8px;
    }
  `,
})
export class EntrarPage {
  protected readonly sessao = inject(Sessao);
  protected readonly abrindo = signal(false);

  protected async entrar(): Promise<void> {
    this.abrindo.set(true);
    await this.sessao.entrar();
    this.abrindo.set(false);
  }
}
