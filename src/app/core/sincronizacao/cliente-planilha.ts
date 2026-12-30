import { Injectable } from '@angular/core';
import {
  CodigoFalha,
  FalhaSincronizacao,
  PedidoSincronizar,
  RespostaPing,
  RespostaSincronizar,
} from './contrato-api';

const VERSAO_API = 1;
const TEMPO_LIMITE_MS = 90_000;
const REGEX_URL = /^https:\/\/script\.google\.com\/(a\/)?macros\/[\w./-]+\/exec$/;

export interface Acesso {
  url: string;
  token: string;
}

export function urlWebAppValida(url: string): boolean {
  return REGEX_URL.test(url.trim());
}

/** Conversa com o Web App. Não conhece o banco local nem as telas. */
@Injectable({ providedIn: 'root' })
export class ClientePlanilha {
  ping(acesso: Acesso): Promise<RespostaPing> {
    return this.enviar<RespostaPing>(acesso, { acao: 'ping' });
  }

  sincronizar(acesso: Acesso, pedido: PedidoSincronizar): Promise<RespostaSincronizar> {
    return this.enviar<RespostaSincronizar>(acesso, { acao: 'sincronizar', ...pedido });
  }

  private async enviar<T extends RespostaPing>(acesso: Acesso, corpo: object): Promise<T> {
    let texto: string;
    try {
      const resposta = await fetch(acesso.url, {
        method: 'POST',
        // text/plain evita a consulta CORS prévia, que o Apps Script não responde.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...corpo, token: acesso.token }),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'follow',
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      });
      texto = await resposta.text();
    } catch {
      throw new FalhaSincronizacao(
        'sem_conexao',
        'Não consegui falar com a planilha. Confira a internet e se o acesso do Web App é "Qualquer pessoa".',
      );
    }

    let dados: (T & { ok: true }) | { ok: false; codigo: CodigoFalha; mensagem: string };
    try {
      dados = JSON.parse(texto);
    } catch {
      throw new FalhaSincronizacao(
        'resposta_invalida',
        'O endereço respondeu algo inesperado. Confira se é o endereço que termina em /exec.',
      );
    }
    if (dados?.ok === false) throw new FalhaSincronizacao(dados.codigo, dados.mensagem);
    if (dados?.ok !== true) {
      throw new FalhaSincronizacao(
        'resposta_invalida',
        'O endereço não é o do Controle Financeiro.',
      );
    }
    if (dados.versaoApi !== VERSAO_API) {
      throw new FalhaSincronizacao(
        'versao_incompativel',
        'O app e o Apps Script estão em versões diferentes. Atualize os dois.',
      );
    }
    return dados;
  }
}
