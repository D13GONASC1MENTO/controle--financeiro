import { Component, effect, inject, input, output } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { formatarValor, lerValor } from '../../../compartilhado/formatacao/numeros';
import { ValoresConfiguracao } from '../../../core/modelos/registros';

function valorEmReais(controle: AbstractControl<string>): ValidationErrors | null {
  return lerValor(controle.value) === null ? { valor: true } : null;
}

function valorNaoNegativo(controle: AbstractControl<string>): ValidationErrors | null {
  const valor = lerValor(controle.value);
  return valor === null || valor < 0 ? { valor: true } : null;
}

@Component({
  selector: 'app-metas-form',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="enviar()">
      <mat-form-field appearance="outline">
        <mat-label>Saldo inicial (R$)</mat-label>
        <input matInput formControlName="saldoInicial" inputmode="text" />
        <mat-error>Use um valor como 1.234,56.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Data do saldo inicial</mat-label>
        <input matInput formControlName="dataSaldoInicial" type="date" />
        <mat-error>Informe a data.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Meta de economia por mês (R$)</mat-label>
        <input matInput formControlName="metaEconomiaMensal" inputmode="decimal" />
        <mat-error>Use um valor como 500,00.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Meta de economia por ano (R$)</mat-label>
        <input matInput formControlName="metaEconomiaAnual" inputmode="decimal" />
        <mat-error>Use um valor como 6.000,00.</mat-error>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Projetar até o ano</mat-label>
        <input matInput formControlName="anoFinalProjecao" type="number" inputmode="numeric" />
        <mat-error>Use um ano entre 2027 e 2100.</mat-error>
      </mat-form-field>
      <button matButton="filled" type="submit" [disabled]="form.pristine">Salvar</button>
    </form>
  `,
})
export class MetasForm {
  readonly valores = input.required<ValoresConfiguracao>();
  readonly salvar = output<ValoresConfiguracao>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    saldoInicial: ['', valorEmReais],
    dataSaldoInicial: ['', Validators.required],
    metaEconomiaMensal: ['', valorNaoNegativo],
    metaEconomiaAnual: ['', valorNaoNegativo],
    anoFinalProjecao: [
      2030,
      [
        Validators.required,
        Validators.min(2027),
        Validators.max(2100),
        Validators.pattern(/^\d+$/),
      ],
    ],
  });

  constructor() {
    // Mostra o que vier de outro aparelho, sem atropelar uma edição em andamento.
    effect(() => {
      const v = this.valores();
      if (this.form.dirty) return;
      this.form.setValue({
        saldoInicial: formatarValor(v.saldoInicial),
        dataSaldoInicial: v.dataSaldoInicial,
        metaEconomiaMensal: formatarValor(v.metaEconomiaMensal),
        metaEconomiaAnual: formatarValor(v.metaEconomiaAnual),
        anoFinalProjecao: v.anoFinalProjecao,
      });
    });
  }

  protected enviar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.form.markAsPristine();
    this.salvar.emit({
      saldoInicial: lerValor(v.saldoInicial)!,
      dataSaldoInicial: v.dataSaldoInicial,
      metaEconomiaMensal: lerValor(v.metaEconomiaMensal)!,
      metaEconomiaAnual: lerValor(v.metaEconomiaAnual)!,
      anoFinalProjecao: v.anoFinalProjecao,
    });
  }
}
