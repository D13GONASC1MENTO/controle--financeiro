/** Monta a planilha exportada: as abas de dados e as de análise (Painel e apoio). */
import { anoDe, mesDe, rotuloMes, somarMeses } from '../../../compartilhado/formatacao/datas';
import { chaveTexto, classificar } from '../../../core/analise/classificar';
import { IDS_CONFIGURACAO } from '../../../core/modelos/configuracoes-iniciais';
import {
  ChaveConfiguracao,
  NOMES_ABAS,
  NomeAba,
  Parcelamento,
  Regra,
  RegistrosPorAba,
  ValoresConfiguracao,
} from '../../../core/modelos/registros';
import { AnoProjetado, MesProjetado, projetar } from '../../../core/projecao/motor';
import { Grupo, emCentavos, ultimaParcela } from '../../../core/projecao/previstos';
import { Aba, Celula, Estilo, dataSerial, gerarXlsx } from './xlsx';

export interface PedidoPlanilha {
  ano: number;
  comReajuste: boolean;
  configuracao: ValoresConfiguracao;
  hoje: string;
  agora: Date;
}
type Ler = <A extends NomeAba>(aba: A) => RegistrosPorAba[A][];

const TEXTO = '@';
const INTEIRO = '0';
const DATA = 'dd/mm/yyyy';
const DINHEIRO = '#,##0.00';
const PERCENTUAL = '0.00';
const MOEDA = '"R$" #,##0.00;-"R$" #,##0.00';
const TITULO: Estilo = { negrito: true, fundo: '1F4E5F', cor: 'FFFFFF' };
const CORES = ['257DE0', 'F47230', '00B894', 'F2A600', 'EE7FAC'];
const MAX_CATEGORIAS = 10;
const GRUPOS: Record<Grupo, string> = {
  fixo: 'Fixas',
  parcela: 'Parcelas',
  provisao: 'Anuais',
  avulso: 'Avulsas',
};
const NOMES_GRUPOS = Object.keys(GRUPOS) as Grupo[];

/** Colunas de dados, na ordem da planilha. "id" vem antes; as de controle, depois. */
const COLUNAS: Record<NomeAba, Record<string, string>> = {
  Lancamentos: {
    data: DATA,
    tipo: TEXTO,
    categoria: TEXTO,
    descricao: TEXTO,
    valor: DINHEIRO,
    formaPagamento: TEXTO,
    status: TEXTO,
    origemId: TEXTO,
    competencia: TEXTO,
    idExterno: TEXTO,
  },
  Recorrencias: {
    tipo: TEXTO,
    categoria: TEXTO,
    descricao: TEXTO,
    valor: DINHEIRO,
    diaVencimento: INTEIRO,
    dataInicio: DATA,
    dataFim: DATA,
    reajusteAnualPct: PERCENTUAL,
    anoBase: INTEIRO,
  },
  Parcelamentos: {
    descricao: TEXTO,
    valorParcela: DINHEIRO,
    totalParcelas: INTEIRO,
    mesPrimeiraParcela: TEXTO,
    categoria: TEXTO,
    cartaoId: TEXTO,
  },
  Provisoes_Anuais: {
    descricao: TEXTO,
    categoria: TEXTO,
    mesPrevisto: INTEIRO,
    valorEstimado: DINHEIRO,
    reajusteAnualPct: PERCENTUAL,
    anoBase: INTEIRO,
  },
  Configuracoes: { chave: TEXTO, valor: DINHEIRO, descricao: TEXTO },
  Regras: { alvo: TEXTO, termo: TEXTO, superfluo: TEXTO, reducaoPct: PERCENTUAL },
  Cartoes: { nome: TEXTO, diaFechamento: INTEIRO, diaVencimento: INTEIRO, limite: DINHEIRO },
  Metas: { nome: TEXTO, valorAlvo: DINHEIRO, guardado: DINHEIRO, prazo: TEXTO },
};
const DESCRICAO_CONFIGURACAO: Record<ChaveConfiguracao, string> = {
  saldoInicial: 'Quanto você tinha na data do saldo inicial',
  dataSaldoInicial: 'Dia em que o saldo inicial foi conferido',
  metaEconomiaMensal: 'Quanto quer guardar por mês (0 = sem meta)',
  metaEconomiaAnual: 'Quanto quer guardar por ano (0 = sem meta)',
  anoFinalProjecao: 'Último ano da projeção',
};

