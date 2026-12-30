import { Component, computed, input } from '@angular/core';

/** Indicador discreto: conexão e quantidade de itens à espera de envio. */
@Component({
  selector: 'app-status-conexao',
  template: `<span class="ponto" [class.offline]="!online()" [class.erro]="erros() > 0"></span
    >{{ texto() }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
    }
    .ponto {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #2e7d32;
    }
    .offline {
      background: var(--mat-sys-outline);
    }
    .erro {
      background: var(--mat-sys-error);
    }
  `,
  host: { role: 'status' },
})
export class StatusConexao {
  readonly online = input.required<boolean>();
  readonly sincronizando = input.required<boolean>();
  readonly pendentes = input.required<number>();
  readonly erros = input.required<number>();

  protected readonly texto = computed(() => {
    if (this.sincronizando()) return 'Sincronizando…';
    const partes = [this.online() ? 'Online' : 'Offline'];
    if (this.pendentes()) partes.push(`${this.pendentes()} a enviar`);
    if (this.erros()) partes.push(`${this.erros()} com erro`);
    return partes.join(' · ');
  });
}
