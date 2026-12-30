/**
 *
CONTROLE FINANCEIRO PESSOAL - Google Apps Script (API da planilha)

*
 *
Cole este arquivo inteiro em Código.gs, no Apps Script aberto a partir da
 *
própria planilha (Extensões > Apps Script).

*
 *
Funções que você executa:
 *
prepararPlanilha  cria as 8 abas e a chave secreta. Pode ser repetida: não apaga dados.

*
 *
Depois de colar uma versão nova, publique-a em Implantar > Gerenciar
 *
implantações > lápis > Nova versão. O endereço e a chave não mudam.

*
 *
Funções que o Google executa sozinho:
 *
onOpen  cria o menu "Controle Financeiro" na planilha
 *
onEdit  marca as linhas editadas à mão, para o app recebê-las
 *
doGet   responde se o serviço está no ar (nunca devolve dados)
 *
doPost  sincroniza com o app

*/
// ---------------------------------------------------------------------------
// 1. CONFIGURAÇÃO
// ---------------------------------------------------------------------------
const VERSAO_API = 1;
const FUSO_HORARIO = 'America/Sao_Paulo';
const LOCALIDADE = 'pt_BR';
const MAX_ENVIO = 500;        // registros que o app pode enviar por chamada
const MAX_RETORNO = 1000;     // registros devolvidos por chamada
const ESPERA_TRAVA_MS = 20000;
const TOLERANCIA_RELOGIO_MS = 5 * 60 * 1000;
const PROP_TOKEN = 'TOKEN';
const PROP_REVISAO = 'REVISAO';
const PROP_BANCO = 'BANCO_ID';
const PROP_PLANILHA = 'PLANILHA_ID';
const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 *
Configurações conhecidas. Os ids são fixos, e o app usa os mesmos, para que
 *
nunca existam duas linhas da mesma configuração.

