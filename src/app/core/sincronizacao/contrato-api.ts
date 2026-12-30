import { AvisoPlanilha } from '../banco/banco-local';
import { NomeAba, Registro } from '../modelos/registros';

/** Registro como trafega: sem syncStatus, que só existe no celular. */
export type RegistroRemoto = Omit<Registro, 'syncStatus'>;
export type AlteracoesPorAba = Partial<Record<NomeAba, RegistroRemoto[]>>;

export interface PedidoSincronizar {
  cursor: number;
  bancoId?: string;
  alteracoes: AlteracoesPorAba;
}

export interface ResultadoEnvio {
  aba: NomeAba;
  id: string;
  resultado: 'aplicado' | 'duplicado' | 'conflito' | 'erro';
  registro?: RegistroRemoto;
  mensagem?: string;
}

export interface RespostaPing {
  bancoId: string;
  versaoApi: number;
}

export interface RespostaSincronizar extends RespostaPing {
  cursor: number;
  temMais: boolean;
  resultados: ResultadoEnvio[];
  alteracoes: AlteracoesPorAba;
  avisos: AvisoPlanilha[];
}

export type CodigoFalha =
  // vindos do Apps Script
  | 'nao_autorizado'
  | 'nao_configurado'
  | 'ocupado'
  | 'banco_diferente'
  | 'cabecalho_alterado'
  | 'aba_ausente'
  | 'lote_grande'
  | 'pedido_invalido'
  | 'acao_desconhecida'
  | 'erro_interno'
  // detectados no celular
  | 'sem_conexao'
  | 'resposta_invalida'
  | 'versao_incompativel';

export class FalhaSincronizacao extends Error {
  constructor(
    readonly codigo: CodigoFalha,
    mensagem: string,
  ) {
    super(mensagem);
  }

  /** Vale a pena tentar de novo sozinho mais tarde? */
  get temporaria(): boolean {
    return ['sem_conexao', 'ocupado', 'erro_interno', 'resposta_invalida'].includes(this.codigo);
  }
}
