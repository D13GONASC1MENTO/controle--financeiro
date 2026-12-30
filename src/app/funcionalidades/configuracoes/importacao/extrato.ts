import { lerValor } from '../../../compartilhado/formatacao/numeros';

/** Uma linha do extrato. Valor positivo é dinheiro que entrou. */
export interface LinhaExtrato {
  data: string;
  descricao: string;
  valor: number;
  idExterno: string;
}

export interface Extrato {
  linhas: LinhaExtrato[];
  /** Faturas de cartão costumam listar compras como valores positivos. */
  inverterSugerido: boolean;
}

/** Bancos brasileiros às vezes exportam em Windows-1252, não em UTF-8. */
export function decodificar(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function lerExtrato(conteudo: string): Extrato {
  const extrato = /<OFX>/i.test(conteudo) ? lerOfx(conteudo) : lerCsv(conteudo);
  if (!extrato.linhas.length) throw new Error('Não encontrei lançamentos neste arquivo.');
  return extrato;
}

function lerOfx(conteudo: string): Extrato {
  const campo = (bloco: string, nome: string) =>
    bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i'))?.[1].trim() ?? '';
  const conta = campo(conteudo, 'ACCTID');
  const linhas: LinhaExtrato[] = [];
  for (const bloco of conteudo.split(/<STMTTRN>/i).slice(1)) {
    const d = campo(bloco, 'DTPOSTED').match(/^(\d{4})(\d{2})(\d{2})/);
    const valor = Number(campo(bloco, 'TRNAMT').replace(',', '.'));
    if (!d || !valor) continue;
    const data = `${d[1]}-${d[2]}-${d[3]}`;
    const descricao = (campo(bloco, 'MEMO') || campo(bloco, 'NAME') || 'Sem descrição').replace(
      /&amp;/g,
      '&',
    );
    const fitid = campo(bloco, 'FITID') || `${data}|${valor}|${descricao}`;
    linhas.push({ data, descricao, valor, idExterno: `ofx:${conta}:${fitid}` });
  }
  return { linhas, inverterSugerido: false };
}

const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

function separar(linha: string, separador: string): string[] {
  const campos = [''];
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') campos[campos.length - 1] += linha[++i];
      else aspas = !aspas;
    } else if (c === separador && !aspas) campos.push('');
    else campos[campos.length - 1] += c;
  }
  return campos.map((c) => c.trim());
}

function lerData(texto: string): string | null {
  const br = texto.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const [ano, mes, dia] = br
    ? [br[3].length === 2 ? `20${br[3]}` : br[3], br[2].padStart(2, '0'), br[1].padStart(2, '0')]
    : iso
      ? [iso[1], iso[2], iso[3]]
      : ['', '', ''];
  const data = `${ano}-${mes}-${dia}`;
  const d = new Date(`${data}T12:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data ? data : null;
}

function lerCsv(conteudo: string): Extrato {
  const linhasTexto = conteudo
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim());
  // O cabeçalho é a primeira linha que tem uma coluna de data e uma de valor.
  for (let i = 0; i < Math.min(linhasTexto.length, 30); i++) {
    for (const sep of [';', ',', '\t']) {
      const titulos = separar(linhasTexto[i], sep).map(semAcento);
      const achar = (re: RegExp) => titulos.findIndex((t) => re.test(t));
      const cData = achar(/^(data|date)/);
      const cValor = achar(/^(valor|value|amount|quantia)/);
      const cCredito = achar(/^(credito|entrada)/);
      const cDebito = achar(/^(debito|saida)/);
      if (cData < 0 || (cValor < 0 && (cCredito < 0 || cDebito < 0))) continue;
      const cDesc = achar(
        /^(descricao|historico|lancamento|title|description|memo|estabelecimento)/,
      );

      const vistos = new Map<string, number>();
      const linhas: LinhaExtrato[] = [];
      for (const texto of linhasTexto.slice(i + 1)) {
        const campos = separar(texto, sep);
        const data = lerData(campos[cData] ?? '');
        let valor: number | null = null;
        if (cValor >= 0) valor = lerValor(campos[cValor] ?? '');
        else {
          const credito = lerValor(campos[cCredito] ?? '');
          const debito = lerValor(campos[cDebito] ?? '');
          if (credito) valor = Math.abs(credito);
          else if (debito) valor = -Math.abs(debito);
        }
        const descricao = (cDesc >= 0 ? campos[cDesc] : '') || 'Sem descrição';
        if (!data || !valor || /^saldo/.test(semAcento(descricao))) continue;
        // Duas compras iguais no mesmo dia recebem códigos diferentes.
        const chave = `${data}|${valor}|${descricao}`;
        const n = (vistos.get(chave) ?? 0) + 1;
        vistos.set(chave, n);
        linhas.push({ data, descricao, valor, idExterno: `csv:${chave}|${n}` });
      }
      return { linhas, inverterSugerido: titulos.includes('title') && titulos.includes('amount') };
    }
  }
  throw new Error('Não reconheci o CSV. Ele precisa ter colunas de data e de valor.');
}
