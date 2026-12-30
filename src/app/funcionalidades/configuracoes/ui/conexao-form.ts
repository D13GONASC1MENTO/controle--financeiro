import { Component, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'app-conexao-form',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="enviar()">
      <mat-form-field>
        <mat-label>Endereço do Web App</mat-label>
        <input matInput formControlName="url" type="url" autocomplete="off" />
        <mat-hint>Termina em /exec</mat-hint>
        <mat-error>Informe o endereço.</mat-error>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Chave secreta</mat-label>
        <input matInput formControlName="token" type="password" autocomplete="off" />
        <mat-error>Informe a chave.</mat-error>
      </mat-form-field>
      <button matButton="filled" type="submit" [disabled]="ocupado()">Conectar</button>
    </form>
  `,
})
export class ConexaoForm {
  readonly url = input.required<string>();
  readonly ocupado = input.required<boolean>();
  readonly conectar = output<{ url: string; token: string }>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    url: ['', Validators.required],
    token: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (this.form.controls.url.pristine) this.form.controls.url.setValue(this.url());
    });
  }

  protected enviar(): void {
    if (this.form.valid) this.conectar.emit(this.form.getRawValue());
    else this.form.markAllAsTouched();
  }
}