*/
const CONFIGURACOES = {

saldoInicial: {

id: '00000000-0000-4000-8000-000000000001', tipo: 'dinheiro', inicial: 0,

descricao: 'Quanto você tinha na data do saldo inicial'

},

dataSaldoInicial: {

id: '00000000-0000-4000-8000-000000000002', tipo: 'data', inicial: '2027-01-01',

descricao: 'Dia em que o saldo inicial foi conferido'

},

metaEconomiaMensal: {

id: '00000000-0000-4000-8000-000000000003', tipo: 'dinheiro', min: 0, inicial: 0,

descricao: 'Quanto quer guardar por mês (0 = sem meta)'

},

metaEconomiaAnual: {

id: '00000000-0000-4000-8000-000000000004', tipo: 'dinheiro', min: 0, inicial: 0,

descricao: 'Quanto quer guardar por ano (0 = sem meta)'

},

anoFinalProjecao: {

id: '00000000-0000-4000-8000-000000000005', tipo: 'inteiro', min: 2027, max: 2100, inicial: 2030,

descricao: 'Último ano da projeção'

}
};
const TIPO_MOVIMENTO = { nome: 'tipo', tipo: 'opcao', opcoes: ['receita', 'despesa'], obrigatorio: true };
const REAJUSTE = { nome: 'reajusteAnualPct', tipo: 'percentual', min: -100, max: 1000, padrao: function () { return 0; } };
const ANO_BASE = { nome: 'anoBase', tipo: 'inteiro', min: 2000, max: 2100, padrao: anoAtual_ };
/** Colunas de dados de cada aba. "id" vem antes delas; as de controle, depois. */
const DADOS = {

Lancamentos: [

{ nome: 'data', tipo: 'data', obrigatorio: true },

TIPO_MOVIMENTO,

{ nome: 'categoria', tipo: 'texto', obrigatorio: true },

{ nome: 'descricao', tipo: 'texto' },

{ nome: 'valor', tipo: 'dinheiro', min: 0.01, obrigatorio: true },

{ nome: 'formaPagamento', tipo: 'texto' },

{ nome: 'status', tipo: 'opcao', opcoes: ['pago', 'pendente'], padrao: function () { return 'pago'; } },

{ nome: 'origemId', tipo: 'uuid' },

{ nome: 'competencia', tipo: 'mes' },

{ nome: 'idExterno', tipo: 'texto' }

],

Recorrencias: [

TIPO_MOVIMENTO,

{ nome: 'categoria', tipo: 'texto', obrigatorio: true },

{ nome: 'descricao', tipo: 'texto', obrigatorio: true },

{ nome: 'valor', tipo: 'dinheiro', min: 0.01, obrigatorio: true },

{ nome: 'diaVencimento', tipo: 'inteiro', min: 1, max: 31, obrigatorio: true },

{ nome: 'dataInicio', tipo: 'data', obrigatorio: true },

{ nome: 'dataFim', tipo: 'data' },

REAJUSTE,

ANO_BASE

],

Parcelamentos: [

{ nome: 'descricao', tipo: 'texto', obrigatorio: true },

{ nome: 'valorParcela', tipo: 'dinheiro', min: 0.01, obrigatorio: true },

{ nome: 'totalParcelas', tipo: 'inteiro', min: 1, max: 600, obrigatorio: true },

{ nome: 'mesPrimeiraParcela', tipo: 'mes', obrigatorio: true },

{ nome: 'categoria', tipo: 'texto', obrigatorio: true },

{ nome: 'cartaoId', tipo: 'uuid' }

],

Provisoes_Anuais: [

{ nome: 'descricao', tipo: 'texto', obrigatorio: true },

{ nome: 'categoria', tipo: 'texto', obrigatorio: true },

{ nome: 'mesPrevisto', tipo: 'inteiro', min: 1, max: 12, obrigatorio: true },

{ nome: 'valorEstimado', tipo: 'dinheiro', min: 0.01, obrigatorio: true },

REAJUSTE,

ANO_BASE

],

Configuracoes: [

{ nome: 'chave', tipo: 'opcao', opcoes: Object.keys(CONFIGURACOES), obrigatorio: true },

{ nome: 'valor', tipo: 'configuracao', obrigatorio: true },

{ nome: 'descricao', tipo: 'texto' }

],

Regras: [

{ nome: 'alvo', tipo: 'opcao', opcoes: ['texto', 'categoria'], obrigatorio: true },

{ nome: 'termo', tipo: 'texto', obrigatorio: true },

{ nome: 'superfluo', tipo: 'opcao', opcoes: ['sim', 'nao'], obrigatorio: true },

{ nome: 'reducaoPct', tipo: 'percentual', min: 0, max: 100, padrao: function () { return 0; } }

],

Cartoes: [

{ nome: 'nome', tipo: 'texto', obrigatorio: true },

{ nome: 'diaFechamento', tipo: 'inteiro', min: 1, max: 31, obrigatorio: true },

{ nome: 'diaVencimento', tipo: 'inteiro', min: 1, max: 31, obrigatorio: true },

{ nome: 'limite', tipo: 'dinheiro', min: 0 }

],

Metas: [

{ nome: 'nome', tipo: 'texto', obrigatorio: true },

{ nome: 'valorAlvo', tipo: 'dinheiro', min: 0.01, obrigatorio: true },

{ nome: 'guardado', tipo: 'dinheiro', min: 0, padrao: function () { return 0; } },

{ nome: 'prazo', tipo: 'mes', obrigatorio: true }

]
};
const NOMES_ABAS = Object.keys(DADOS);
const FORMATOS = {

uuid: '@', texto: '@', opcao: '@', mes: '@', instante: '@',

data: 'dd/mm/yyyy', dinheiro: '#,##0.00', percentual: '0.00', inteiro: '0', booleano: 'General'
};
const NOTAS = {

id: 'Preenchido automaticamente. Não altere.',

data: 'Dia do lançamento.',

valor: 'Sempre positivo. Quem diz se entra ou sai é a coluna "tipo".',

origemId: 'Opcional. Id da conta fixa, parcelamento ou provisão que este lançamento pagou.',

competencia: 'Opcional. Mês a que o pagamento se refere, no formato 2027-01.',

idExterno: 'Preenchido pelo importador de extratos, para não repetir lançamentos.',

mesPrimeiraParcela: 'Formato ano-mês. Exemplo: 2027-01.',

mesPrevisto: 'Número do mês, de 1 a 12.',

reajusteAnualPct: 'Escreva 5 para 5% ao ano.',

alvo: 'texto = vale para descrições que contêm o termo; categoria = vale para a categoria inteira.',

termo: 'Trecho da descrição (ex.: netflix) ou nome da categoria.',

superfluo: 'sim = dá para cortar; nao = essencial.',

reducaoPct: 'Meta de corte, de 0 a 100.',

anoBase: 'Ano em que o valor informado é válido. O reajuste vale a partir do ano seguinte.',

updatedAt: 'Preenchido automaticamente. Não altere.',

deleted: 'VERDADEIRO = excluído. Para excluir, use o menu Controle Financeiro.',

revisao: 'Controle da sincronização. Não altere.'
};
/** Lista completa e ordenada das colunas de uma aba. */
function colunasDe_(nomeAba) {

return [{ nome: 'id', tipo: 'uuid' }].concat(DADOS[nomeAba], [

{ nome: 'updatedAt', tipo: 'instante' },

{ nome: 'deleted', tipo: 'booleano' },

{ nome: 'revisao', tipo: 'inteiro' }

]);
}
/** Posição (a partir de 0) de uma coluna. */
function posicao_(colunas, nome) {

return colunas.findIndex(function (c) { return c.nome === nome; });
}
// ---------------------------------------------------------------------------
// 2. PREPARAÇÃO DA PLANILHA E MENU
// ---------------------------------------------------------------------------
/** Execute esta função uma vez no editor do Apps Script. */
function prepararPlanilha() {

const trava = LockService.getScriptLock();

trava.waitLock(ESPERA_TRAVA_MS);

try {

const planilha = SpreadsheetApp.getActiveSpreadsheet();

planilha.setSpreadsheetLocale(LOCALIDADE);

planilha.setSpreadsheetTimeZone(FUSO_HORARIO);

migrar_(planilha);

NOMES_ABAS.forEach(function (nome) { prepararAba_(planilha, nome); });

preencherConfiguracoes_(planilha);

const props = PropertiesService.getScriptProperties();

if (!props.getProperty(PROP_TOKEN)) props.setProperty(PROP_TOKEN, novoToken_());

if (!props.getProperty(PROP_BANCO)) props.setProperty(PROP_BANCO, Utilities.getUuid());

props.setProperty(PROP_PLANILHA, planilha.getId());

SpreadsheetApp.flush();

console.log('Pronto! As 8 abas foram criadas. Volte à planilha e recarregue a página (F5): ' +

'o menu "Controle Financeiro" vai aparecer.');

} finally {

trava.releaseLock();

}
}
function prepararAba_(planilha, nome) {

const colunas = colunasDe_(nome);

const titulos = colunas.map(function (c) { return c.nome; });

let aba = planilha.getSheetByName(nome);

if (aba && aba.getLastRow() > 0) {

conferirCabecalho_(aba, nome, titulos); // aba já em uso: só confere, não mexe

return;

}

if (!aba) aba = planilha.insertSheet(nome, planilha.getNumSheets());

if (aba.getMaxColumns() < titulos.length) {

aba.insertColumnsAfter(aba.getMaxColumns(), titulos.length - aba.getMaxColumns());

}

const cabecalho = aba.getRange(1, 1, 1, titulos.length);

cabecalho.setNumberFormat('@').setValues([titulos]).setFontWeight('bold')

.setBackground('#1f4e5f').setFontColor('#ffffff');

aba.setFrozenRows(1);

const linhas = aba.getMaxRows() - 1;

colunas.forEach(function (coluna, i) {

const faixa = aba.getRange(2, i + 1, linhas, 1);

if (FORMATOS[coluna.tipo]) faixa.setNumberFormat(FORMATOS[coluna.tipo]);

if (coluna.tipo === 'opcao') {

faixa.setDataValidation(SpreadsheetApp.newDataValidation()

.requireValueInList(coluna.opcoes, true).setAllowInvalid(false).build());

}

if (NOTAS[coluna.nome]) aba.getRange(1, i + 1).setNote(NOTAS[coluna.nome]);

if (['id', 'updatedAt', 'deleted', 'revisao'].indexOf(coluna.nome) >= 0) faixa.setFontColor('#9e9e9e');

});

// Linhas excluídas aparecem riscadas.

const letra = aba.getRange(1, posicao_(colunas, 'deleted') + 1).getA1Notation().replace(/\d+/g, '');

aba.setConditionalFormatRules([

SpreadsheetApp.newConditionalFormatRule()

.whenFormulaSatisfied('=$' + letra + '2')

.setStrikethrough(true).setFontColor('#9e9e9e')

.setRanges([aba.getRange(2, 1, linhas, titulos.length)])

.build()

]);

aba.hideColumns(posicao_(colunas, 'revisao') + 1);
}
/** Planilhas de versões anteriores ganham as abas e colunas novas sem perder dados. */
function migrar_(planilha) {

const parcelas = planilha.getSheetByName('Parcelamentos');

if (parcelas && parcelas.getLastRow() > 0) {

const coluna = posicao_(colunasDe_('Parcelamentos'), 'cartaoId') + 1;

if (String(parcelas.getRange(1, coluna).getValue()) === 'updatedAt') {

parcelas.insertColumnBefore(coluna);

parcelas.getRange(1, coluna).setNumberFormat('@').setValues([['cartaoId']]);

parcelas.getRange(2, coluna, parcelas.getMaxRows() - 1, 1).setNumberFormat('@');

}

}

['Regras', 'Cartoes', 'Metas'].forEach(function (nome) {

if (!planilha.getSheetByName(nome)) prepararAba_(planilha, nome);

});
}
/** Cria as linhas de configuração que faltam, sem tocar nas existentes. */
function preencherConfiguracoes_(planilha) {

const tabela = lerTabela_(planilha, 'Configuracoes');

const pos = posicao_(tabela.colunas, 'chave');

const existentes = tabela.linhas.map(function (l) { return String(l.valores[pos]).trim(); });

Object.keys(CONFIGURACOES).forEach(function (chave) {

if (existentes.indexOf(chave) >= 0) return;

const cfg = CONFIGURACOES[chave];

// Data antiga de propósito: qualquer valor definido por você vence o inicial.

acrescentar_(tabela, {

id: cfg.id, chave: chave, valor: cfg.inicial, descricao: cfg.descricao,

updatedAt: '1970-01-01T00:00:00.000Z', deleted: false

}, '');

});

gravarTabela_(tabela, planilha.getSpreadsheetTimeZone());
}
function onOpen() {

SpreadsheetApp.getUi().createMenu('Controle Financeiro')

.addItem('Atualizar painel', 'atualizarPainel')

.addItem('Ligar lembretes na Agenda', 'ativarLembretes')

.addItem('Desligar lembretes', 'desativarLembretes')

.addSeparator()

.addItem('Mostrar chave secreta', 'mostrarToken')

.addItem('Testar sincronização', 'testarSincronizacao')

.addSeparator()

.addItem('Excluir linhas selecionadas', 'excluirLinhasSelecionadas')

.addSeparator()

.addItem('Trocar chave secreta', 'trocarToken')

.addToUi();
}
function novoToken_() {

return Utilities.getUuid().replace(/-/g, '');
}
function mostrarToken() {

const ui = SpreadsheetApp.getUi();

const token = PropertiesService.getScriptProperties().getProperty(PROP_TOKEN);

if (!token) {

ui.alert('Execute primeiro a função prepararPlanilha no Apps Script.');

return;

}

const html = HtmlService.createHtmlOutput(

'<p style="font-family:sans-serif">Copie para o app e não compartilhe com ninguém:</p>' +

'<input style="width:100%;font-size:16px" readonly onclick="this.select()" value="' + token + '">'

).setWidth(420).setHeight(120);

ui.showModalDialog(html, 'Chave secreta');
}
function trocarToken() {

const ui = SpreadsheetApp.getUi();

const resposta = ui.alert('Trocar chave secreta',

'O app vai parar de sincronizar até você colocar a chave nova nele. Continuar?', ui.ButtonSet.YES_NO);

if (resposta !== ui.Button.YES) return;

PropertiesService.getScriptProperties().setProperty(PROP_TOKEN, novoToken_());

mostrarToken();
}
/** Marca as linhas selecionadas como excluídas, para a exclusão chegar ao app. */
function excluirLinhasSelecionadas() {

const ui = SpreadsheetApp.getUi();

const aba = SpreadsheetApp.getActiveSheet();

const nome = aba.getName();

if (NOMES_ABAS.indexOf(nome) < 0 || nome === 'Configuracoes') {

ui.alert('Selecione linhas em Lancamentos, Recorrencias, Parcelamentos, Provisoes_Anuais, Regras, Cartoes ou Metas.');

return;

}

const faixa = aba.getActiveRange();

const primeira = Math.max(2, faixa.getRow());

const ultima = Math.min(faixa.getLastRow(), aba.getLastRow());

if (ultima < primeira) {

ui.alert('Nenhuma linha com dados foi selecionada.');

return;

}

migrar_(abrirPlanilha_());

const colunas = colunasDe_(nome);

for (let linha = primeira; linha <= ultima; linha++) {

aba.getRange(linha, posicao_(colunas, 'deleted') + 1).setValue(true);

}

marcarEditadas_(aba, nome, primeira, ultima);
}
/** Gatilho automático: roda quando você edita uma célula à mão. */
function onEdit(e) {

if (!e || !e.range) return;

const aba = e.range.getSheet();

const nome = aba.getName();

// Trocar o ano ou o cenário no painel refaz os números na hora.

if (nome === ABA_PAINEL) {

const celula = e.range.getA1Notation();

if (celula === 'B2' || celula === 'B3') atualizarPainelSemFalhar_(e.source || abrirPlanilha_());

return;

}

if (NOMES_ABAS.indexOf(nome) < 0) return;

if (nome === 'Parcelamentos') migrar_(e.source || abrirPlanilha_());

const colunas = colunasDe_(nome);

const colInicial = e.range.getColumn();

const colFinal = e.range.getLastColumn();

const colDeleted = posicao_(colunas, 'deleted') + 1;

const mexeuEmDados = colInicial <= DADOS[nome].length + 1 && colFinal >= 2;

const mexeuEmDeleted = colInicial <= colDeleted && colFinal >= colDeleted;

if (!mexeuEmDados && !mexeuEmDeleted) return;

const primeira = Math.max(2, e.range.getRow());

const ultima = Math.min(e.range.getLastRow(), aba.getLastRow());

if (ultima >= primeira) marcarEditadas_(aba, nome, primeira, ultima);
}
/**
 *
Atualiza updatedAt e apaga a revisão. A próxima sincronização vê a revisão
 *
vazia, valida a linha e a envia ao app.

*/
function marcarEditadas_(aba, nome, primeira, ultima) {

const colunas = colunasDe_(nome);

const total = ultima - primeira + 1;

const valores = aba.getRange(primeira, 1, total, colunas.length).getValues();

const agora = new Date().toISOString();

const pUpdated = posicao_(colunas, 'updatedAt');

const pRevisao = posicao_(colunas, 'revisao');

const novosUpdated = [];

const novasRevisoes = [];

valores.forEach(function (v) {

const vazia = !texto_(v[0]) && semDados_(v, nome);

novosUpdated.push([vazia ? '' : agora]);

novasRevisoes.push(['']);

});

aba.getRange(primeira, pUpdated + 1, total, 1).setNumberFormat('@').setValues(novosUpdated);

aba.getRange(primeira, pRevisao + 1, total, 1).setValues(novasRevisoes);
}
// ---------------------------------------------------------------------------
// LEMBRETES DE VENCIMENTO (Google Agenda)
// ---------------------------------------------------------------------------
// Faturas dos cartões e contas fixas dos próximos 90 dias, numa agenda própria,
// com aviso 3 dias antes e no dia. Só apaga eventos que ela mesma criou.
const NOME_AGENDA = 'Vencimentos (Finanças)';
const PROP_LEMBRETES = 'LEMBRETES';
const PROP_AGENDA = 'AGENDA_ASSINATURA';
const MARCA = 'financas';
const DIAS_LEMBRETES = 90;
/** Execute uma vez no editor: é aqui que o Google pede a permissão da Agenda. */
function ativarLembretes() {

const props = PropertiesService.getScriptProperties();

const trava = LockService.getScriptLock();

trava.waitLock(ESPERA_TRAVA_MS);

try {

agenda_();

props.setProperty(PROP_LEMBRETES, '1');

props.setProperty(PROP_AGENDA, '');

atualizarAgenda_(abrirPlanilha_());

} finally {

trava.releaseLock();

}

console.log('Lembretes ligados na agenda "' + NOME_AGENDA + '".');
}
function desativarLembretes() {

const props = PropertiesService.getScriptProperties();

props.setProperty(PROP_LEMBRETES, '');

props.setProperty(PROP_AGENDA, '');

apagarLembretes_(agenda_());
}
function agenda_() {

return CalendarApp.getCalendarsByName(NOME_AGENDA)[0] ||

CalendarApp.createCalendar(NOME_AGENDA, { timeZone: FUSO_HORARIO });
}
function apagarLembretes_(agenda) {

const agora = Date.now();

agenda.getEvents(new Date(agora - 86400000), new Date(agora + (DIAS_LEMBRETES + 2) * 86400000))

.forEach(function (e) { if (e.getTag(MARCA)) e.deleteEvent(); });
}
/** Refaz quando algo mudou ou quando o dia virou. Falha aqui não afeta a sincronização. */
function atualizarAgendaSemFalhar_(planilha, mudou) {

try {

const props = PropertiesService.getScriptProperties();

if (!props.getProperty(PROP_LEMBRETES)) return;

const hoje = Utilities.formatDate(new Date(), FUSO_HORARIO, 'yyyy-MM-dd');

if (mudou || String(props.getProperty(PROP_AGENDA)).indexOf(hoje) !== 0) atualizarAgenda_(planilha);

} catch (erro) {

console.error('Agenda não atualizada: ' + (erro.stack || erro));

}
}
function vencimentos_(dados, hoje) {

const limite = new Date(Date.parse(hoje + 'T12:00:00Z') + DIAS_LEMBRETES * 86400000).toISOString().slice(0, 10);

const nomes = {};

dados.cartoes.forEach(function (c) { nomes[c.id] = c.nome; });

const fixas = {};

dados.recorrencias.forEach(function (r) { fixas[r.id] = true; });

const lancados = {};

dados.lancamentos.forEach(function (l) {

if (l.origemId) lancados[l.origemId + '|' + (l.competencia || l.data.slice(0, 7))] = true;

});

const faturas = {};

const lista = [];

projetar_(dados, true, hoje).forEach(function (m) {

m.itens.forEach(function (i) {

if (i.tipo !== 'despesa' || i.data < hoje || i.data > limite) return;

if (i.cartaoId) {

const chave = i.cartaoId + '|' + i.data;

faturas[chave] = faturas[chave] || { data: i.data, nome: 'Fatura ' + nomes[i.cartaoId], centavos: 0 };

faturas[chave].centavos += i.centavos;

} else if (fixas[i.origemId] && !lancados[i.origemId + '|' + m.mes]) {

lista.push({ data: i.data, nome: i.descricao, centavos: i.centavos });

}

});

});

return lista.concat(Object.keys(faturas).map(function (k) { return faturas[k]; }))

.sort(function (a, b) { return (a.data + a.nome).localeCompare(b.data + b.nome); });
}
function atualizarAgenda_(planilha) {

const props = PropertiesService.getScriptProperties();

const hoje = Utilities.formatDate(new Date(), FUSO_HORARIO, 'yyyy-MM-dd');

const itens = vencimentos_(lerDadosDoPainel_(planilha), hoje);

const assinatura = hoje + resumo_(JSON.stringify(itens)).join(',');

if (props.getProperty(PROP_AGENDA) === assinatura) return;

const agenda = agenda_();

apagarLembretes_(agenda);

itens.forEach(function (i) {

const inicio = Utilities.parseDate(i.data + ' 09:00', FUSO_HORARIO, 'yyyy-MM-dd HH:mm');

const titulo = i.nome + ': R$ ' + (i.centavos / 100).toFixed(2).replace('.', ',');

const evento = agenda.createEvent(titulo, inicio, new Date(inicio.getTime() + 1800000));

evento.setTag(MARCA, '1');

evento.addPopupReminder(0);

evento.addPopupReminder(3 * 24 * 60);

});

props.setProperty(PROP_AGENDA, assinatura);
}
// ---------------------------------------------------------------------------
// 3. ENTRADAS DO WEB APP
// ---------------------------------------------------------------------------
/** GET: só informa que o serviço está no ar. Nunca devolve dados. */
function doGet() {

return responder_({ ok: true, servico: 'controle-financeiro', versaoApi: VERSAO_API });
}
/**
 *
POST: corpo em JSON, enviado pelo app como text/plain.
 *
{ token, acao: 'ping' | 'sincronizar', bancoId, cursor, alteracoes }
 *
O Apps Script sempre responde HTTP 200; o app deve olhar o campo "ok".

*/
function doPost(e) {

try {

let pedido;

try {

pedido = JSON.parse(e.postData.contents);

} catch (erro) {

throw falha_('pedido_invalido', 'O corpo do pedido não é um JSON válido.');

}

if (!ehObjeto_(pedido)) throw falha_('pedido_invalido', 'O corpo do pedido deve ser um objeto JSON.');

conferirToken_(pedido.token);

if (pedido.acao === 'ping') {

return responder_({

ok: true, versaoApi: VERSAO_API, bancoId: bancoId_(), horaServidor: new Date().toISOString()

});

}

if (pedido.acao === 'sincronizar') return responder_(sincronizar_(pedido));

throw falha_('acao_desconhecida', 'Ação desconhecida.');

} catch (erro) {

if (erro.codigo) return responder_({ ok: false, codigo: erro.codigo, mensagem: erro.message });

console.error(erro.stack || erro);

return responder_({ ok: false, codigo: 'erro_interno', mensagem: 'Erro interno. Veja Execuções no Apps Script.' });

}
}
function responder_(objeto) {

return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}
/** Erro previsto, com um código que o app sabe interpretar. */
function falha_(codigo, mensagem) {

const erro = new Error(mensagem);

erro.codigo = codigo;

return erro;
}
function conferirToken_(recebido) {

const correto = PropertiesService.getScriptProperties().getProperty(PROP_TOKEN);

if (!correto) throw falha_('nao_configurado', 'Execute prepararPlanilha no Apps Script.');

// Compara os resumos, para o tempo de resposta não dar pistas sobre a chave.

const a = resumo_(correto);

const b = resumo_(typeof recebido === 'string' ? recebido.trim() : '');

let diferenca = 0;

for (let i = 0; i < a.length; i++) diferenca |= a[i] ^ b[i];

if (diferenca !== 0) throw falha_('nao_autorizado', 'Chave secreta incorreta.');
}
function resumo_(valor) {

return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, valor, Utilities.Charset.UTF_8);
}
/** A planilha dona do script; o id guardado é a garantia para chamadas vindas do app. */
function abrirPlanilha_() {

return SpreadsheetApp.getActiveSpreadsheet() ||

SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty(PROP_PLANILHA));
}
function bancoId_() {

return PropertiesService.getScriptProperties().getProperty(PROP_BANCO);
}
// ---------------------------------------------------------------------------
// 4. SINCRONIZAÇÃO
// ---------------------------------------------------------------------------
function sincronizar_(pedido) {

const trava = LockService.getScriptLock();

if (!trava.tryLock(ESPERA_TRAVA_MS)) {

throw falha_('ocupado', 'Outra sincronização está em andamento. Tente de novo em instantes.');

}

try {

return sincronizarComTrava_(pedido);

} finally {

trava.releaseLock();

}
}
function sincronizarComTrava_(pedido) {

const enviados = conferirPedido_(pedido);

const planilha = abrirPlanilha_();

const fuso = planilha.getSpreadsheetTimeZone();

const props = PropertiesService.getScriptProperties();

migrar_(planilha);

const tabelas = {};

NOMES_ABAS.forEach(function (nome) { tabelas[nome] = lerTabela_(planilha, nome); });

// A revisão é um contador único da planilha: cada gravação recebe a próxima.

let revisao = Number(props.getProperty(PROP_REVISAO)) || 0;

NOMES_ABAS.forEach(function (nome) {

const p = posicao_(tabelas[nome].colunas, 'revisao');

tabelas[nome].linhas.forEach(function (l) { revisao = Math.max(revisao, numeroRevisao_(l.valores[p])); });

});

const revisaoInicial = revisao;

const proximaRevisao = function () { return ++revisao; };

// 1) Aceita o que foi digitado à mão na planilha.

const avisos = [];

NOMES_ABAS.forEach(function (nome) { normalizarTabela_(tabelas[nome], fuso, proximaRevisao, avisos); });

// 2) Aplica o que veio do app.

const resultados = [];

NOMES_ABAS.forEach(function (nome) {

enviados[nome].forEach(function (registro) {

resultados.push(aplicarRegistro_(tabelas[nome], registro, proximaRevisao));

});

});

// 3) Grava. O contador vai primeiro: se algo falhar, nenhuma revisão se repete.

if (revisao !== revisaoInicial || !props.getProperty(PROP_REVISAO)) {

props.setProperty(PROP_REVISAO, String(revisao));

}

NOMES_ABAS.forEach(function (nome) { gravarTabela_(tabelas[nome], fuso); });

SpreadsheetApp.flush();

// O painel acompanha o que mudou. Se ele falhar, a sincronização continua valendo.

if (revisao !== revisaoInicial || !planilha.getSheetByName(ABA_PAINEL)) atualizarPainelSemFalhar_(planilha);

atualizarAgendaSemFalhar_(planilha, revisao !== revisaoInicial);

// 4) Devolve o que mudou desde o último cursor do app.

let cursor = Number(pedido.cursor) || 0;

if (cursor < 0 || cursor > revisao) cursor = 0; // cursor estranho: reenvia tudo

const novidades = [];

NOMES_ABAS.forEach(function (nome) {

tabelas[nome].linhas.forEach(function (l) {

if (l.registro && l.revisao > cursor) novidades.push({ aba: nome, revisao: l.revisao, registro: l.registro });

});

});

novidades.sort(function (a, b) { return a.revisao - b.revisao; });

const pagina = novidades.slice(0, MAX_RETORNO);

const temMais = novidades.length > pagina.length;

const alteracoes = {};

NOMES_ABAS.forEach(function (nome) { alteracoes[nome] = []; });

pagina.forEach(function (n) { alteracoes[n.aba].push(n.registro); });

return {

ok: true,

versaoApi: VERSAO_API,

bancoId: bancoId_(),

horaServidor: new Date().toISOString(),

cursor: temMais ? pagina[pagina.length - 1].revisao : revisao,

temMais: temMais,

resultados: resultados,

alteracoes: alteracoes,

avisos: avisos

};
}
/** Confere a forma do pedido antes de ler ou gravar qualquer coisa. */
function conferirPedido_(pedido) {

if (pedido.bancoId && pedido.bancoId !== bancoId_()) {

throw falha_('banco_diferente', 'O app estava ligado a outra planilha.');

}

const alteracoes = pedido.alteracoes === undefined ? {} : pedido.alteracoes;

if (!ehObjeto_(alteracoes)) throw falha_('pedido_invalido', '"alteracoes" deve ser um objeto.');

Object.keys(alteracoes).forEach(function (nome) {

if (NOMES_ABAS.indexOf(nome) < 0) throw falha_('pedido_invalido', 'Aba desconhecida: ' + nome);

if (!Array.isArray(alteracoes[nome])) throw falha_('pedido_invalido', nome + ' deve ser uma lista.');

});

const enviados = {};

let total = 0;

NOMES_ABAS.forEach(function (nome) {

enviados[nome] = alteracoes[nome] || [];

total += enviados[nome].length;

});

if (total > MAX_ENVIO) throw falha_('lote_grande', 'Envie no máximo ' + MAX_ENVIO + ' registros por vez.');

return enviados;
}
/**
 *
Prepara as linhas lidas: dá id a linhas novas, separa linhas copiadas que
 *
ficaram com o mesmo id e numera as editadas à mão. Linhas com erro não vão
 *
para o app; viram avisos até serem corrigidas.

*/
function normalizarTabela_(tabela, fuso, proximaRevisao, avisos) {

const colunas = tabela.colunas;

const p = {

id: 0,

updatedAt: posicao_(colunas, 'updatedAt'),

deleted: posicao_(colunas, 'deleted'),

revisao: posicao_(colunas, 'revisao')

};

tabela.linhas.forEach(function (linha) {

const v = linha.valores;

let id = texto_(v[p.id]).toLowerCase();

let mudou = numeroRevisao_(v[p.revisao]) === 0;

if (tabela.nome === 'Configuracoes') {

const cfg = CONFIGURACOES[texto_(v[posicao_(colunas, 'chave')])];

if (cfg && id !== cfg.id) { id = cfg.id; mudou = true; }

}

if (!REGEX_UUID.test(id) || (tabela.porId[id] && tabela.nome !== 'Configuracoes')) {

id = Utilities.getUuid();

mudou = true;

}

if (tabela.porId[id]) {

avisos.push({ aba: tabela.nome, linha: linha.numero, mensagem: 'Configuração repetida; vale a primeira linha.' });

return;

}

tabela.porId[id] = linha;

// Conteúdo todo apagado, mas o id ficou: é uma exclusão.

const excluida = tabela.nome !== 'Configuracoes' &&

(lerBooleano_(v[p.deleted]) || semDados_(v, tabela.nome));

let registro;

try {

const bruto = {};

colunas.forEach(function (c, i) { bruto[c.nome] = v[i]; });

registro = converterRegistro_(tabela.nome, bruto, excluida, fuso);

} catch (erro) {

if (!erro.codigo) throw erro;

linha.id = id;

linha.updatedAt = lerInstante_(v[p.updatedAt]);

linha.erro = erro.message;

if (texto_(v[p.id]).toLowerCase() !== id) linha.celulas[p.id] = id;

avisos.push({ aba: tabela.nome, linha: linha.numero, mensagem: erro.message });

return;

}

const instante = lerInstante_(v[p.updatedAt]);

registro.id = id;

registro.updatedAt = instante || new Date().toISOString();

registro.deleted = excluida;

linha.registro = registro;

linha.revisao = mudou ? proximaRevisao() : numeroRevisao_(v[p.revisao]);

if (mudou) {

linha.celulas[p.id] = id;

linha.celulas[p.updatedAt] = registro.updatedAt;

linha.celulas[p.deleted] = excluida;

linha.celulas[p.revisao] = linha.revisao;

// Grava valores padrão (ex.: anoBase) sem tocar em células preenchidas.

DADOS[tabela.nome].forEach(function (c, i) {

if (vazio_(v[i + 1]) && !vazio_(registro[c.nome])) linha.celulas[i + 1] = registro[c.nome];

});

}

});
}
/**
 *
Aplica um registro do app. Resultados possíveis:
 *
aplicado   gravado na planilha
 *
duplicado  essa versão já estava lá (reenvio); nada muda
 *
conflito   a planilha tem versão mais recente, devolvida em "registro"
 *
erro       registro inválido; os outros do lote seguem normalmente

*/
function aplicarRegistro_(tabela, recebido, proximaRevisao) {

const resposta = { aba: tabela.nome, id: ehObjeto_(recebido) ? recebido.id : null };

try {

if (!ehObjeto_(recebido)) throw falha_('invalido', 'O registro deve ser um objeto.');

const id = texto_(recebido.id).toLowerCase();

if (!REGEX_UUID.test(id)) throw falha_('invalido', 'O id não é um UUID válido.');

let updatedAt = lerInstante_(recebido.updatedAt);

if (!updatedAt) throw falha_('invalido', 'updatedAt inválido.');

const existente = tabela.porId[id];

if (existente) {

const versaoAtual = existente.registro ? existente.registro.updatedAt : existente.updatedAt;

if (versaoAtual && updatedAt <= versaoAtual) {

if (!existente.registro) {

throw falha_('invalido', 'Corrija a linha ' + existente.numero + ' da planilha: ' + existente.erro);

}

resposta.resultado = updatedAt === versaoAtual ? 'duplicado' : 'conflito';

resposta.registro = existente.registro;

return resposta;

}

}

const excluido = recebido.deleted === true;

const base = {};

DADOS[tabela.nome].forEach(function (c) {

const faltaNaExclusao = excluido && vazio_(recebido[c.nome]) && existente && existente.registro;

base[c.nome] = faltaNaExclusao ? existente.registro[c.nome] : recebido[c.nome];

});

const registro = converterRegistro_(tabela.nome, base, excluido, FUSO_HORARIO);

if (tabela.nome === 'Configuracoes') {

if (excluido) throw falha_('invalido', 'Configurações não podem ser excluídas.');

if (CONFIGURACOES[registro.chave].id !== id) throw falha_('invalido', 'Id incorreto para esta configuração.');

}

// Celular com relógio adiantado não pode "ganhar" para sempre.

const agora = Date.now();

if (Date.parse(updatedAt) > agora + TOLERANCIA_RELOGIO_MS) updatedAt = new Date(agora).toISOString();

registro.id = id;

registro.updatedAt = updatedAt;

registro.deleted = excluido;

const revisao = proximaRevisao();

if (existente) {

existente.registro = registro;

existente.revisao = revisao;

existente.regravar = true;

} else {

acrescentar_(tabela, registro, revisao);

}

resposta.resultado = 'aplicado';

resposta.registro = registro;

} catch (erro) {

if (!erro.codigo) throw erro;

resposta.resultado = 'erro';

resposta.mensagem = erro.message;

}

return resposta;
}
// ---------------------------------------------------------------------------
// 5. LEITURA E GRAVAÇÃO DAS ABAS
// ---------------------------------------------------------------------------
function conferirCabecalho_(aba, nome, titulos) {

const atuais = aba.getMaxColumns() < titulos.length

? []

: aba.getRange(1, 1, 1, titulos.length).getValues()[0].map(texto_);

if (atuais.join('|') !== titulos.join('|')) {

throw falha_('cabecalho_alterado',

'O cabeçalho da aba ' + nome + ' foi alterado. A linha 1 deve ser: ' + titulos.join(', '));

}
}
function lerTabela_(planilha, nome) {

const aba = planilha.getSheetByName(nome);

if (!aba) throw falha_('aba_ausente', 'Falta a aba ' + nome + '. Execute prepararPlanilha.');

const colunas = colunasDe_(nome);

conferirCabecalho_(aba, nome, colunas.map(function (c) { return c.nome; }));

const tabela = { nome: nome, aba: aba, colunas: colunas, linhas: [], porId: {}, proximaLinha: 2 };

const ultima = aba.getLastRow();

if (ultima < 2) return tabela;

aba.getRange(2, 1, ultima - 1, colunas.length).getValues().forEach(function (valores, i) {

if (!texto_(valores[0]) && semDados_(valores, nome)) return; // linha em branco

tabela.linhas.push({ numero: i + 2, valores: valores, celulas: {} });

tabela.proximaLinha = i + 3;

});

return tabela;
}
/** Inclui um registro novo no fim da tabela (ainda só na memória). */
function acrescentar_(tabela, registro, revisao) {

const linha = {

numero: tabela.proximaLinha++, celulas: {}, registro: registro, revisao: revisao, regravar: true

};

tabela.linhas.push(linha);

tabela.porId[registro.id] = linha;
}
/** Grava só o que mudou, sem tocar em colunas extras que você criar à direita. */
function gravarTabela_(tabela, fuso) {

const aba = tabela.aba;

const colunas = tabela.colunas;

const faltam = tabela.proximaLinha - 1 - aba.getMaxRows();

if (faltam > 0) aba.insertRowsAfter(aba.getMaxRows(), faltam);

let bloco = [];

const descarregar = function () {

if (!bloco.length) return;

const faixa = aba.getRange(bloco[0].numero, 1, bloco.length, colunas.length);

// O formato vem antes, para o Sheets não converter textos em datas ou números.

faixa.setNumberFormats(bloco.map(function (l) {

return colunas.map(function (c) { return FORMATOS[tipoReal_(c, l.registro.chave)]; });

}));

faixa.setValues(bloco.map(function (l) {

return colunas.map(function (c) {

const valor = c.nome === 'revisao' ? l.revisao : l.registro[c.nome];

return paraCelula_(tipoReal_(c, l.registro.chave), valor, fuso);

});

}));

bloco = [];

};

tabela.linhas.forEach(function (linha) {

if (linha.regravar) {

if (bloco.length && linha.numero !== bloco[bloco.length - 1].numero + 1) descarregar();

bloco.push(linha);

return;

}

Object.keys(linha.celulas).forEach(function (indice) {

const i = Number(indice);

const tipo = tipoReal_(colunas[i], linha.registro && linha.registro.chave);

aba.getRange(linha.numero, i + 1)

.setNumberFormat(FORMATOS[tipo])

.setValue(paraCelula_(tipo, linha.celulas[i], fuso));

});

});

descarregar();
}
function paraCelula_(tipo, valor, fuso) {

if (vazio_(valor)) return '';

if (tipo === 'data') return Utilities.parseDate(valor, fuso, 'yyyy-MM-dd');

return valor;
}
/** Na aba Configuracoes, o tipo da coluna "valor" depende da chave. */
function tipoReal_(coluna, chave) {

if (coluna.tipo !== 'configuracao') return coluna.tipo;

return CONFIGURACOES[chave] ? CONFIGURACOES[chave].tipo : 'texto';
}
// ---------------------------------------------------------------------------
// 6. CONVERSÃO E VALIDAÇÃO
// ---------------------------------------------------------------------------
/** Devolve as colunas de dados já validadas. Em exclusões, campo ruim vira null. */
function converterRegistro_(nomeAba, bruto, excluido, fuso) {

const registro = {};

DADOS[nomeAba].forEach(function (coluna) {

let regra = coluna;

if (coluna.tipo === 'configuracao') {

const cfg = CONFIGURACOES[registro.chave];

if (!cfg) { registro[coluna.nome] = null; return; }

regra = { nome: coluna.nome, tipo: cfg.tipo, min: cfg.min, max: cfg.max, obrigatorio: true };

}

try {

registro[coluna.nome] = converterValor_(regra, bruto[coluna.nome], fuso);

} catch (erro) {

if (!excluido || !erro.codigo) throw erro;

registro[coluna.nome] = null;

}

});

if (!excluido && registro.dataInicio && registro.dataFim && registro.dataFim < registro.dataInicio) {

throw falha_('invalido', 'dataFim é anterior a dataInicio.');

}

return registro;
}
function converterValor_(regra, valor, fuso) {

if (vazio_(valor)) {

if (regra.padrao) return regra.padrao();

if (regra.obrigatorio) throw falha_('invalido', 'Preencha a coluna ' + regra.nome + '.');

return null;

}

const invalido = function (dica) {

return falha_('invalido', 'Valor inválido em ' + regra.nome + ': ' + dica);

};

switch (regra.tipo) {

case 'texto': {

// "=" ou "+" no início viraria fórmula na planilha (ex.: vindo de um extrato).

const limpo = texto_(valor).replace(/^[=+\s]+/, '').slice(0, 500);

if (!limpo && regra.obrigatorio) throw invalido('texto vazio.');

return limpo || null;

}

case 'opcao': {

const opcao = regra.opcoes.filter(function (o) {

return o.toLowerCase() === texto_(valor).toLowerCase();

})[0];

if (!opcao) throw invalido('use ' + regra.opcoes.join(' ou ') + '.');

return opcao;

}

case 'uuid': {

const id = texto_(valor).toLowerCase();

if (!REGEX_UUID.test(id)) throw invalido('id incorreto.');

return id;

}

case 'data': {

const data = lerData_(valor, fuso);

if (!data) throw invalido('use uma data como 31/01/2027.');

return data;

}

case 'mes': {

const mes = lerMes_(valor, fuso);

if (!mes) throw invalido('use ano-mês, como 2027-01.');

return mes;

}

case 'dinheiro':

case 'percentual':

case 'inteiro': {

let numero = lerNumero_(valor);

if (numero === null) throw invalido('não é um número.');

if (regra.tipo === 'inteiro' && !Number.isInteger(numero)) throw invalido('use um número inteiro.');

numero = Math.round((numero + Number.EPSILON) * 100) / 100;

if (regra.min !== undefined && numero < regra.min) throw invalido('o mínimo é ' + regra.min + '.');

if (regra.max !== undefined && numero > regra.max) throw invalido('o máximo é ' + regra.max + '.');

return numero;

}

}

throw new Error('Tipo desconhecido: ' + regra.tipo);
}
function anoAtual_() {

return Number(Utilities.formatDate(new Date(), FUSO_HORARIO, 'yyyy'));
}
function ehObjeto_(v) {

return v !== null && typeof v === 'object' && !Array.isArray(v);
}
function ehData_(v) {

return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime());
}
function vazio_(v) {

return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}
function texto_(v) {

return vazio_(v) ? '' : String(v).trim();
}
/** Verdadeiro se nenhuma coluna de dados da linha estiver preenchida. */
function semDados_(valores, nomeAba) {

return valores.slice(1, DADOS[nomeAba].length + 1).every(vazio_);
}
function lerBooleano_(v) {

return v === true || ['true', 'verdadeiro', 'sim'].indexOf(texto_(v).toLowerCase()) >= 0;
}
function numeroRevisao_(v) {

return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0;
}
/** Devolve o instante sempre no mesmo formato ISO em UTC, ou null. */
function lerInstante_(v) {

if (ehData_(v)) return v.toISOString();

const t = texto_(v);

if (!/^\d{4}-\d{2}-\d{2}T/.test(t)) return null;

const ms = Date.parse(t);

return isNaN(ms) ? null : new Date(ms).toISOString();
}
function lerData_(v, fuso) {

if (ehData_(v)) return Utilities.formatDate(v, fuso, 'yyyy-MM-dd');

const t = texto_(v);

let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);

