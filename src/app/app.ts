import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { StatusConexao } from './compartilhado/status-conexao/status-conexao';
import { Icone } from './compartilhado/icones/icone';
import { Sincronizacao } from './core/sincronizacao/sincronizacao';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone, MatToolbarModule, StatusConexao],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly sync = inject(Sincronizacao);

  constructor() {
    const avisar = inject(MatSnackBar);
    inject(SwUpdate)
      .versionUpdates.pipe(takeUntilDestroyed())
      .subscribe((evento) => {
        if (evento.type !== 'VERSION_READY') return;
        avisar
          .open('Há uma versão nova do app.', 'Atualizar')
          .onAction()
          .subscribe(() => document.location.reload());
      });
  }
}
