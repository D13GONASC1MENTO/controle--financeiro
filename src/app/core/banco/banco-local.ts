import { Injectable } from '@angular/core';
import { Dexie, Table } from 'dexie';
import { configuracoesIniciais } from '../modelos/configuracoes-iniciais';
import {
  Configuracao,
  Lancamento,
  NomeAba,
  Parcelamento,
  ProvisaoAnual,
  Recorrencia,
  Regra,
  Cartao,
  Meta,
  RegistrosPorAba,
} from '../modelos/registros';

/** Um registro à espera de envio. Há no máximo um item por registro. */
export interface ItemFila {
  id: string;
  aba: NomeAba;
  situacao: 'pending' | 'error';
  criadoEm: number;
  mensagemErro: string | null;
}

/** Linha da planilha que o script não conseguiu ler. */
export interface AvisoPlanilha {
  aba: NomeAba;
  linha: number;
  mensagem: string;
}

/** Ajustes deste aparelho. Nunca vão para a planilha. */
export interface AjustesLocais {
  urlWebApp: string;
  token: string;
  bancoId: string;
  cursor: number;
  ultimaSincronizacao: string;
  avisos: AvisoPlanilha[];
  /** Abas que o Apps Script publicado conhece. */
  abasDaPlanilha: string[];
}

interface LinhaAjuste {
  chave: keyof AjustesLocais;
  valor: AjustesLocais[keyof AjustesLocais];
}

@Injectable({ providedIn: 'root' })
export class BancoLocal extends Dexie {
  declare readonly Lancamentos: Table<Lancamento, string>;
  declare readonly Recorrencias: Table<Recorrencia, string>;
  declare readonly Parcelamentos: Table<Parcelamento, string>;
  declare readonly Provisoes_Anuais: Table<ProvisaoAnual, string>;
  declare readonly Configuracoes: Table<Configuracao, string>;
  declare readonly Regras: Table<Regra, string>;
  declare readonly Cartoes: Table<Cartao, string>;
  declare readonly Metas: Table<Meta, string>;
  declare readonly syncQueue: Table<ItemFila, string>;
  declare readonly ajustes: Table<LinhaAjuste, string>;

  constructor() {
    super('controle-financeiro');
    this.version(1).stores({
      Lancamentos: 'id, data, categoria, origemId, idExterno, syncStatus',
      Recorrencias: 'id, syncStatus',
      Parcelamentos: 'id, mesPrimeiraParcela, syncStatus',
      Provisoes_Anuais: 'id, syncStatus',
      Configuracoes: 'id, &chave, syncStatus',
      syncQueue: 'id, situacao, criadoEm',
      ajustes: 'chave',
    });
    this.version(2).stores({ Regras: 'id, syncStatus' });
    this.version(3).stores({ Cartoes: 'id, syncStatus', Metas: 'id, syncStatus' });
    this.on('populate', (tx) => {
      tx.table('Configuracoes').bulkAdd(configuracoesIniciais());
    });
  }

  tabela<A extends NomeAba>(aba: A): Table<RegistrosPorAba[A], string> {
    return this.table(aba);
  }

  async lerAjuste<K extends keyof AjustesLocais>(chave: K): Promise<AjustesLocais[K] | undefined> {
    return (await this.ajustes.get(chave))?.valor as AjustesLocais[K] | undefined;
  }

  async gravarAjuste<K extends keyof AjustesLocais>(
    chave: K,
    valor: AjustesLocais[K],
  ): Promise<void> {
    await this.ajustes.put({ chave, valor });
  }
}
