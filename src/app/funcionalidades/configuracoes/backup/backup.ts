import { NOMES_ABAS, NomeAba, Registro } from '../../../core/modelos/registros';

export interface Backup {
  app: 'controle-financeiro';
  versao: 1;
  exportadoEm: string;
  dados: Record<NomeAba, Omit<Registro, 'syncStatus'>[]>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Regra = (v: unknown) => boolean;
const texto: Regra = (v) => typeof v === 'string' && v !== '';
const numero: Regra = (v) => typeof v === 'number' && Number.isFinite(v);
const data: Regra = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const mes: Regra = (v) => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v);
const tipo: Regra = (v) => v === 'receita' || v === 'despesa';

/** Campos sem os quais o app não consegue calcular. */
const OBRIGATORIOS: Record<NomeAba, Record<string, Regra>> = {
  Lancamentos: { data, tipo, categoria: texto, valor: numero },
  Recorrencias: {
    tipo,
    categoria: texto,
    descricao: texto,
    valor: numero,
    diaVencimento: numero,
    dataInicio: data,
    reajusteAnualPct: numero,
    anoBase: numero,
  },
  Parcelamentos: {
    descricao: texto,
    categoria: texto,
    valorParcela: numero,
    totalParcelas: numero,
    mesPrimeiraParcela: mes,
  },
  Provisoes_Anuais: {
    descricao: texto,
    categoria: texto,
    mesPrevisto: numero,
    valorEstimado: numero,
    reajusteAnualPct: numero,
    anoBase: numero,
  },
  Regras: { alvo: texto, termo: texto, superfluo: texto, reducaoPct: numero },
  Cartoes: { nome: texto, diaFechamento: numero, diaVencimento: numero },
  Metas: { nome: texto, valorAlvo: numero, guardado: numero, prazo: mes },
  Configuracoes: { chave: texto, valor: (v) => numero(v) || texto(v) },
};

/** Lê o arquivo e recusa o conjunto todo se algo estiver errado. */
export function lerBackup(conteudo: string): Backup {
  let b: Backup;
  try {
    b = JSON.parse(conteudo);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  if (b?.app !== 'controle-financeiro' || b.versao !== 1 || typeof b.dados !== 'object') {
    throw new Error('Este arquivo não é um backup do Controle Financeiro.');
  }
  for (const aba of NOMES_ABAS) {
    // Backups antigos não têm as partes mais novas.
    if (aba === 'Regras' || aba === 'Cartoes' || aba === 'Metas') b.dados[aba] ??= [];
    const lista = b.dados[aba];
    if (!Array.isArray(lista)) throw new Error(`O backup está sem a parte ${aba}.`);
    for (const r of lista as unknown as Record<string, unknown>[]) {
      const comum =
        typeof r?.['id'] === 'string' &&
        UUID.test(r['id']) &&
        !isNaN(Date.parse(String(r['updatedAt']))) &&
        typeof r['deleted'] === 'boolean';
      const completo =
        comum &&
        (r['deleted'] || Object.entries(OBRIGATORIOS[aba]).every(([campo, ok]) => ok(r[campo])));
      if (!completo) throw new Error(`O backup tem um registro inválido em ${aba}.`);
    }
  }
  return b;
}
