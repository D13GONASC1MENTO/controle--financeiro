import { Component, computed, input } from '@angular/core';

/** Só aparece quando há algo a saber: sem internet, envio pendente ou erro. */
@Component({
  selector: 'app-status-conexao',
  template: `@if (texto()) {
    <span [class.erro]="erro()">{{ texto() }}</span>
  }`,
  styles: `
    span {
      display: block;
      margin-bottom: 12px;
      padding: 8px 12px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface-variant);
      font-size: 13px;
    }
    .erro {
      color: var(--mat-sys-error);
    }
  `,
  host: { role: 'status' },
})
export class StatusConexao {
  readonly online = input.required<boolean>();
  readonly pendentes = input.required<number>();
  readonly erro = input.required<boolean>();

  protected readonly texto = computed(() => {
    const n = this.pendentes();
    const aEnviar = n ? `${n} a enviar` : '';
    if (this.erro()) return ['Erro ao salvar', aEnviar].filter(Boolean).join(' · ');
    // Com internet o envio leva um instante: avisar só faria a tela piscar.
    return this.online() ? '' : ['Sem internet', aEnviar].filter(Boolean).join(' · ');
  });
}