const cel = (valor: Celula['valor'], formato?: string): Celula => ({
  valor,
  estilo: formato ? { formato } : undefined,
});
const titulos = (nomes: string[]): Celula[] => nomes.map((valor) => ({ valor, estilo: TITULO }));
const linha = (valores: Celula['valor'][], formatos: string[]) =>
  valores.map((v, i) => cel(v, formatos[i]));
const reais = (centavos: number | null) => (centavos === null ? null : centavos / 100);

export function gerarPlanilha(ler: Ler, pedido: PedidoPlanilha): Uint8Array<ArrayBuffer> {
  const abas = montarAbas(ler, pedido);
  return gerarXlsx(abas, abas.length - 1);
}

export function montarAbas(ler: Ler, pedido: PedidoPlanilha): Aba[] {
  const { configuracao, hoje, comReajuste, ano } = pedido;
  const ativos = <A extends NomeAba>(aba: A) => ler(aba).filter((r) => !r.deleted);
  const parcelamentos = ativos('Parcelamentos');
  const dados = {
    lancamentos: ativos('Lancamentos'),
    recorrencias: ativos('Recorrencias'),
    parcelamentos,
    provisoes: ativos('Provisoes_Anuais'),
    cartoes: ativos('Cartoes'),
    configuracao,
  };
  const sem = projetar(dados, false, hoje);
  const com = projetar(dados, true, hoje);
  const meses = (comReajuste ? com : sem).meses;
  const regras = ativos('Regras');

  return [
    ...NOMES_ABAS.map((aba) => abaDeDados(aba, ler, configuracao)),
    abaMeses(meses, sem.meses, com.meses),
    abaDetalhe(meses, regras),
    abaSuperfluos(meses, regras, ano),
    abaPainel(pedido, meses, sem.anos, com.anos, parcelamentos),
  ];
}

function abaDeDados(nome: NomeAba, ler: Ler, configuracao: ValoresConfiguracao): Aba {
  const colunas = COLUNAS[nome];
  const campos = Object.keys(colunas);
  const registros =
    nome === 'Configuracoes'
      ? linhasDeConfiguracao(ler, configuracao)
      : ([...ler(nome)] as unknown as Record<string, unknown>[]).sort((a, b) =>
          String(a['updatedAt']).localeCompare(String(b['updatedAt'])),
        );
  const cabecalho = ['id', ...campos, 'updatedAt', 'deleted', 'revisao'];
  return {
    nome,
    linhasFixas: 1,
    colunasOcultas: [cabecalho.length],
    linhas: [
      titulos(cabecalho),
      ...registros.map((r, i) => {
        const excluido = r['deleted'] === true;
        const estilo = (formato: string, controle = false): Estilo => ({
          formato,
          ...(excluido ? { riscado: true } : {}),
          ...(excluido || controle ? { cor: '9E9E9E' } : {}),
        });
        return [
          { valor: String(r['id']), estilo: estilo(TEXTO, true) },
          ...campos.map((campo) => {
            const v = (r[campo] ?? null) as Celula['valor'];
            const formato = nome === 'Configuracoes' ? formatoConfig(campo, r) : colunas[campo];
            const valor = formato === DATA && typeof v === 'string' && v ? dataSerial(v) : v;
            return { valor, estilo: estilo(formato) };
          }),
          { valor: String(r['updatedAt']), estilo: estilo(TEXTO, true) },
          { valor: excluido, estilo: estilo('General', true) },
          { valor: i + 1, estilo: estilo(INTEIRO, true) },
        ];
      }),
    ],
  };
}

