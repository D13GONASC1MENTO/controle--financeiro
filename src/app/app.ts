import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { SwUpdate } from '@angular/service-worker';
import { StatusConexao } from './compartilhado/status-conexao/status-conexao';
import { Icone } from './compartilhado/icones/icone';
import { DadosStore } from './core/banco/dados-store';
import { Sessao } from './core/firebase/sessao';
import { DadosAntigos } from './core/legado/dados-antigos';
import { EntrarPage } from './funcionalidades/entrar/entrar-page';

/** Telas principais; as outras são abertas por Mais e ganham um botão de voltar. */
const PRINCIPAIS = ['mes', 'projecao', 'lancar', 'alertas', 'mais'];

@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Icone,
    MatButtonModule,
    StatusConexao,
    EntrarPage,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly sessao = inject(Sessao);
  protected readonly dados = inject(DadosStore);
  protected readonly antigos = inject(DadosAntigos);

  private readonly caminho = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0].split('/').filter(Boolean)),
    ),
    { initialValue: [] as string[] },
  );
  protected readonly secao = computed(() => {
    const tela = this.caminho()[0];
    return !tela || PRINCIPAIS.includes(tela) ? tela : 'mais';
  });
  protected readonly voltar = computed(() => {
    const [tela, id] = this.caminho();
    if (tela === 'lancar' && id) return { rota: '/mes', nome: 'Mês' };
    return tela && !PRINCIPAIS.includes(tela) ? { rota: '/mais', nome: 'Mais' } : null;
  });

  constructor() {
    void this.antigos.procurar();
    // Pede ao navegador que não apague a cópia local quando faltar espaço.
    void navigator.storage?.persist?.().catch(() => false);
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
