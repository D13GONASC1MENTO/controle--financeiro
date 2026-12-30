import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { AjustesLocais, BancoLocal, ItemFila } from '../banco/banco-local';
import { consultaAoVivo } from '../banco/consulta-ao-vivo';
import { Repositorio } from '../banco/repositorio';
import { NOMES_ABAS, NomeAba, Registro } from '../modelos/registros';
import { Acesso, ClientePlanilha, urlWebAppValida } from './cliente-planilha';
import {
  AlteracoesPorAba,
  FalhaSincronizacao,
  RegistroRemoto,
  RespostaSincronizar,
} from './contrato-api';

const TAMANHO_LOTE = 200; // o script aceita até 500
const MAX_RODADAS = 500; // proteção contra laço sem fim
const ESPERA_APOS_EDICAO_MS = 2_000;
const ESPERAS_NOVA_TENTATIVA_MS = [30_000, 120_000, 600_000];

/** Coordena fila, planilha e banco local, e expõe a situação em Signals. */
const ABAS_NOVAS: NomeAba[] = ['Regras', 'Cartoes', 'Metas'];

@Injectable({ providedIn: 'root' })
export class Sincronizacao {
  private readonly banco = inject(BancoLocal);
  private readonly cliente = inject(ClientePlanilha);
  private readonly repositorio = inject(Repositorio);

  private readonly fila = consultaAoVivo(() => this.banco.syncQueue.toArray(), [] as ItemFila[]);
  private readonly ajustes = consultaAoVivo(async () => {
    const linhas = await this.banco.ajustes.toArray();
    return Object.fromEntries(linhas.map((l) => [l.chave, l.valor])) as Partial<AjustesLocais>;
  }, {} as Partial<AjustesLocais>);

  private readonly _online = signal(navigator.onLine);
  private readonly _sincronizando = signal(false);
  private readonly _falha = signal<FalhaSincronizacao | null>(null);

  readonly online = this._online.asReadonly();
  readonly sincronizando = this._sincronizando.asReadonly();
  readonly falha = this._falha.asReadonly();
  readonly pendentes = computed(() => this.fila().filter((i) => i.situacao === 'pending').length);
  readonly itensComErro = computed(() => this.fila().filter((i) => i.situacao === 'error'));
  readonly configurada = computed(() => !!this.ajustes().urlWebApp && !!this.ajustes().token);
  readonly urlWebApp = computed(() => this.ajustes().urlWebApp ?? '');
  readonly ultimaSincronizacao = computed(() => this.ajustes().ultimaSincronizacao ?? null);
  readonly avisos = computed(() => this.ajustes().avisos ?? []);

  private emAndamento: Promise<boolean> | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private tentativas = 0;
  private iniciada = false;