/** As cinco configurações sempre aparecem, mesmo as que você nunca mudou. */
function linhasDeConfiguracao(ler: Ler, valores: ValoresConfiguracao): Record<string, unknown>[] {
  return (Object.keys(IDS_CONFIGURACAO) as ChaveConfiguracao[]).map((chave) => {
    const r = ler('Configuracoes').find((c) => c.chave === chave);
    return {
      id: IDS_CONFIGURACAO[chave],
      chave,
      valor: valores[chave],
      descricao: r?.descricao ?? DESCRICAO_CONFIGURACAO[chave],
      updatedAt: r?.updatedAt ?? '1970-01-01T00:00:00.000Z',
      deleted: false,
    };
  });
}

function formatoConfig(campo: string, r: Record<string, unknown>): string {
  if (campo !== 'valor') return TEXTO;
  if (r['chave'] === 'dataSaldoInicial') return DATA;
  return r['chave'] === 'anoFinalProjecao' ? INTEIRO : DINHEIRO;
}

function abaMeses(meses: MesProjetado[], sem: MesProjetado[], com: MesProjetado[]): Aba {
  const formatos = [TEXTO, ...Array<string>(9).fill(MOEDA)];
  return {
    nome: 'Mes_a_Mes',
    linhasFixas: 1,
    larguras: [...Array<number>(8).fill(110), 150, 150],
    linhas: [
      titulos([
        'Mês',
        'Receitas',
        ...Object.values(GRUPOS),
        'Despesas',
        'Sobra',
        'Saldo sem reajuste',
        'Saldo com reajuste',
      ]),
      ...meses.map((m, i) =>
        linha(
          [
            rotuloMes(m.mes),
            reais(m.receitas),
            ...NOMES_GRUPOS.map((g) => reais(m.despesasPorGrupo[g])),
            reais(m.despesas),
            reais(m.receitas - m.despesas),
            reais(sem[i].saldo),
            reais(com[i].saldo),
          ],
          formatos,
        ),
      ),
    ],
  };
}

function abaDetalhe(meses: MesProjetado[], regras: Regra[]): Aba {
  const formatos = [INTEIRO, TEXTO, TEXTO, TEXTO, TEXTO, TEXTO, MOEDA, TEXTO];
  return {
    nome: 'Detalhe',
    linhasFixas: 1,
    filtro: true,
    larguras: [undefined, undefined, undefined, undefined, 180, 180],
    linhas: [
      titulos(['Ano', 'Mês', 'Tipo', 'Grupo', 'Categoria', 'Descrição', 'Valor', 'Supérfluo']),
      ...meses.flatMap((m) =>
        [...m.itens]
          .sort((a, b) => a.data.localeCompare(b.data))
          .map((i) => {
            const receita = i.tipo === 'receita';
            const superfluo = !receita && classificar(i.descricao, i.categoria, regras).superfluo;
            return linha(
              [
                anoDe(m.mes),
                rotuloMes(m.mes),
                receita ? 'Receita' : 'Despesa',
                receita ? 'Receitas' : GRUPOS[i.grupo],
                i.categoria,
                i.descricao,
                reais(i.centavos),
                superfluo ? 'Sim' : '',
              ],
              formatos,
            );
          }),
      ),
    ],
  };
}

