import { Regra } from '../modelos/registros';

/** Minúsculas, sem acento, sem números: "NETFLIX.COM 0123" e "Netflix.com" são o mesmo gasto. */
export const chaveTexto = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export interface Padrao {
  termos: string[];
  categoria: string;
  superfluo: boolean;
}

/**
 * Nomes comuns em faturas brasileiras. É só um palpite inicial: a sua marcação
 * sempre vence. A mesma lista existe no Apps Script.
 */
export const PADROES: Padrao[] = [
  {
    termos: [
      'netflix',
      'spotify',
      'deezer',
      'disney',
      'hbo',
      'globoplay',
      'paramount',
      'prime video',
      'amazon prime',
      'youtube',
      'apple.com/bill',
      'google one',
      'crunchyroll',
      'xbox',
      'playstation',
    ],
    categoria: 'Assinaturas',
    superfluo: true,
  },
  {
    termos: [
      'ifood',
      'rappi',
      'uber eats',
      'ubereats',
      'mcdonalds',
      "mcdonald's",
      'burger king',
      'starbucks',
    ],
    categoria: 'Alimentação',
    superfluo: true,
  },
  { termos: ['shein', 'shopee', 'aliexpress', 'temu'], categoria: 'Compras', superfluo: true },
  {
    termos: ['bet', 'betano', 'bet365', 'blaze', 'sportingbet', 'loteria'],
    categoria: 'Lazer',
    superfluo: true,
  },
  {
    termos: ['juros', 'multa', 'iof', 'tarifa', 'anuidade', 'encargos', 'mora'],
    categoria: 'Tarifas e juros',
    superfluo: true,
  },
  {
    termos: ['uber', 'posto', 'ipiranga', 'shell', 'estacionamento', 'pedagio'],
    categoria: 'Transporte',
    superfluo: false,
  },
  {
    termos: ['supermercado', 'mercado', 'atacadao', 'assai', 'carrefour', 'hortifruti'],
    categoria: 'Mercado',
    superfluo: false,
  },
  {
    termos: ['farmacia', 'drogaria', 'drogasil', 'droga raia', 'pague menos'],
    categoria: 'Saúde',
    superfluo: false,
  },
];

const CATEGORIAS_SUPERFLUAS = ['assinaturas', 'lazer', 'tarifas e juros'];

/** Procura o termo como palavra inteira ("bet" não acerta "alfabeto"). */
function contemPalavra(texto: string, termo: string): boolean {
  const t = chaveTexto(termo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${t}($|[^a-z])`).test(texto);
}

export function padraoDe(descricao: string): Padrao | undefined {
  const texto = chaveTexto(descricao);
  return PADROES.find((p) => p.termos.some((t) => contemPalavra(texto, t)));
}

export interface Classificacao {
  superfluo: boolean;
  /** true quando veio de uma marcação sua; false quando é palpite do app. */
  marcado: boolean;
  reducaoPct: number;
}

/** Ordem: sua regra de texto (a mais longa), sua regra de categoria, palpite do app. */
export function classificar(descricao: string, categoria: string, regras: Regra[]): Classificacao {
  const texto = chaveTexto(descricao);
  const ativas = regras.filter((r) => !r.deleted);
  const regra =
    ativas
      .filter(
        (r) => r.alvo === 'texto' && chaveTexto(r.termo) && texto.includes(chaveTexto(r.termo)),
      )
      .sort(
        (a, b) => b.termo.length - a.termo.length || b.updatedAt.localeCompare(a.updatedAt),
      )[0] ??
    ativas.find((r) => r.alvo === 'categoria' && chaveTexto(r.termo) === chaveTexto(categoria));
  if (regra) {
    const superfluo = regra.superfluo === 'sim';
    return { superfluo, marcado: true, reducaoPct: superfluo ? regra.reducaoPct : 0 };
  }
  const padrao = padraoDe(descricao);
  const superfluo = padrao
    ? padrao.superfluo
    : CATEGORIAS_SUPERFLUAS.includes(chaveTexto(categoria));
  return { superfluo, marcado: false, reducaoPct: 0 };
}