if (!m) {

const br = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

if (!br) return null;

m = [null, br[3], ('0' + br[2]).slice(-2), ('0' + br[1]).slice(-2)];

}

const iso = m[1] + '-' + m[2] + '-' + m[3];

const d = new Date(iso + 'T00:00:00.000Z');

return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null; // recusa 31/02
}
function lerMes_(v, fuso) {

if (ehData_(v)) return Utilities.formatDate(v, fuso, 'yyyy-MM');

const t = texto_(v);

if (/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) return t;

const br = t.match(/^(0?[1-9]|1[0-2])\/(\d{4})$/);

return br ? br[2] + '-' + ('0' + br[1]).slice(-2) : null;
}
function lerNumero_(v) {

if (typeof v === 'number') return isFinite(v) ? v : null;

if (typeof v !== 'string') return null;

let t = v.replace(/R\$|%|\s/g, '');

if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');

else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');

return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
// ---------------------------------------------------------------------------
// 7. TESTE (menu Controle Financeiro > Testar sincronização)
// ---------------------------------------------------------------------------
/** Cria um lançamento de teste, confere as regras e remove a linha no final. */
function testarSincronizacao() {

const id = Utilities.getUuid();

const enviar = function (valor, updatedAt, deleted) {

const resposta = sincronizar_({

alteracoes: {

Lancamentos: [{

id: id, data: '2027-01-15', tipo: 'despesa', categoria: 'Teste', descricao: 'TESTE AUTOMÁTICO',

valor: valor, status: 'pago', updatedAt: updatedAt, deleted: deleted

}]

}

});

return resposta.resultados[0];

};

const conferir = function (nome, obtido, esperado) {

if (obtido !== esperado) throw new Error(nome + ': esperado "' + esperado + '", veio "' + obtido + '".');

};

let mensagem;

try {

const t1 = new Date(Date.now() - 3000).toISOString();

const t2 = new Date(Date.now() - 2000).toISOString();

const t3 = new Date(Date.now() - 1000).toISOString();

conferir('Criar', enviar(10.5, t2, false).resultado, 'aplicado');

const repetido = enviar(10.5, t2, false);

conferir('Reenviar', repetido.resultado, 'duplicado');

conferir('Data gravada', repetido.registro.data, '2027-01-15');

conferir('Valor gravado', repetido.registro.valor, 10.5);

conferir('Versão antiga', enviar(99, t1, false).resultado, 'conflito');

conferir('Excluir', enviar(10.5, t3, true).resultado, 'aplicado');

mensagem = 'Tudo certo! Criar, reenviar, resolver conflito e excluir funcionaram.';

} catch (erro) {

mensagem = 'O teste falhou: ' + erro.message;

} finally {

const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Lancamentos');

const ultima = aba ? aba.getLastRow() : 0;

if (ultima >= 2) {

const ids = aba.getRange(2, 1, ultima - 1, 1).getValues();

for (let i = ids.length - 1; i >= 0; i--) {

if (ids[i][0] === id) aba.deleteRow(i + 2);

}

}

}

atualizarPainelSemFalhar_(abrirPlanilha_());

SpreadsheetApp.getUi().alert(mensagem);
}
// ---------------------------------------------------------------------------
// 8. PAINEL (para analisar no computador)
// ---------------------------------------------------------------------------
// Estas abas são refeitas a cada atualização. Não digite nelas, exceto o ano e o
// cenário no Painel. O cálculo é o mesmo do app.
const ABA_PAINEL = 'Painel';
const ABA_MESES = 'Mes_a_Mes';
const ABA_DETALHE = 'Detalhe';
const NOMES_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const GRUPOS = ['fixo', 'parcela', 'provisao', 'avulso'];
const ROTULO_GRUPO = { fixo: 'Fixas', parcela: 'Parcelas', provisao: 'Anuais', avulso: 'Avulsas' };
const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
const MAX_CATEGORIAS = 10;
const CENARIOS = ['Sem reajuste', 'Com reajuste anual'];
const MOEDA = 'R$ #,##0.00;-R$ #,##0.00';
function atualizarPainel() {

const trava = LockService.getScriptLock();

trava.waitLock(ESPERA_TRAVA_MS);

try {

const planilha = abrirPlanilha_();

atualizarPainel_(planilha);

planilha.setActiveSheet(planilha.getSheetByName(ABA_PAINEL));

} finally {

trava.releaseLock();

}
}
function atualizarPainelSemFalhar_(planilha) {

try {

atualizarPainel_(planilha);

} catch (erro) {

console.error('Painel não atualizado: ' + (erro.stack || erro));

}
}
/** Registros válidos e não excluídos de uma aba. */
function registrosDe_(planilha, nome) {

const tabela = lerTabela_(planilha, nome);

const fuso = planilha.getSpreadsheetTimeZone();

const lista = [];

tabela.linhas.forEach(function (linha) {

const bruto = {};

tabela.colunas.forEach(function (c, i) { bruto[c.nome] = linha.valores[i]; });

if (lerBooleano_(bruto.deleted) || semDados_(linha.valores, nome)) return;

try {

const registro = converterRegistro_(nome, bruto, false, fuso);

registro.id = texto_(bruto.id).toLowerCase();

lista.push(registro);

} catch (erro) {

if (!erro.codigo) throw erro; // linha com erro de digitação fica de fora

}

});

return lista;
}
function lerDadosDoPainel_(planilha) {

migrar_(planilha); // lembretes e painel também podem ser o primeiro a ler a planilha antiga

const dados = {

lancamentos: registrosDe_(planilha, 'Lancamentos'),

recorrencias: registrosDe_(planilha, 'Recorrencias'),

parcelamentos: registrosDe_(planilha, 'Parcelamentos'),

cartoes: registrosDe_(planilha, 'Cartoes'),

provisoes: registrosDe_(planilha, 'Provisoes_Anuais'),

configuracao: {}

};

Object.keys(CONFIGURACOES).forEach(function (chave) {

dados.configuracao[chave] = CONFIGURACOES[chave].inicial;

});

registrosDe_(planilha, 'Configuracoes').forEach(function (r) { dados.configuracao[r.chave] = r.valor; });

return dados;
}
// --- Cálculo (igual ao motor do app; valores em centavos) -------------------
function centavos_(valor) {

return Math.round(valor * 100);
}
function somarMeses_(mes, quantidade) {

const total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + quantidade;

return Math.floor(total / 12) + '-' + ('0' + (total % 12 + 1)).slice(-2);
}
function ultimoDia_(mes) {

return new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
}
function rotuloMes_(mes) {

return NOMES_MESES[Number(mes.slice(5, 7)) - 1] + '/' + mes.slice(2, 4);
}
function ultimaParcela_(p) {

return somarMeses_(p.mesPrimeiraParcela, p.totalParcelas - 1);
}
function reajustar_(valor, pct, anoBase, ano, comReajuste) {

const anos = comReajuste ? Math.max(0, ano - anoBase) : 0;

return centavos_(valor * Math.pow(1 + pct / 100, anos));
}
function dataNoMes_(mes, dia) {

return mes + '-' + ('0' + Math.min(dia, ultimoDia_(mes))).slice(-2);
}
function vencimentoDaCompra_(data, c) {

const mes = data.slice(0, 7);

const fechou = Number(data.slice(8)) >= Math.min(c.diaFechamento, ultimoDia_(mes));

const fechamento = fechou ? somarMeses_(mes, 1) : mes;

return dataNoMes_(c.diaVencimento > c.diaFechamento ? fechamento : somarMeses_(fechamento, 1), c.diaVencimento);
}
function previstosDoMes_(dados, mes, comReajuste) {

const ano = Number(mes.slice(0, 4));

const fim = mes + '-' + ultimoDia_(mes);

const lista = [];

dados.recorrencias.forEach(function (r) {

const data = mes + '-' + ('0' + Math.min(r.diaVencimento, ultimoDia_(mes))).slice(-2);

if (data < r.dataInicio || (r.dataFim && data > r.dataFim)) return;

lista.push({ data: data, tipo: r.tipo, categoria: r.categoria, descricao: r.descricao, grupo: 'fixo',

centavos: reajustar_(r.valor, r.reajusteAnualPct, r.anoBase, ano, comReajuste), origemId: r.id });

});

dados.parcelamentos.forEach(function (p) {

if (mes < p.mesPrimeiraParcela || mes > ultimaParcela_(p)) return;

const cartao = (dados.cartoes || []).filter(function (c) { return c.id === p.cartaoId; })[0];

lista.push({ cartaoId: cartao ? cartao.id : null, data: cartao ? dataNoMes_(mes, cartao.diaVencimento) : fim, tipo: 'despesa', categoria: p.categoria, descricao: p.descricao, grupo: 'parcela',

centavos: centavos_(p.valorParcela), origemId: p.id });

});

dados.provisoes.forEach(function (p) {

if (p.mesPrevisto !== Number(mes.slice(5, 7)) || ano < p.anoBase) return;

lista.push({ data: fim, tipo: 'despesa', categoria: p.categoria, descricao: p.descricao, grupo: 'provisao',

centavos: reajustar_(p.valorEstimado, p.reajusteAnualPct, p.anoBase, ano, comReajuste), origemId: p.id });

});

return lista;
}
function projetar_(dados, comReajuste, hoje) {

const cfg = dados.configuracao;

const grupoDe = {};

dados.recorrencias.forEach(function (r) { grupoDe[r.id] = 'fixo'; });

dados.parcelamentos.forEach(function (p) { grupoDe[p.id] = 'parcela'; });

dados.provisoes.forEach(function (p) { grupoDe[p.id] = 'provisao'; });

const pagos = {};

const porMes = {};

const ajustes = {};

dados.lancamentos.forEach(function (l) {

if (l.origemId) pagos[l.origemId + '|' + (l.competencia || l.data.slice(0, 7))] = true;

// Ajuste de saldo corrige o saldo sem contar como receita nem despesa.

if (l.categoria === 'Ajuste de saldo') {

if (l.data < cfg.dataSaldoInicial) return;

const m = l.data.slice(0, 7);

ajustes[m] = (ajustes[m] || 0) + (l.tipo === 'receita' ? 1 : -1) * centavos_(l.valor);

return;

}

// Compra de cartão pesa no vencimento da fatura.

const cartao = l.tipo === 'despesa' && l.formaPagamento ?

(dados.cartoes || []).filter(function (c) { return c.nome === l.formaPagamento; })[0] : null;

const data = cartao ? vencimentoDaCompra_(l.data, cartao) : l.data;

const mes = data.slice(0, 7);

(porMes[mes] = porMes[mes] || []).push({ data: data, cartaoId: cartao ? cartao.id : null, tipo: l.tipo, categoria: l.categoria,

descricao: l.descricao || l.categoria, centavos: centavos_(l.valor),

grupo: (l.origemId && grupoDe[l.origemId]) || 'avulso' });

});

const inicio = [cfg.dataSaldoInicial.slice(0, 7), hoje.slice(0, 7)].concat(Object.keys(porMes)).sort()[0];

const fim = cfg.anoFinalProjecao + '-12';

let saldo = centavos_(cfg.saldoInicial);

const meses = [];

for (let mes = inicio; mes <= fim; mes = somarMeses_(mes, 1)) {

const itens = (porMes[mes] || []).concat(previstosDoMes_(dados, mes, comReajuste).filter(function (p) {

return !pagos[p.origemId + '|' + mes];

}));

const atual = { mes: mes, receitas: 0, despesas: 0, grupos: { fixo: 0, parcela: 0, provisao: 0, avulso: 0 },

categorias: {}, saldo: null, itens: itens };

itens.forEach(function (m) {

const conta = m.data >= cfg.dataSaldoInicial; // o anterior já está no saldo inicial

if (m.tipo === 'receita') {

atual.receitas += m.centavos;

if (conta) saldo += m.centavos;

} else {

atual.despesas += m.centavos;

atual.grupos[m.grupo] += m.centavos;

atual.categorias[m.categoria] = (atual.categorias[m.categoria] || 0) + m.centavos;

if (conta) saldo -= m.centavos;

}

});

saldo += ajustes[mes] || 0;

if (mes >= cfg.dataSaldoInicial.slice(0, 7)) atual.saldo = saldo;

meses.push(atual);

}

return meses;
}
function resumirAnos_(meses, anoInicial) {

const anos = [];

meses.forEach(function (m) {

const ano = Number(m.mes.slice(0, 4));

if (ano < anoInicial) return;

let a = anos[anos.length - 1];

if (!a || a.ano !== ano) anos.push(a = { ano: ano, receitas: 0, despesas: 0, saldoFinal: 0 });

a.receitas += m.receitas;

a.despesas += m.despesas;

if (m.saldo !== null) a.saldoFinal = m.saldo;

});

return anos;
}
// --- Escrita das abas -------------------------------------------------------
function abaLimpa_(planilha, nome, linhas, colunas) {

const aba = planilha.getSheetByName(nome) || planilha.insertSheet(nome, planilha.getNumSheets());

if (aba.getMaxRows() < linhas) aba.insertRowsAfter(aba.getMaxRows(), linhas - aba.getMaxRows());

if (aba.getMaxColumns() < colunas) aba.insertColumnsAfter(aba.getMaxColumns(), colunas - aba.getMaxColumns());

if (aba.getFilter()) aba.getFilter().remove();

aba.clear();

return aba;
}
/** Escreve um bloco: cabeçalho colorido e linhas. formatos tem um item por coluna. */
function bloco_(aba, linha, titulos, linhas, formatos) {

aba.getRange(linha, 1, 1, titulos.length).setValues([titulos])

.setFontWeight('bold').setBackground('#1f4e5f').setFontColor('#ffffff');

if (!linhas.length) return;

formatos.forEach(function (formato, i) {

aba.getRange(linha + 1, i + 1, linhas.length, 1).setNumberFormat(formato);

});

aba.getRange(linha + 1, 1, linhas.length, titulos.length).setValues(linhas);
}
function reais_(c) {

return c === null ? '' : c / 100;
}
function atualizarPainel_(planilha) {

migrar_(planilha);

const hoje = Utilities.formatDate(new Date(), FUSO_HORARIO, 'yyyy-MM-dd');

const dados = lerDadosDoPainel_(planilha);

const sem = projetar_(dados, false, hoje);

const com = projetar_(dados, true, hoje);

const anoInicial = Number(dados.configuracao.dataSaldoInicial.slice(0, 4));

const anosSem = resumirAnos_(sem, anoInicial);

const anosCom = resumirAnos_(com, anoInicial);

if (!anosSem.length) return;

const anterior = planilha.getSheetByName(ABA_PAINEL);

let ano = anterior ? Number(anterior.getRange('B2').getValue()) : 0;

if (!anosSem.some(function (a) { return a.ano === ano; })) ano = anosSem[0].ano;

const cenario = anterior && String(anterior.getRange('B3').getValue()) === CENARIOS[1] ? CENARIOS[1] : CENARIOS[0];

const meses = cenario === CENARIOS[1] ? com : sem;

escreverMeses_(planilha, meses, sem, com);

const regras = registrosDe_(planilha, 'Regras');

escreverDetalhe_(planilha, meses, regras);

escreverSuperfluos_(planilha, meses, regras, ano);

escreverPainel_(planilha, dados, meses, anosSem, anosCom, ano, cenario);
}
function escreverMeses_(planilha, meses, sem, com) {

const linhas = meses.map(function (m, i) {

return [rotuloMes_(m.mes), reais_(m.receitas), reais_(m.grupos.fixo), reais_(m.grupos.parcela),

reais_(m.grupos.provisao), reais_(m.grupos.avulso), reais_(m.despesas), reais_(m.receitas - m.despesas),

reais_(sem[i].saldo), reais_(com[i].saldo)];

});

const aba = abaLimpa_(planilha, ABA_MESES, linhas.length + 1, 10);

bloco_(aba, 1, ['Mês', 'Receitas', 'Fixas', 'Parcelas', 'Anuais', 'Avulsas', 'Despesas', 'Sobra',

'Saldo sem reajuste', 'Saldo com reajuste'], linhas, ['@'].concat(Array(9).fill(MOEDA)));

aba.setFrozenRows(1);

aba.setColumnWidths(1, 8, 110);

aba.setColumnWidths(9, 2, 150);
}
// --- Gastos supérfluos (mesma regra do app) ---------------------------------
const ABA_SUPERFLUOS = 'Superfluos';
const PADROES_GASTO = [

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
function chaveTexto_(texto) {

return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
}
function contemPalavra_(texto, termo) {

const t = chaveTexto_(termo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

return new RegExp('(^|[^a-z])' + t + '($|[^a-z])').test(texto);
}
/** Sua regra de texto (a mais longa), sua regra de categoria e, por fim, o palpite. */
function classificar_(descricao, categoria, regras) {

const texto = chaveTexto_(descricao);

const regra = regras.filter(function (r) {

return r.alvo === 'texto' && chaveTexto_(r.termo) && texto.indexOf(chaveTexto_(r.termo)) >= 0;

}).sort(function (a, b) {

return b.termo.length - a.termo.length || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));

})[0] || regras.filter(function (r) {

return r.alvo === 'categoria' && chaveTexto_(r.termo) === chaveTexto_(categoria);

})[0];

if (regra) {

const superfluo = regra.superfluo === 'sim';

return { superfluo: superfluo, reducaoPct: superfluo ? regra.reducaoPct : 0 };

}

const padrao = PADROES_GASTO.filter(function (p) {

return p.termos.some(function (t) { return contemPalavra_(texto, t); });

})[0];

return {

superfluo: padrao ? padrao.superfluo : CATEGORIAS_SUPERFLUAS.indexOf(chaveTexto_(categoria)) >= 0,

reducaoPct: 0

};
}
/** Os supérfluos do ano escolhido no Painel, do maior para o menor. */
function escreverSuperfluos_(planilha, meses, regras, ano) {

const grupos = {};

meses.forEach(function (m) {

if (Number(m.mes.slice(0, 4)) !== ano) return;

m.itens.forEach(function (i) {

if (i.tipo !== 'despesa') return;

const c = classificar_(i.descricao, i.categoria, regras);

if (!c.superfluo) return;

const chave = chaveTexto_(i.descricao);

const g = grupos[chave] || (grupos[chave] = {

descricao: i.descricao, categoria: i.categoria, vezes: 0, centavos: 0, reducaoPct: c.reducaoPct });

g.vezes++;

g.centavos += i.centavos;

});

});

const linhas = Object.keys(grupos).map(function (k) { return grupos[k]; })

.sort(function (a, b) { return b.centavos - a.centavos; })

.map(function (g) {

return [g.descricao, g.categoria, g.vezes, reais_(g.centavos), g.reducaoPct / 100,

reais_(Math.round(g.centavos * g.reducaoPct / 100))];

});

const aba = abaLimpa_(planilha, ABA_SUPERFLUOS, linhas.length + 3, 6);

aba.getRange(1, 1).setValue('Gastos supérfluos de ' + ano).setFontWeight('bold').setFontSize(14);

bloco_(aba, 3, ['Descrição', 'Categoria', 'Vezes', 'Total no ano', 'Meta de corte', 'Economia no ano'],

linhas, ['@', '@', '0', MOEDA, '0%', MOEDA]);

aba.setFrozenRows(3);

aba.setColumnWidths(1, 2, 220);

aba.setColumnWidths(3, 4, 120);
}
function escreverDetalhe_(planilha, meses, regras) {

const linhas = [];

meses.forEach(function (m) {

m.itens.slice().sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; })

.forEach(function (i) {

linhas.push([Number(m.mes.slice(0, 4)), rotuloMes_(m.mes), i.tipo === 'receita' ? 'Receita' : 'Despesa',

i.tipo === 'receita' ? 'Receitas' : ROTULO_GRUPO[i.grupo], i.categoria, i.descricao, reais_(i.centavos),

i.tipo === 'despesa' && classificar_(i.descricao, i.categoria, regras).superfluo ? 'Sim' : '']);

});

});