  constructor() {
    // Pendência nova agenda um envio. Depois de uma falha, quem decide é a nova tentativa.
    effect(() => {
      const enviar =
        this.pendentes() > 0 &&
        this.configurada() &&
        this.online() &&
        !this.sincronizando() &&
        !this.falha();
      if (enviar && this.iniciada) this.agendar(ESPERA_APOS_EDICAO_MS);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  /** Liga os gatilhos automáticos. Chamado uma vez, na abertura do app. */
  iniciar(): void {
    if (this.iniciada) return;
    this.iniciada = true;
    addEventListener('online', () => {
      this._online.set(true);
      this.tentativas = 0;
      void this.sincronizar();
    });
    addEventListener('offline', () => this._online.set(false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.sincronizar();
    });
    void this.sincronizar();
  }

  /** Testa o endereço e a chave, guarda os dois e faz a primeira sincronização. */
  async conectar(url: string, token: string): Promise<boolean> {
    const acesso: Acesso = { url: url.trim(), token: token.trim() };
    this._falha.set(null);
    try {
      if (!urlWebAppValida(acesso.url)) {
        throw new FalhaSincronizacao(
          'resposta_invalida',
          'O endereço deve começar com https://script.google.com/macros/ e terminar em /exec.',
        );
      }
      await this.cliente.ping(acesso);
    } catch (erro) {
      this._falha.set(comoFalha(erro));
      return false;
    }
    await this.banco.transaction('rw', this.banco.ajustes, async () => {
      await this.banco.gravarAjuste('urlWebApp', acesso.url);
      await this.banco.gravarAjuste('token', acesso.token);
    });
    // Pede ao Android que não apague os dados do app quando faltar espaço.
    await navigator.storage?.persist?.().catch(() => false);
    await this.emAndamento; // uma rodada antiga ainda usaria o acesso anterior
    return this.sincronizar({ manual: true });
  }

  /**
   * Envia as pendências e recebe as novidades. Devolve true se terminou bem.
   * Na forma manual, tenta também os registros que a planilha recusou antes.
   */
  sincronizar(opcoes: { manual?: boolean } = {}): Promise<boolean> {
    this.emAndamento ??= this.executar(opcoes.manual ?? false).finally(
      () => (this.emAndamento = null),
    );
    return this.emAndamento;
  }

  /** Aceita a planilha atual como nova e envia a ela tudo o que está no celular. */
  async adotarPlanilhaAtual(): Promise<boolean> {
    await this.emAndamento;
    await this.banco.ajustes.bulkDelete(['bancoId', 'cursor', 'avisos', 'abasDaPlanilha']);
    await this.repositorio.enfileirarTudo();
    return this.sincronizar({ manual: true });
  }

  private async executar(manual: boolean): Promise<boolean> {
    clearTimeout(this.temporizador);
    this._sincronizando.set(true);
    try {
      const acesso = await this.lerAcesso();
      if (!acesso) return false;
      if (!navigator.onLine) {
        if (manual)
          throw new FalhaSincronizacao('sem_conexao', 'Você está sem internet. Nada foi perdido.');
        return false;
      }
      if (manual) await this.reativarRecusados();
      // A trava impede que duas abas do app sincronizem ao mesmo tempo.
      await navigator.locks.request('controle-financeiro-sync', () => this.trocarDados(acesso));
      this._falha.set(null);
      this.tentativas = 0;
      return true;
    } catch (erro) {
      const falha = comoFalha(erro);
      this._falha.set(falha);
      if (falha.temporaria) this.agendarNovaTentativa();
      return false;
    } finally {
      this._sincronizando.set(false);
    }
  }

  private async trocarDados(acesso: Acesso): Promise<void> {
    for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
      const lote = await this.montarLote();
      const resposta = await this.cliente.sincronizar(acesso, {
        cursor: (await this.banco.lerAjuste('cursor')) ?? 0,
        bancoId: await this.banco.lerAjuste('bancoId'),
        alteracoes: lote.alteracoes,
      });
      await this.aplicarResposta(resposta, lote.enviados);

      const restam = (await this.enviaveis()).length;
      if (!resposta.temMais && restam === 0) return;
    }
    throw new FalhaSincronizacao(
      'erro_interno',
      'A sincronização não terminou. Vou tentar de novo.',
    );
  }

  /** Pendências que a planilha sabe receber, das mais antigas para as mais novas. */
  private async enviaveis(): Promise<ItemFila[]> {
    const conhecidas = (await this.banco.lerAjuste('abasDaPlanilha')) ?? [];
    const aceita = (aba: NomeAba) => !ABAS_NOVAS.includes(aba) || conhecidas.includes(aba);
    // Um script antigo devolveria a parcela sem o cartão: espera a versão nova.
    const comCartao = new Set(
      conhecidas.includes('Cartoes')
        ? []
        : (await this.banco.Parcelamentos.filter((p) => !!p.cartaoId).toArray()).map((p) => p.id),
    );
    return this.banco.syncQueue
      .orderBy('criadoEm')
      .filter((i) => i.situacao === 'pending' && aceita(i.aba) && !comCartao.has(i.id))
      .toArray();
  }

  /** Junta as pendências mais antigas, já com o conteúdo atual de cada registro. */
  private montarLote(): Promise<{ alteracoes: AlteracoesPorAba; enviados: Map<string, string> }> {
    return this.banco.transaction('r', this.todasAsTabelas(), async () => {
      const pendentes = (await this.enviaveis()).slice(0, TAMANHO_LOTE);
      const alteracoes: AlteracoesPorAba = {};
      const enviados = new Map<string, string>(); // id -> updatedAt enviado
      for (const item of pendentes) {
        const registro = await this.banco.tabela(item.aba).get(item.id);
        if (!registro) continue;
        const { syncStatus, ...remoto } = registro;
        (alteracoes[item.aba] ??= []).push(remoto);
        enviados.set(item.id, registro.updatedAt);
      }
      return { alteracoes, enviados };
    });
  }

  /** Grava tudo e avança o cursor na mesma transação: uma queda no meio não perde nada. */
  private aplicarResposta(
    resposta: RespostaSincronizar,
    enviados: Map<string, string>,
  ): Promise<void> {
    return this.banco.transaction('rw', this.todasAsTabelas(), async () => {
      for (const r of resposta.resultados) {
        if (r.registro) {
          await this.receber(r.aba, r.registro, enviados.get(r.id));
        } else {
          await this.marcarRecusado(
            r.aba,
            r.id,
            enviados.get(r.id),
            r.mensagem ?? 'Registro recusado.',
          );
        }
      }
      for (const aba of NOMES_ABAS) {
        for (const registro of resposta.alteracoes[aba] ?? []) await this.receber(aba, registro);
      }
      await this.banco.gravarAjuste('cursor', resposta.cursor);
      await this.banco.gravarAjuste('abasDaPlanilha', Object.keys(resposta.alteracoes));
      await this.banco.gravarAjuste('bancoId', resposta.bancoId);
      await this.banco.gravarAjuste('avisos', resposta.avisos);
      if (!resposta.temMais) {
        await this.banco.gravarAjuste('ultimaSincronizacao', new Date().toISOString());
      }
    });
  }

  /**
   * Guarda a versão da planilha, exceto se você editou o registro no celular
   * depois do envio: nesse caso a edição continua na fila e segue na próxima rodada.
   */
  private async receber(
    aba: NomeAba,
    remoto: RegistroRemoto,
    updatedAtEnviado?: string,
  ): Promise<void> {
    const tabela = this.banco.tabela(aba);
    const local = await tabela.get(remoto.id);
    const localTemEdicaoNova =
      local !== undefined &&
      local.syncStatus !== 'synced' &&
      local.updatedAt !== updatedAtEnviado &&
      local.updatedAt > remoto.updatedAt;
    if (localTemEdicaoNova) return;
    await tabela.put({ ...remoto, syncStatus: 'synced' } as Registro);
    await this.banco.syncQueue.delete(remoto.id);
  }

  private async marcarRecusado(
    aba: NomeAba,
    id: string,
    updatedAtEnviado: string | undefined,
    mensagemErro: string,
  ): Promise<void> {
    const tabela = this.banco.tabela(aba);
    const local = await tabela.get(id);
    if (!local || local.updatedAt !== updatedAtEnviado) return; // já foi corrigido no celular
    await tabela.put({ ...local, syncStatus: 'error' });
    await this.banco.syncQueue.update(id, { situacao: 'error', mensagemErro });
  }

  private async reativarRecusados(): Promise<void> {
    await this.banco.transaction('rw', this.todasAsTabelas(), async () => {
      for (const item of await this.banco.syncQueue.where('situacao').equals('error').toArray()) {
        const tabela = this.banco.tabela(item.aba);
        const registro = await tabela.get(item.id);
        if (registro) await tabela.put({ ...registro, syncStatus: 'pending' });
        await this.banco.syncQueue.put({ ...item, situacao: 'pending', mensagemErro: null });
      }
    });
  }

  private async lerAcesso(): Promise<Acesso | null> {
    const url = await this.banco.lerAjuste('urlWebApp');
    const token = await this.banco.lerAjuste('token');
    return url && token ? { url, token } : null;
  }

  private todasAsTabelas() {
    return this.banco.tables;
  }

  private agendar(espera: number): void {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => void this.sincronizar(), espera);
  }

  private agendarNovaTentativa(): void {
    const ultima = ESPERAS_NOVA_TENTATIVA_MS.length - 1;
    this.agendar(ESPERAS_NOVA_TENTATIVA_MS[Math.min(this.tentativas++, ultima)]);
  }
}

function comoFalha(erro: unknown): FalhaSincronizacao {
  if (erro instanceof FalhaSincronizacao) return erro;
  console.error(erro);
  return new FalhaSincronizacao(
    'erro_interno',
    'Erro inesperado no app. Seus dados continuam no celular.',
  );
}