function abaSuperfluos(meses: MesProjetado[], regras: Regra[], ano: number): Aba {
  const grupos = new Map<
    string,
    { descricao: string; categoria: string; vezes: number; centavos: number; reducaoPct: number }
  >();
  for (const i of meses.filter((m) => anoDe(m.mes) === ano).flatMap((m) => m.itens)) {
    if (i.tipo !== 'despesa') continue;
    const c = classificar(i.descricao, i.categoria, regras);
    if (!c.superfluo) continue;
    const chave = chaveTexto(i.descricao);
    const g = grupos.get(chave) ?? {
      descricao: i.descricao,
      categoria: i.categoria,
      vezes: 0,
      centavos: 0,
      reducaoPct: c.reducaoPct,
    };
    g.vezes++;
    g.centavos += i.centavos;
    grupos.set(chave, g);
  }
  return {
    nome: 'Superfluos',
    linhasFixas: 3,
    larguras: [220, 220, 120, 120, 120, 120],
    linhas: [
      [{ valor: `Gastos supérfluos de ${ano}`, estilo: { negrito: true, tamanho: 14 } }],
      [],
      titulos([
        'Descrição',
        'Categoria',
        'Vezes',
        'Total no ano',
        'Meta de corte',
        'Economia no ano',
      ]),
      ...[...grupos.values()]
        .sort((a, b) => b.centavos - a.centavos)
        .map((g) =>
          linha(
            [
              g.descricao,
              g.categoria,
              g.vezes,
              reais(g.centavos),
              g.reducaoPct / 100,
              reais(Math.round((g.centavos * g.reducaoPct) / 100)),
            ],
            [TEXTO, TEXTO, INTEIRO, MOEDA, '0%', MOEDA],
          ),
        ),
    ],
  };
}

