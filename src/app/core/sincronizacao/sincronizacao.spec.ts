import { TestBed } from '@angular/core/testing';
import { BancoLocal } from '../banco/banco-local';
import { Repositorio } from '../banco/repositorio';
import { Dados, Lancamento } from '../modelos/registros';
import { Acesso, ClientePlanilha, urlWebAppValida } from './cliente-planilha';
import { FalhaSincronizacao, PedidoSincronizar, RespostaSincronizar } from './contrato-api';
import { Sincronizacao } from './sincronizacao';

const URL = 'https://script.google.com/macros/s/abc_1-2/exec';
const GASTO: Dados<Lancamento> = {
  data: '2027-01-15',
  tipo: 'despesa',
  categoria: 'Mercado',
  descricao: null,
  valor: 10,
  formaPagamento: null,
  status: 'pago',
  origemId: null,
  competencia: null,
  idExterno: null,
};
const vazia = (extra: Partial<RespostaSincronizar> = {}): RespostaSincronizar => ({
  versaoApi: 1,
  bancoId: 'b1',
  cursor: 1,
  temMais: false,
  resultados: [],
  alteracoes: {},
  avisos: [],
  ...extra,
});

describe('Sincronizacao', () => {
  let banco: BancoLocal;
  let repositorio: Repositorio;
  let sync: Sincronizacao;
  let pedidos: PedidoSincronizar[];
  let responder: (p: PedidoSincronizar) => RespostaSincronizar | Promise<RespostaSincronizar>;

  /** Aceita tudo, como o Apps Script faz com registros válidos. */
  const aceitar = (p: PedidoSincronizar) =>
    vazia({
      resultados: (p.alteracoes.Lancamentos ?? []).map((registro) => ({
        aba: 'Lancamentos' as const,
        id: registro.id,
        resultado: 'aplicado' as const,
        registro,
      })),
    });

  beforeEach(async () => {
    vi.stubGlobal('navigator', {
      onLine: true,
      locks: { request: (_: string, tarefa: () => Promise<unknown>) => tarefa() },
    });
    pedidos = [];
    responder = aceitar;
    TestBed.overrideProvider(ClientePlanilha, {
      useValue: {
        ping: async () => ({ versaoApi: 1, bancoId: 'b1' }),
        sincronizar: async (_: Acesso, p: PedidoSincronizar) => {
          pedidos.push(structuredClone(p));
          return responder(p);
        },
      },
    });
    banco = TestBed.inject(BancoLocal);
    repositorio = TestBed.inject(Repositorio);
    sync = TestBed.inject(Sincronizacao);
    await banco.gravarAjuste('urlWebApp', URL);
    await banco.gravarAjuste('token', 't');
  });
  afterEach(async () => {
    TestBed.resetTestingModule();
    await banco.delete();
    vi.unstubAllGlobals();
  });

  it('envia sem syncStatus, marca como synced e esvazia a fila', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    expect(await sync.sincronizar()).toBe(true);
    expect(pedidos[0].alteracoes.Lancamentos?.[0]).not.toHaveProperty('syncStatus');
    expect((await banco.Lancamentos.get(id))?.syncStatus).toBe('synced');
    expect(await banco.syncQueue.count()).toBe(0);
    await sync.sincronizar();
    expect(pedidos[1]).toEqual({ cursor: 1, bancoId: 'b1', alteracoes: {} });
  });

  it('segura as regras até a planilha ter a aba Regras', async () => {
    await repositorio.salvar('Regras', {
      alvo: 'texto',
      termo: 'netflix',
      superfluo: 'sim',
      reducaoPct: 50,
    });
    expect(await sync.sincronizar()).toBe(true); // Apps Script antigo
    expect(pedidos.at(-1)!.alteracoes).toEqual({});
    expect(await banco.syncQueue.count()).toBe(1);

    responder = (p) =>
      vazia({
        alteracoes: { Regras: [] },
        resultados: (p.alteracoes.Regras ?? []).map((registro) => ({
          aba: 'Regras' as const,
          id: registro.id,
          resultado: 'aplicado' as const,
          registro,
        })),
      });
    expect(await sync.sincronizar()).toBe(true);
    expect(await banco.syncQueue.count()).toBe(0);
  });

  it('não perde uma edição feita durante o envio', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    responder = async (p) => {
      if (pedidos.length === 1)
        await repositorio.salvar('Lancamentos', { ...GASTO, valor: 99 }, id);
      return aceitar(p);
    };
    await sync.sincronizar();
    expect(pedidos.length).toBe(2);
    expect((pedidos[1].alteracoes.Lancamentos?.[0] as Lancamento).valor).toBe(99);
    expect(await banco.Lancamentos.get(id)).toMatchObject({ valor: 99, syncStatus: 'synced' });
  });

  it('aceita a versão mais recente da planilha', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    const registro = {
      ...GASTO,
      id,
      valor: 7,
      deleted: false,
      updatedAt: '2098-01-01T00:00:00.000Z',
    };
    responder = () =>
      vazia({ resultados: [{ aba: 'Lancamentos', id, resultado: 'conflito', registro }] });
    await sync.sincronizar();
    expect(await banco.Lancamentos.get(id)).toMatchObject({ valor: 7, syncStatus: 'synced' });
    expect(await banco.syncQueue.count()).toBe(0);
  });

  it('separa o registro recusado e só reenvia no modo manual', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    responder = () =>
      vazia({ resultados: [{ aba: 'Lancamentos', id, resultado: 'erro', mensagem: 'ruim' }] });
    expect(await sync.sincronizar()).toBe(true);
    expect((await banco.Lancamentos.get(id))?.syncStatus).toBe('error');
    await sync.sincronizar();
    expect(pedidos[1].alteracoes).toEqual({});
    responder = aceitar;
    await sync.sincronizar({ manual: true });
    expect((await banco.Lancamentos.get(id))?.syncStatus).toBe('synced');
  });

  it('segue as páginas até o fim e envia em lotes de 200', async () => {
    await repositorio.salvarVarios(
      'Lancamentos',
      Array.from({ length: 450 }, () => ({ dados: GASTO })),
    );
    responder = (p) => ({ ...aceitar(p), cursor: pedidos.length, temMais: pedidos.length < 4 });
    await sync.sincronizar();
    expect(pedidos.map((p) => p.alteracoes.Lancamentos?.length ?? 0)).toEqual([200, 200, 50, 0]);
    expect(pedidos.map((p) => p.cursor)).toEqual([0, 1, 2, 3]);
  });

  it('mantém tudo na fila quando a rede falha', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    responder = () => {
      throw new FalhaSincronizacao('sem_conexao', 'x');
    };
    expect(await sync.sincronizar()).toBe(false);
    expect(sync.falha()?.temporaria).toBe(true);
    expect((await banco.Lancamentos.get(id))?.syncStatus).toBe('pending');
    expect(await banco.syncQueue.count()).toBe(1);
  });

  it('confere o endereço do Web App', () => {
    expect(urlWebAppValida(URL)).toBe(true);
    expect(urlWebAppValida('https://script.google.com/macros/s/abc/dev')).toBe(false);
    expect(urlWebAppValida('https://script.google.com.golpe.com/macros/s/abc/exec')).toBe(false);
  });
});
