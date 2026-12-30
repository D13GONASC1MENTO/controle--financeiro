import { TestBed } from '@angular/core/testing';
import { IDS_CONFIGURACAO } from '../modelos/configuracoes-iniciais';
import { Dados, Lancamento } from '../modelos/registros';
import { BancoLocal } from './banco-local';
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

describe('Repositorio', () => {
  let banco: BancoLocal;
  let repositorio: Repositorio;

  beforeEach(() => {
    banco = TestBed.inject(BancoLocal);
    repositorio = TestBed.inject(Repositorio);
  });
  afterEach(() => banco.delete());

  it('grava o registro e a fila juntos, com um item por registro', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    const antes = (await banco.Lancamentos.get(id))!;
    await repositorio.salvar('Lancamentos', { ...GASTO, valor: 20 }, id);
    const depois = (await banco.Lancamentos.get(id))!;
    expect(depois.valor).toBe(20);
    expect(depois.syncStatus).toBe('pending');
    expect(depois.updatedAt > antes.updatedAt).toBe(true);
    expect(await banco.syncQueue.count()).toBe(1);
  });

  it('exclui de forma lógica', async () => {
    const id = await repositorio.salvar('Lancamentos', GASTO);
    await repositorio.excluir('Lancamentos', id);
    expect((await banco.Lancamentos.get(id))?.deleted).toBe(true);
    expect(await banco.syncQueue.count()).toBe(1);
  });

  it('cria as configurações iniciais e enfileira só as que mudaram', async () => {
    expect(await banco.Configuracoes.count()).toBe(5);
    await repositorio.salvarConfiguracoes({ saldoInicial: 500, anoFinalProjecao: 2030 });
    expect((await banco.syncQueue.toArray()).map((i) => i.id)).toEqual([
      IDS_CONFIGURACAO.saldoInicial,
    ]);
  });

  it('a edição vence a versão anterior mesmo com o relógio atrasado', () => {
    expect(proximoInstante('2099-01-01T00:00:00.000Z')).toBe('2099-01-01T00:00:00.001Z');
  });
});
