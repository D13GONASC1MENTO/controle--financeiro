import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { reais } from '../../compartilhado/formatacao/numeros';
import { NOME_DA_ABA } from '../../compartilhado/formatacao/rotulos';
import { BancoLocal } from '../../core/banco/banco-local';
import { consultaAoVivo } from '../../core/banco/consulta-ao-vivo';
import { Repositorio } from '../../core/banco/repositorio';
import { NomeAba } from '../../core/modelos/registros';

const ABAS: NomeAba[] = [
  'Lancamentos',
  'Recorrencias',
  'Parcelamentos',
  'Provisoes_Anuais',
  'Cartoes',
  'Metas',
];

interface Excluido {
  aba: NomeAba;
  id: string;
  titulo: string;
  quando: string;
  registro: object;
}

@Component({
  selector: 'app-lixeira-page',
  imports: [MatButtonModule],
  template: `
    <h1>Lixeira</h1>
    <ul class="lista">
      @for (x of itens(); track x.id) {
        <li>
          <span class="principal"
            >{{ x.titulo }}<small>{{ nomes[x.aba] }}</small></span
          >
          <button matButton (click)="restaurar(x)">Restaurar</button>
        </li>
      } @empty {
        <li>A lixeira está vazia.</li>
      }
    </ul>
  `,
})
export class LixeiraPage {
  private readonly banco = inject(BancoLocal);
  private readonly repositorio = inject(Repositorio);
  protected readonly nomes = NOME_DA_ABA;

  /** Os 100 excluídos mais recentes. */
  protected readonly itens = consultaAoVivo(async () => {
    const lista: Excluido[] = [];
    for (const aba of ABAS) {
      for (const r of await this.banco
        .tabela(aba)
        .filter((r) => r.deleted)
        .toArray()) {
        const c = r as unknown as Record<string, unknown>;
        const valor = c['valor'] ?? c['valorParcela'] ?? c['valorEstimado'] ?? c['valorAlvo'];
        const nome = String(c['descricao'] || c['nome'] || c['categoria'] || 'Sem nome');
        lista.push({
          aba,
          id: r.id,
          titulo: typeof valor === 'number' ? `${nome}, ${reais(valor)}` : nome,
          quando: r.updatedAt,
          registro: r,
        });
      }
    }
    return lista.sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 100);
  }, [] as Excluido[]);

  protected async restaurar(x: Excluido): Promise<void> {
    const { id, updatedAt, syncStatus, deleted, ...dados } = x.registro as Record<string, unknown>;
    await this.repositorio.salvar(x.aba, dados as never, x.id);
  }
}
