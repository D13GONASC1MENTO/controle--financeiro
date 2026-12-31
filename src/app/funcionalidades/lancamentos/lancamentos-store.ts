import { Injectable, computed, inject, signal } from '@angular/core';
import { mesDe, somarDias, somarMeses } from '../../compartilhado/formatacao/datas';
import { AJUSTE_DE_SALDO, CATEGORIAS } from '../../compartilhado/formatacao/rotulos';
import { DadosStore } from '../../core/banco/dados-store';
import { Repositorio } from '../../core/banco/repositorio';
import { Dados, Lancamento, TipoMovimento } from '../../core/modelos/registros';
import {
  Movimento,
  chavePrevisto,
  chavesPagas,
  previstosDoMes,
} from '../../core/projecao/previstos';

@Injectable({ providedIn: 'root' })
export class LancamentosStore {
  private readonly dados = inject(DadosStore);
  private readonly repositorio = inject(Repositorio);

  /** Mês aberto na tela Mês; continua o mesmo ao voltar de uma edição. */
  readonly mes = signal(mesDe(this.dados.hoje()));

  /** Texto da pesquisa; nulo quando a lupa está fechada. */
  readonly busca = signal<string | null>(null);

  andar(passo: number): void {
    this.mes.update((m) => somarMeses(m, passo));
  }

  /** Categorias mais usadas nos últimos 90 dias primeiro, para acertar no primeiro toque. */
  readonly categorias = computed<Record<TipoMovimento, string[]>>(() => {
    const desde = somarDias(this.dados.hoje(), -90);
    const ordenar = (tipo: TipoMovimento) => {
      const usos = new Map<string, number>(CATEGORIAS[tipo].map((c) => [c, 0]));
      for (const l of this.dados.lancamentos()) {
        if (l.tipo === tipo && l.categoria !== AJUSTE_DE_SALDO)
          usos.set(l.categoria, (usos.get(l.categoria) ?? 0) + (l.data >= desde ? 1 : 0));
      }
      return [...usos].sort((a, b) => b[1] - a[1]).map(([categoria]) => categoria);
    };
    return { despesa: ordenar('despesa'), receita: ordenar('receita') };
  });

  /** Itens previstos do mês que ainda não têm pagamento lançado. */
  emAberto(mes: string, ignorarLancamento?: string): Movimento[] {
    const pagos = chavesPagas(this.dados.lancamentos().filter((l) => l.id !== ignorarLancamento));
    return previstosDoMes(this.dados.plano(), mes, true).filter(
      (p) => !pagos.has(chavePrevisto(p.origemId!, mes)),
    );
  }

  salvar(dados: Dados<Lancamento>, id?: string): Promise<string> {
    return this.repositorio.salvar('Lancamentos', dados, id);
  }

  excluir(id: string): Promise<void> {
    return this.repositorio.excluir('Lancamentos', id);
  }
}
