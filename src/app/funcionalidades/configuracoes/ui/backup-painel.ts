import { Component, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-backup-painel',
  imports: [MatButtonModule],
  template: `
    <p>O arquivo leva seus dados, sem a chave secreta. Guarde-o fora do celular.</p>
    <button matButton="filled" (click)="exportar.emit()">Exportar backup</button>
    <label>
      Restaurar de um arquivo
      <input #campo type="file" accept=".json,application/json" (change)="escolher(campo)" />
    </label>
    <p>
      <small
        >Restaurar volta os registros ao conteúdo do arquivo. O que foi criado depois
        continua.</small
      >
    </p>
  `,
  styles: `
    :host {
      display: grid;
      gap: 8px;
    }
    p {
      margin: 0;
    }
  `,
})
export class BackupPainel {
  readonly exportar = output<void>();
  readonly restaurar = output<File>();

  protected escolher(campo: HTMLInputElement): void {
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) this.restaurar.emit(arquivo);
  }
}