const aba = abaLimpa_(planilha, ABA_DETALHE, linhas.length + 1, 8);

bloco_(aba, 1, ['Ano', 'Mês', 'Tipo', 'Grupo', 'Categoria', 'Descrição', 'Valor', 'Supérfluo'], linhas,

['0', '@', '@', '@', '@', '@', MOEDA, '@']);

aba.setFrozenRows(1);

aba.setColumnWidths(5, 2, 180);

if (linhas.length) aba.getRange(1, 1, linhas.length + 1, 8).createFilter();
}
function escreverPainel_(planilha, dados, meses, anosSem, anosCom, ano, cenario) {

const doAno = meses.filter(function (m) { return Number(m.mes.slice(0, 4)) === ano; });

const somas = {};

doAno.forEach(function (m) {

Object.keys(m.categorias).forEach(function (c) { somas[c] = (somas[c] || 0) + m.categorias[c]; });

});

let categorias = Object.keys(somas).map(function (c) { return [c, somas[c]]; })

.sort(function (a, b) { return b[1] - a[1]; });

if (categorias.length > MAX_CATEGORIAS) {

const resto = categorias.slice(MAX_CATEGORIAS - 1).reduce(function (s, c) { return s + c[1]; }, 0);

categorias = categorias.slice(0, MAX_CATEGORIAS - 1).concat([['Demais', resto]]);

}

const total = categorias.reduce(function (s, c) { return s + c[1]; }, 0);

const mesAtual = Utilities.formatDate(new Date(), FUSO_HORARIO, 'yyyy-MM');

const parcelas = dados.parcelamentos.filter(function (p) { return ultimaParcela_(p) >= mesAtual; })

.sort(function (a, b) { return ultimaParcela_(a) < ultimaParcela_(b) ? -1 : 1; })

.map(function (p) {

let restantes = 0;

for (let i = 0; i < p.totalParcelas; i++) if (somarMeses_(p.mesPrimeiraParcela, i) >= mesAtual) restantes++;

return [p.descricao, p.valorParcela, restantes, rotuloMes_(ultimaParcela_(p)),

restantes * centavos_(p.valorParcela) / 100];

});

// Posições: os blocos de cima têm tamanho fixo para os gráficos não se perderem.

const linhaAnos = 6;

const linhaMeses = linhaAnos + anosSem.length + 2;

const linhaCategorias = linhaMeses + 12 + 2;

const linhaParcelas = linhaCategorias + MAX_CATEGORIAS + 2;

const aba = abaLimpa_(planilha, ABA_PAINEL, Math.max(linhaParcelas + parcelas.length + 1, 110), 14);

aba.getRange('A1').setValue('Painel financeiro').setFontSize(18).setFontWeight('bold');

aba.getRange('A2:A4').setValues([['Ano'], ['Cenário'], ['Atualizado em']]).setFontWeight('bold');

aba.getRange('B2').setValue(ano).setDataValidation(SpreadsheetApp.newDataValidation()

.requireValueInList(anosSem.map(function (a) { return String(a.ano); }), true).build());

aba.getRange('B3').setValue(cenario).setDataValidation(SpreadsheetApp.newDataValidation()

.requireValueInList(CENARIOS, true).build());

aba.getRange('B2:B3').setBackground('#fff2cc');

aba.getRange('B4').setNumberFormat('@')

.setValue(Utilities.formatDate(new Date(), FUSO_HORARIO, 'dd/MM/yyyy HH:mm'));

bloco_(aba, linhaAnos, ['Ano', 'Receitas', 'Despesas', 'Economia', 'Saldo sem reajuste', 'Saldo com reajuste'],

anosSem.map(function (a, i) {

const e = cenario === CENARIOS[1] ? anosCom[i] : a;

return [String(a.ano), reais_(e.receitas), reais_(e.despesas), reais_(e.receitas - e.despesas),

reais_(a.saldoFinal), reais_(anosCom[i].saldoFinal)];

}), ['@', MOEDA, MOEDA, MOEDA, MOEDA, MOEDA]);

bloco_(aba, linhaMeses, ['Mês de ' + ano, 'Receitas', 'Despesas', 'Fixas', 'Parcelas', 'Anuais', 'Avulsas'],

doAno.map(function (m) {

return [rotuloMes_(m.mes), reais_(m.receitas), reais_(m.despesas)]

.concat(GRUPOS.map(function (g) { return reais_(m.grupos[g]); }));

}), ['@'].concat(Array(6).fill(MOEDA)));

bloco_(aba, linhaCategorias, ['Categoria em ' + ano, 'Total', 'Parte'],

categorias.map(function (c) { return [c[0], reais_(c[1]), total ? c[1] / total : 0]; }), ['@', MOEDA, '0%']);

bloco_(aba, linhaParcelas, ['Parcelamento', 'Parcela', 'Faltam', 'Termina em', 'Ainda a pagar'],

parcelas, ['@', MOEDA, '0', '@', MOEDA]);

aba.setColumnWidth(1, 160);

aba.setColumnWidths(2, 6, 125);

aba.setFrozenRows(4);

// Os gráficos só são refeitos quando o tamanho dos dados muda ou quando faltam.

const assinatura = 'graficos-v1 ' + anosSem.length + ' ' + meses.length;

const marca = aba.getRange('A1');

if (marca.getNote() === assinatura && aba.getCharts().length === 5) return;

aba.getCharts().forEach(function (g) { aba.removeChart(g); });

criarGraficos_(planilha, aba, anosSem.length, meses.length, linhaAnos, linhaMeses, linhaCategorias);

marca.setNote(assinatura);
}
function criarGraficos_(planilha, aba, anos, totalMeses, linhaAnos, linhaMeses, linhaCategorias) {

const mesAMes = planilha.getSheetByName(ABA_MESES);

let linha = 1;

const inserir = function (tipo, faixas, titulo, opcoes) {

let g = aba.newChart().setChartType(tipo);

faixas.forEach(function (f) { g = g.addRange(f); });

g = g.setNumHeaders(1).setPosition(linha, 9, 0, 0)

.setOption('title', titulo).setOption('width', 760).setOption('height', 380);

Object.keys(opcoes).forEach(function (k) { g = g.setOption(k, opcoes[k]); });

aba.insertChart(g.build());

linha += 20;

};

inserir(Charts.ChartType.LINE,

[mesAMes.getRange(1, 1, totalMeses + 1, 1), mesAMes.getRange(1, 9, totalMeses + 1, 2)],

'Saldo acumulado mês a mês', { colors: CORES.slice(0, 2), legend: { position: 'bottom' } });

inserir(Charts.ChartType.COLUMN, [aba.getRange(linhaAnos, 1, anos + 1, 3)],

'Receitas x despesas por ano', { colors: CORES.slice(0, 2), legend: { position: 'bottom' } });

inserir(Charts.ChartType.COLUMN, [aba.getRange(linhaMeses, 1, 13, 3)],

'Receitas x despesas no ano escolhido', { colors: CORES.slice(0, 2), legend: { position: 'bottom' } });

inserir(Charts.ChartType.COLUMN,

[aba.getRange(linhaMeses, 1, 13, 1), aba.getRange(linhaMeses, 4, 13, 4)],

'Composição das despesas por mês', { colors: CORES.slice(0, 4), isStacked: true, legend: { position: 'bottom' } });

inserir(Charts.ChartType.PIE, [aba.getRange(linhaCategorias, 1, MAX_CATEGORIAS + 1, 2)],

'Gastos por categoria no ano escolhido', { pieHole: 0.5, legend: { position: 'right' } });
}
