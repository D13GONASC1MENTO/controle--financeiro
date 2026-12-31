/** Gerador mínimo de arquivos .xlsx. Não conhece os dados do app. */
import { strToU8, zipSync } from 'fflate';

export interface Estilo {
  formato?: string;
  negrito?: boolean;
  riscado?: boolean;
  fundo?: string; // RRGGBB
  cor?: string; // RRGGBB
  tamanho?: number;
}
export interface Celula {
  valor: string | number | boolean | null;
  estilo?: Estilo;
}
/** Linhas e colunas contam a partir de 1; `de` é a linha do título da série. */
export interface Grafico {
  tipo: 'linha' | 'coluna' | 'empilhada' | 'rosca';
  titulo: string;
  aba: string;
  de: number;
  ate: number;
  colunaRotulos: number;
  colunasValores: number[];
  cores: string[];
}
export interface Aba {
  nome: string;
  linhas: Celula[][];
  /** Em pixels; indefinido fica no padrão. */
  larguras?: (number | undefined)[];
  colunasOcultas?: number[];
  linhasFixas?: number;
  filtro?: boolean;
  graficos?: Grafico[];
}

const LARGURA = 760;
const ALTURA = 380;
const EMU = 9525;
const DECLARACAO = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const PACOTE = 'http://schemas.openxmlformats.org/package/2006';
const DESENHO = 'http://schemas.openxmlformats.org/drawingml/2006';
const TIPO = 'application/vnd.openxmlformats-officedocument';

const xml = (t: string) =>
  t
    // Caracteres de controle são proibidos em XML e corromperiam o arquivo.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function letra(coluna: number): string {
  let s = '';
  for (let n = coluna; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** AAAA-MM-DD para o número de série do Excel. */
export const dataSerial = (data: string): number =>
  (Date.parse(`${data}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;

class Estilos {
  private readonly formatos: string[] = [];
  private readonly fontes = ['<font><sz val="10"/><name val="Arial"/></font>'];
  private readonly fundos = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  private readonly celulas = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  private readonly conhecidos = new Map<string, number>();

  indice(e: Estilo | undefined): number {
    if (!e) return 0;
    const chave = JSON.stringify(e);
    let i = this.conhecidos.get(chave);
    if (i === undefined) {
      const formato = e.formato ? 164 + guardar(this.formatos, e.formato) : 0;
      const fonte = guardar(
        this.fontes,
        `<font>${e.negrito ? '<b/>' : ''}${e.riscado ? '<strike/>' : ''}<sz val="${e.tamanho ?? 10}"/>` +
          `${e.cor ? `<color rgb="FF${e.cor}"/>` : ''}<name val="Arial"/></font>`,
      );
      const fundo = e.fundo
        ? guardar(
            this.fundos,
            `<fill><patternFill patternType="solid"><fgColor rgb="FF${e.fundo}"/></patternFill></fill>`,
          )
        : 0;
      i = guardar(
        this.celulas,
        `<xf numFmtId="${formato}" fontId="${fonte}" fillId="${fundo}" borderId="0" xfId="0"` +
          ' applyNumberFormat="1" applyFont="1" applyFill="1"/>',
      );
      this.conhecidos.set(chave, i);
    }
    return i;
  }

  xml(): string {
    const lista = (nome: string, itens: string[]) =>
      `<${nome} count="${itens.length}">${itens.join('')}</${nome}>`;
    const formatos = this.formatos.map(
      (f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`,
    );
    return (
      `${DECLARACAO}<styleSheet xmlns="${MAIN}">` +
      (formatos.length ? lista('numFmts', formatos) : '') +
      lista('fonts', this.fontes) +
      lista('fills', this.fundos) +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      lista('cellXfs', this.celulas) +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}

function guardar(lista: string[], item: string): number {
  const i = lista.indexOf(item);
  return i >= 0 ? i : lista.push(item) - 1;
}

function celulaXml(c: Celula | undefined, ref: string, estilos: Estilos): string {
  if (!c || (c.valor === null && !c.estilo)) return '';
  const s = estilos.indice(c.estilo);
  if (c.valor === null || c.valor === '') return `<c r="${ref}" s="${s}"/>`;
  if (typeof c.valor === 'number') return `<c r="${ref}" s="${s}"><v>${c.valor}</v></c>`;
  if (typeof c.valor === 'boolean') return `<c r="${ref}" s="${s}" t="b"><v>${+c.valor}</v></c>`;
  // Texto embutido nunca vira fórmula, mesmo começando com "=".
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(c.valor)}</t></is></c>`;
}

const citar = (nome: string) => `'${nome.replace(/'/g, "''")}'`;
const maiorLinha = (aba: Aba) => Math.max(1, ...aba.linhas.map((l) => l.length));

