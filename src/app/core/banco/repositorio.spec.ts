import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Sessao } from '../firebase/sessao';
import { DadosAntigos } from '../legado/dados-antigos';
import { IDS_CONFIGURACAO } from '../modelos/configuracoes-iniciais';
import { Dados, Lancamento, NomeAba, Registro } from '../modelos/registros';
import { BancoNuvem, ItemGravacao, Leitura } from './banco-nuvem';
import { DadosStore } from './dados-store';
import { Repositorio, proximoInstante } from './repositorio';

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

/** Imita o Firestore: cada conta tem os seus dados e a gravação aparece na hora. */
class NuvemFalsa {
  contas: Record<string, Partial<Record<NomeAba, Map<string, Registro>>>> = {};
  ouvintes = new Map<string, (l: Leitura) => void>();
  recusar = false;
  gravados: ItemGravacao[] = [];

  observar(uid: string, aba: NomeAba, receber: (l: Leitura) => void): () => void {
    this.ouvintes.set(`${uid}/${aba}`, receber);
    this.avisar(uid, aba);
    return () => this.ouvintes.delete(`${uid}/${aba}`);
  }
  async gravar(uid: string, itens: ItemGravacao[]): Promise<void> {
    if (this.recusar) throw Object.assign(new Error(), { code: 'permission-denied' });
    this.gravados.push(...itens);
    for (const { aba, registro } of itens) {
      const conta = (this.contas[uid] ??= {});
      (conta[aba] ??= new Map()).set(registro.id, registro);
      this.avisar(uid, aba);
    }
  }
  private avisar(uid: string, aba: NomeAba): void {
    const registros = [...(this.contas[uid]?.[aba]?.values() ?? [])];
    this.ouvintes.get(`${uid}/${aba}`)?.({ registros, pendentes: 0, doServidor: true });
  }
}

describe('Repositorio e DadosStore', () => {
  let nuvem: NuvemFalsa;
  let repositorio: Repositorio;
  let dados: DadosStore;
  const usuario = signal<{ uid: string; email: string } | null>(null);

  beforeEach(() => {
    nuvem = new NuvemFalsa();
    usuario.set({ uid: 'ana', email: 'ana@exemplo.com' });
    TestBed.overrideProvider(BancoNuvem, { useValue: nuvem });
    TestBed.overrideProvider(Sessao, { useValue: { usuario } });
    repositorio = TestBed.inject(Repositorio);
    dados = TestBed.inject(DadosStore);
    TestBed.tick();
  });

  it('cria, atualiza com data mais nova e exclui de forma lógica', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    const antes = dados.lancamentos()[0];
    await repositorio.salvar('Lancamentos', { ...GASTO, valor: 20 }, id);
    expect(dados.lancamentos()).toMatchObject([{ id, valor: 20 }]);
    expect(dados.lancamentos()[0].updatedAt > antes.updatedAt).toBe(true);
    await repositorio.excluir('Lancamentos', id);
    expect(dados.lancamentos()).toEqual([]);
    expect(dados.todos('Lancamentos')).toMatchObject([{ id, valor: 20, deleted: true }]);
  });

  it('grava só as configurações que mudaram', async () => {
    await repositorio.salvarConfiguracoes({ saldoInicial: 500, anoFinalProjecao: 2030 });
    expect(nuvem.gravados.map((g) => g.registro.id)).toEqual([IDS_CONFIGURACAO.saldoInicial]);
    expect(dados.configuracao()).toMatchObject({ saldoInicial: 500, anoFinalProjecao: 2030 });
  });

  it('não mostra os dados de uma conta para outra', async () => {
    await repositorio.salvar('Lancamentos', GASTO);
    usuario.set({ uid: 'bia', email: 'bia@exemplo.com' });
    TestBed.tick();
    expect(dados.carregado()).toBe(true);
    expect(dados.lancamentos()).toEqual([]);
    usuario.set(null);
    TestBed.tick();
    expect(dados.carregado()).toBe(false);
    await expect(repositorio.salvar('Lancamentos', GASTO)).rejects.toThrow('Entre com sua conta');
  });

  it('avisa quando o servidor recusa a gravação', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    nuvem.recusar = true;
    await repositorio.salvar('Lancamentos', GASTO);
    await vi.waitFor(() => expect(dados.falha()).toContain('recusou'));
  });

  it('restaura o backup sem apagar o que é mais novo', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    const copia = dados.todos('Lancamentos').map((r) => ({ ...r }));
    await repositorio.salvar('Lancamentos', { ...GASTO, valor: 99 }, id);
    await repositorio.salvar('Lancamentos', { ...GASTO, valor: 5 });
    expect(await repositorio.restaurar({ Lancamentos: copia })).toBe(1);
    expect(dados.lancamentos().map((l) => l.valor)).toEqual([10, 5]);
  });

  it('a edição vence a versão anterior mesmo com o relógio atrasado', () => {
    expect(proximoInstante('2099-01-01T00:00:00.000Z')).toBe('2099-01-01T00:00:00.001Z');
  });

  describe('dados da versão com planilha', () => {
    const velho = { ...GASTO, deleted: false, syncStatus: 'pending' };
    beforeEach(async () => {
      localStorage.clear();
      await new Promise<void>((pronto) => {
        const pedido = indexedDB.open('controle-financeiro', 10);
        pedido.onupgradeneeded = () => {
          const t = pedido.result.createObjectStore('Lancamentos', { keyPath: 'id' });
          t.put({ ...velho, id: 'so-no-aparelho', updatedAt: '2027-01-01T00:00:00.000Z' });
          t.put({ ...velho, id: 'nos-dois', valor: 1, updatedAt: '2027-01-01T00:00:00.000Z' });
          const c = pedido.result.createObjectStore('Configuracoes', { keyPath: 'id' });
          c.put({ id: 'x', deleted: false, updatedAt: '1970-01-01T00:00:00.000Z' });
        };
        pedido.onsuccess = () => {
          pedido.result.close();
          pronto();
        };
      });
    });
    afterEach(() => void indexedDB.deleteDatabase('controle-financeiro'));

    it('leva para a conta uma vez, mantendo o mais recente', async () => {
      const recente = { ...GASTO, id: 'nos-dois', valor: 2, deleted: false };
      await nuvem.gravar('ana', [
        { aba: 'Lancamentos', registro: { ...recente, updatedAt: '2027-02-01T00:00:00.000Z' } },
      ]);
      const antigos = TestBed.inject(DadosAntigos);
      await antigos.procurar();
      expect(antigos.quantos()).toBe(2);
      await antigos.enviar();
      expect(dados.lancamentos().map((l) => [l.id, l.valor])).toEqual([
        ['nos-dois', 2],
        ['so-no-aparelho', 10],
      ]);
      expect(dados.lancamentos()[1]).not.toHaveProperty('syncStatus');
      expect(dados.todos('Configuracoes')).toEqual([]);
      await antigos.procurar();
      expect(antigos.quantos()).toBe(0);
    });

    it('se o envio falhar, continua oferecendo', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const antigos = TestBed.inject(DadosAntigos);
      await antigos.procurar();
      nuvem.recusar = true;
      await antigos.enviar();
      expect(antigos.erro()).toContain('Nada foi apagado');
      expect(antigos.quantos()).toBe(2);
    });
  });

  it('sem dados antigos, não oferece nada nem cria banco', async () => {
    localStorage.clear();
    const antigos = TestBed.inject(DadosAntigos);
    await antigos.procurar();
    expect(antigos.quantos()).toBe(0);
    expect((await indexedDB.databases()).map((b) => b.name)).not.toContain('controle-financeiro');
  });
});
