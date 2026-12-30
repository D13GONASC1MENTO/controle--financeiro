import { Injectable, inject } from '@angular/core';
import { Sessao } from '../firebase/sessao';
import { IDS_CONFIGURACAO, VALORES_INICIAIS } from '../modelos/configuracoes-iniciais';
import {
  ChaveConfiguracao,
  Dados,
  NOMES_ABAS,
  NomeAba,
  Registro,
  RegistrosPorAba,
  ValoresConfiguracao,
} from '../modelos/registros';
import { BancoNuvem, ItemGravacao } from './banco-nuvem';
import { DadosStore } from './dados-store';

/**
 * Único caminho para as telas gravarem dados. Tudo é guardado no aparelho na hora
 * e segue para a nuvem quando houver internet; por isso nada aqui espera o servidor.
 */
@Injectable({ providedIn: 'root' })
export class Repositorio {
  private readonly banco = inject(BancoNuvem);
  private readonly dados = inject(DadosStore);
  private readonly sessao = inject(Sessao);

  /** Cria (sem id) ou atualiza (com id) e devolve o id. */
  async salvar<A extends NomeAba>(
    aba: A,
    dados: Dados<RegistrosPorAba[A]>,
    id?: string,
  ): Promise<string> {
    const [salvo] = await this.salvarVarios(aba, [{ id, dados }]);
    return salvo;
  }

  async salvarVarios<A extends NomeAba>(
    aba: A,
    itens: { id?: string; dados: Dados<RegistrosPorAba[A]> }[],
  ): Promise<string[]> {
    const gravacoes = itens.map((item) => ({
      aba,
      registro: {
        ...item.dados,
        id: item.id ?? crypto.randomUUID(),
        updatedAt: proximoInstante(this.atual(aba, item.id)?.updatedAt),
        deleted: false,
      } as unknown as Registro,
    }));
    this.enviar(gravacoes);
    return gravacoes.map((g) => g.registro.id);
  }

  /** Exclusão lógica: o registro some das telas e fica na lixeira. */
  async excluir(aba: Exclude<NomeAba, 'Configuracoes'>, id: string): Promise<void> {
    const atual = this.atual(aba, id);
    if (!atual || atual.deleted) return;
    this.enviar([
      {
        aba,
        registro: { ...atual, deleted: true, updatedAt: proximoInstante(atual.updatedAt) },
      },
    ]);
  }

  /** Grava só as configurações cujo valor mudou. */
  async salvarConfiguracoes(valores: Partial<ValoresConfiguracao>): Promise<void> {
    const gravacoes: ItemGravacao[] = [];
    for (const chave of Object.keys(valores) as ChaveConfiguracao[]) {
      const valor = valores[chave];
      const id = IDS_CONFIGURACAO[chave];
      const atual = this.atual('Configuracoes', id);
      if (valor === undefined || (atual?.valor ?? VALORES_INICIAIS[chave]) === valor) continue;
      gravacoes.push({
        aba: 'Configuracoes',
        registro: {
          id,
          chave,
          valor,
          descricao: atual?.descricao ?? null,
          updatedAt: proximoInstante(atual?.updatedAt),
          deleted: false,
        },
      });
    }
    this.enviar(gravacoes);
  }

  /**
   * Volta os registros ao conteúdo do backup, sem apagar o que foi criado depois.
   * Uma exclusão do backup só vale se for mais recente que o registro atual.
   */
  async restaurar(dados: Partial<Record<NomeAba, object[]>>): Promise<number> {
    const gravacoes: ItemGravacao[] = [];
    for (const aba of NOMES_ABAS) {
      for (const item of (dados[aba] ?? []) as Registro[]) {
        const atual = this.atual(aba, item.id);
        if (atual && mesmoConteudo(atual, item)) continue;
        if (atual && item.deleted && item.updatedAt <= atual.updatedAt) continue;
        if (nuncaDefinida(aba, item)) continue;
        gravacoes.push({
          aba,
          registro: { ...item, updatedAt: proximoInstante(atual?.updatedAt) },
        });
      }
    }
    this.enviar(gravacoes);
    return gravacoes.length;
  }

  /**
   * Traz registros de outro lugar mantendo as datas: em cada um, vale o mais recente.
   * Só termina quando o servidor confirma tudo.
   */
  async juntar(dados: Partial<Record<NomeAba, Registro[]>>): Promise<number> {
    const gravacoes: ItemGravacao[] = [];
    for (const aba of NOMES_ABAS) {
      for (const registro of dados[aba] ?? []) {
        const atual = this.atual(aba, registro.id);
        if (nuncaDefinida(aba, registro) || (atual && atual.updatedAt >= registro.updatedAt))
          continue;
        gravacoes.push({ aba, registro });
      }
    }
    await this.banco.gravar(this.uid(), gravacoes);
    return gravacoes.length;
  }

  private atual<A extends NomeAba>(aba: A, id?: string): RegistrosPorAba[A] | undefined {
    return id ? this.dados.todos(aba).find((r) => r.id === id) : undefined;
  }

  private uid(): string {
    const uid = this.sessao.usuario()?.uid;
    if (!uid) throw new Error('Entre com sua conta para gravar.');
    return uid;
  }

  private enviar(gravacoes: ItemGravacao[]): void {
    if (!gravacoes.length) return;
    this.banco.gravar(this.uid(), gravacoes).catch((e) => this.dados.informarFalha(e));
  }
}

/** Configuração com data de fábrica nunca foi definida por você. */
const nuncaDefinida = (aba: NomeAba, r: Registro) =>
  aba === 'Configuracoes' && r.updatedAt.startsWith('1970');

/**
 * Agora, ou 1 ms depois da versão anterior. Assim a sua edição mais nova sempre
 * parece mais nova que a que ela substitui, mesmo com o relógio atrasado.
 */
export function proximoInstante(anterior?: string): string {
  const minimo = anterior ? Date.parse(anterior) + 1 : 0;
  return new Date(Math.max(Date.now(), minimo)).toISOString();
}

function mesmoConteudo(a: object, b: object): boolean {
  const limpo = (r: object) => {
    const { updatedAt, ...resto } = r as Record<string, unknown>;
    return JSON.stringify(
      Object.entries(resto)
        .filter(([, v]) => v !== null)
        .sort(([x], [y]) => x.localeCompare(y)),
    );
  };
  return limpo(a) === limpo(b);
}