function abaXml(aba: Aba, estilos: Estilos, ativa: boolean): string {
  const fixas = aba.linhasFixas ?? 0;
  const ultimaColuna = letra(maiorLinha(aba));
  const colunas = Array.from(
    { length: Math.max(aba.larguras?.length ?? 0, ...(aba.colunasOcultas ?? [0])) },
    (_, i) => {
      const px = aba.larguras?.[i];
      const oculta = aba.colunasOcultas?.includes(i + 1);
      if (!px && !oculta) return '';
      return `<col min="${i + 1}" max="${i + 1}" width="${((px ?? 100) - 5) / 7}" customWidth="1"${oculta ? ' hidden="1"' : ''}/>`;
    },
  ).join('');
  const linhas = aba.linhas.map((celulas, l) => {
    const conteudo = Array.from(celulas, (c, i) =>
      celulaXml(c, `${letra(i + 1)}${l + 1}`, estilos),
    ).join('');
    return conteudo ? `<row r="${l + 1}">${conteudo}</row>` : '';
  });
  return (
    `${DECLARACAO}<worksheet xmlns="${MAIN}" xmlns:r="${RELS}"><sheetViews>` +
    `<sheetView workbookViewId="0"${ativa ? ' tabSelected="1"' : ''}>` +
    (fixas
      ? `<pane ySplit="${fixas}" topLeftCell="A${fixas + 1}" activePane="bottomLeft" state="frozen"/>`
      : '') +
    '</sheetView></sheetViews>' +
    (colunas ? `<cols>${colunas}</cols>` : '') +
    `<sheetData>${linhas.join('')}</sheetData>` +
    (aba.filtro ? `<autoFilter ref="A1:${ultimaColuna}${aba.linhas.length}"/>` : '') +
    (aba.graficos?.length ? '<drawing r:id="rId1"/>' : '') +
    '</worksheet>'
  );
}

function graficoXml(g: Grafico, abas: Aba[]): string {
  const linhas = abas.find((a) => a.nome === g.aba)!.linhas;
  const total = g.ate - g.de;
  const faixa = (c: number, de: number, ate: number) =>
    `${citar(g.aba)}!$${letra(c)}$${de}${ate > de ? `:$${letra(c)}$${ate}` : ''}`;
  const pontos = (c: number, de: number, quantos: number) =>
    `<c:ptCount val="${quantos}"/>` +
    Array.from({ length: quantos }, (_, i) => {
      const v = linhas[de - 1 + i]?.[c - 1]?.valor;
      return v === null || v === undefined || v === ''
        ? ''
        : `<c:pt idx="${i}"><c:v>${xml(String(v))}</c:v></c:pt>`;
    }).join('');
  const cor = (rgb: string) => `<a:solidFill><a:srgbClr val="${rgb}"/></a:solidFill>`;
  const texto = (c: number, de: number, ate: number, n: number) =>
    `<c:strRef><c:f>${xml(faixa(c, de, ate))}</c:f><c:strCache>${pontos(c, de, n)}</c:strCache></c:strRef>`;

  const series = g.colunasValores.map((c, i) => {
    const forma =
      g.tipo === 'linha'
        ? `<c:spPr><a:ln w="28575">${cor(g.cores[i])}</a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>`
        : g.tipo === 'rosca'
          ? Array.from(
              { length: total },
              (_, p) =>
                `<c:dPt><c:idx val="${p}"/><c:bubble3D val="0"/><c:spPr>${cor(g.cores[p % g.cores.length])}</c:spPr></c:dPt>`,
            ).join('')
          : `<c:spPr>${cor(g.cores[i])}</c:spPr><c:invertIfNegative val="0"/>`;
    return (
      `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${texto(c, g.de, g.de, 1)}</c:tx>${forma}` +
      `<c:cat>${texto(g.colunaRotulos, g.de + 1, g.ate, total)}</c:cat>` +
      `<c:val><c:numRef><c:f>${xml(faixa(c, g.de + 1, g.ate))}</c:f><c:numCache><c:formatCode>General</c:formatCode>${pontos(c, g.de + 1, total)}</c:numCache></c:numRef></c:val>` +
      (g.tipo === 'linha' ? '<c:smooth val="0"/>' : '') +
      '</c:ser>'
    );
  });
  const eixos =
    '<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:tickLblPos val="low"/><c:crossAx val="2"/></c:catAx>' +
    `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln>${cor('E7E7E7')}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:crossAx val="1"/></c:valAx>`;
  const ids = '<c:axId val="1"/><c:axId val="2"/>';
  const corpo =
    g.tipo === 'rosca'
      ? `<c:doughnutChart><c:varyColors val="1"/>${series.join('')}<c:holeSize val="50"/></c:doughnutChart>`
      : g.tipo === 'linha'
        ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series.join('')}${ids}</c:lineChart>${eixos}`
        : `<c:barChart><c:barDir val="col"/><c:grouping val="${g.tipo === 'empilhada' ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${series.join('')}` +
          `<c:gapWidth val="60"/>${g.tipo === 'empilhada' ? '<c:overlap val="100"/>' : ''}${ids}</c:barChart>${eixos}`;
  return (
    `${DECLARACAO}<c:chartSpace xmlns:c="${DESENHO}/chart" xmlns:a="${DESENHO}/main" xmlns:r="${RELS}"><c:chart>` +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:rPr lang="pt-BR" sz="1400"/><a:t>${xml(g.titulo)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` +
    `<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${corpo}</c:plotArea>` +
    `<c:legend><c:legendPos val="${g.tipo === 'rosca' ? 'r' : 'b'}"/><c:overlay val="0"/></c:legend>` +
    '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>'
  );
}

/** Um gráfico embaixo do outro, a partir da coluna I. */
function desenhoXml(graficos: Grafico[]): string {
  const ancoras = graficos.map(
    (g, i) =>
      `<xdr:oneCellAnchor><xdr:from><xdr:col>8</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${i * 20}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
      `<xdr:ext cx="${LARGURA * EMU}" cy="${ALTURA * EMU}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="${xml(g.titulo)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
      `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${DESENHO}/chart"><c:chart xmlns:c="${DESENHO}/chart" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`,
  );
  return `${DECLARACAO}<xdr:wsDr xmlns:xdr="${DESENHO}/spreadsheetDrawing" xmlns:a="${DESENHO}/main" xmlns:r="${RELS}">${ancoras.join('')}</xdr:wsDr>`;
}