function abaPainel(
  { ano, comReajuste, hoje, agora }: PedidoPlanilha,
  meses: MesProjetado[],
  sem: AnoProjetado[],
  com: AnoProjetado[],
  parcelamentos: Parcelamento[],
): Aba {
  const linhas: Celula[][] = [];
  const bloco = (em: number, nomes: string[], valores: Celula['valor'][][], formatos: string[]) => {
    linhas[em - 1] = titulos(nomes);
    valores.forEach((v, i) => (linhas[em + i] = linha(v, formatos)));
  };
  const rotulo = (valor: string): Celula => ({ valor, estilo: { negrito: true } });
  const escolha = (valor: string | number): Celula => ({ valor, estilo: { fundo: 'FFF2CC' } });
  const d2 = (n: number) => String(n).padStart(2, '0');

  linhas[0] = [{ valor: 'Painel financeiro', estilo: { negrito: true, tamanho: 18 } }];
  linhas[1] = [rotulo('Ano'), escolha(ano)];
  linhas[2] = [rotulo('Cenário'), escolha(comReajuste ? 'Com reajuste anual' : 'Sem reajuste')];
  linhas[3] = [
    rotulo('Atualizado em'),
    cel(
      `${d2(agora.getDate())}/${d2(agora.getMonth() + 1)}/${agora.getFullYear()} ${d2(agora.getHours())}:${d2(agora.getMinutes())}`,
      TEXTO,
    ),
  ];

  const linhaAnos = 6;
  const linhaMeses = linhaAnos + sem.length + 2;
  const linhaCategorias = linhaMeses + 12 + 2;
  const linhaParcelas = linhaCategorias + MAX_CATEGORIAS + 2;

  bloco(
    linhaAnos,
    ['Ano', 'Receitas', 'Despesas', 'Economia', 'Saldo sem reajuste', 'Saldo com reajuste'],
    sem.map((a, i) => {
      const e = comReajuste ? com[i] : a;
      return [
        String(a.ano),
        reais(e.receitas),
        reais(e.despesas),
        reais(e.receitas - e.despesas),
        reais(a.saldoFinal),
        reais(com[i].saldoFinal),
      ];
    }),
    [TEXTO, MOEDA, MOEDA, MOEDA, MOEDA, MOEDA],
  );

  const doAno = meses.filter((m) => anoDe(m.mes) === ano);
  bloco(
    linhaMeses,
    [`Mês de ${ano}`, 'Receitas', 'Despesas', ...Object.values(GRUPOS)],
    doAno.map((m) => [
      rotuloMes(m.mes),
      reais(m.receitas),
      reais(m.despesas),
      ...NOMES_GRUPOS.map((g) => reais(m.despesasPorGrupo[g])),
    ]),
    [TEXTO, ...Array<string>(6).fill(MOEDA)],
  );

  const categorias = maioresCategorias(doAno);
  const total = categorias.reduce((s, [, v]) => s + v, 0);
  bloco(
    linhaCategorias,
    [`Categoria em ${ano}`, 'Total', 'Parte'],
    categorias.map(([nome, v]) => [nome, reais(v), total ? v / total : 0]),
    [TEXTO, MOEDA, '0%'],
  );

  const mesAtual = mesDe(hoje);
  bloco(
    linhaParcelas,
    ['Parcelamento', 'Parcela', 'Faltam', 'Termina em', 'Ainda a pagar'],
    parcelamentos
      .filter((p) => ultimaParcela(p) >= mesAtual)
      .sort((a, b) => ultimaParcela(a).localeCompare(ultimaParcela(b)))
      .map((p) => {
        const restantes = Array.from({ length: p.totalParcelas }, (_, i) =>
          somarMeses(p.mesPrimeiraParcela, i),
        ).filter((m) => m >= mesAtual).length;
        return [
          p.descricao,
          p.valorParcela,
          restantes,
          rotuloMes(ultimaParcela(p)),
          reais(restantes * emCentavos(p.valorParcela)),
        ];
      }),
    [TEXTO, MOEDA, INTEIRO, TEXTO, MOEDA],
  );

  const daqui = { aba: 'Painel', colunaRotulos: 1, cores: CORES };
  return {
    nome: 'Painel',
    linhasFixas: 4,
    larguras: [160, ...Array<number>(6).fill(125)],
    linhas: Array.from(linhas, (l) => l ?? []),
    graficos: [
      {
        ...daqui,
        tipo: 'linha' as const,
        titulo: 'Saldo acumulado mês a mês',
        aba: 'Mes_a_Mes',
        de: 1,
        ate: meses.length + 1,
        colunasValores: [9, 10],
      },
      {
        ...daqui,
        tipo: 'coluna' as const,
        titulo: 'Receitas x despesas por ano',
        de: linhaAnos,
        ate: linhaAnos + sem.length,
        colunasValores: [2, 3],
      },
      {
        ...daqui,
        tipo: 'coluna' as const,
        titulo: 'Receitas x despesas no ano escolhido',
        de: linhaMeses,
        ate: linhaMeses + doAno.length,
        colunasValores: [2, 3],
      },
      {
        ...daqui,
        tipo: 'empilhada' as const,
        titulo: 'Composição das despesas por mês',
        de: linhaMeses,
        ate: linhaMeses + doAno.length,
        colunasValores: [4, 5, 6, 7],
      },
      {
        ...daqui,
        tipo: 'rosca' as const,
        titulo: 'Gastos por categoria no ano escolhido',
        de: linhaCategorias,
        ate: linhaCategorias + categorias.length,
        colunasValores: [2],
      },
    ].filter((g) => g.ate > g.de),
  };
}

/** As maiores categorias do ano; o que passa do limite vira "Demais". */
function maioresCategorias(meses: MesProjetado[]): [string, number][] {
  const somas = new Map<string, number>();
  for (const m of meses)
    for (const [c, v] of Object.entries(m.despesasPorCategoria))
      somas.set(c, (somas.get(c) ?? 0) + v);
  const lista = [...somas].sort((a, b) => b[1] - a[1]);
  if (lista.length <= MAX_CATEGORIAS) return lista;
  const resto = lista.slice(MAX_CATEGORIAS - 1).reduce((s, [, v]) => s + v, 0);
  return [...lista.slice(0, MAX_CATEGORIAS - 1), ['Demais', resto]];
}