const relacoes = (itens: [tipo: string, alvo: string][]) =>
  `${DECLARACAO}<Relationships xmlns="${PACOTE}/relationships">` +
  itens
    .map(([t, alvo], i) => `<Relationship Id="rId${i + 1}" Type="${RELS}/${t}" Target="${alvo}"/>`)
    .join('') +
  '</Relationships>';

export function gerarXlsx(abas: Aba[], ativa = 0): Uint8Array<ArrayBuffer> {
  const estilos = new Estilos();
  const arquivos: Record<string, string> = {};
  const tipos: string[] = [];
  const tipar = (parte: string, tipo: string) =>
    tipos.push(`<Override PartName="/${parte}" ContentType="${TIPO}.${tipo}+xml"/>`);
  let desenhos = 0;
  let graficos = 0;

  abas.forEach((aba, i) => {
    const parte = `xl/worksheets/sheet${i + 1}.xml`;
    arquivos[parte] = abaXml(aba, estilos, i === ativa);
    tipar(parte, 'spreadsheetml.worksheet');
    if (!aba.graficos?.length) return;
    const desenho = `drawing${++desenhos}.xml`;
    arquivos[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = relacoes([
      ['drawing', `../drawings/${desenho}`],
    ]);
    arquivos[`xl/drawings/${desenho}`] = desenhoXml(aba.graficos);
    tipar(`xl/drawings/${desenho}`, 'drawing');
    const alvos = aba.graficos.map((g): [string, string] => {
      const nome = `chart${++graficos}.xml`;
      arquivos[`xl/charts/${nome}`] = graficoXml(g, abas);
      tipar(`xl/charts/${nome}`, 'drawingml.chart');
      return ['chart', `../charts/${nome}`];
    });
    arquivos[`xl/drawings/_rels/${desenho}.rels`] = relacoes(alvos);
  });

  const filtros = abas.flatMap((aba, i) =>
    aba.filtro
      ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(citar(aba.nome))}!$A$1:$${letra(maiorLinha(aba))}$${aba.linhas.length}</definedName>`
      : [],
  );
  arquivos['xl/workbook.xml'] =
    `${DECLARACAO}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><bookViews><workbookView activeTab="${ativa}"/></bookViews><sheets>` +
    abas
      .map((a, i) => `<sheet name="${xml(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    `</sheets>${filtros.length ? `<definedNames>${filtros.join('')}</definedNames>` : ''}</workbook>`;
  arquivos['xl/_rels/workbook.xml.rels'] = relacoes([
    ...abas.map((_, i): [string, string] => ['worksheet', `worksheets/sheet${i + 1}.xml`]),
    ['styles', 'styles.xml'],
  ]);
  arquivos['xl/styles.xml'] = estilos.xml();
  tipar('xl/workbook.xml', 'spreadsheetml.sheet.main');
  tipar('xl/styles.xml', 'spreadsheetml.styles');
  arquivos['_rels/.rels'] = relacoes([['officeDocument', 'xl/workbook.xml']]);
  arquivos['[Content_Types].xml'] =
    `${DECLARACAO}<Types xmlns="${PACOTE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>${tipos.join('')}</Types>`;

  return zipSync(
    Object.fromEntries(Object.entries(arquivos).map(([nome, texto]) => [nome, strToU8(texto)])),
  ) as Uint8Array<ArrayBuffer>;
}
