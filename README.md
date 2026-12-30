# Controle Financeiro

App pessoal (PWA) em Angular, com dados no celular e sincronização com o Google Sheets.

| Comando                                                                 | O que faz                                       |
| ----------------------------------------------------------------------- | ----------------------------------------------- |
| `npm ci`                                                                | Instala as dependências                         |
| `npm start`                                                             | Abre em http://localhost:4200, para desenvolver |
| `npm test -- --watch=false`                                             | Roda os testes                                  |
| `npm run build`                                                         | Gera a versão final em `dist/`                  |
| `npx firebase-tools@latest deploy --only hosting --project SEU-PROJETO` | Publica a versão final                          |

- `src/app/core`: modelos, banco local, sincronização e motor de projeção
- `src/app/funcionalidades`: telas
- `apps-script/Codigo.gs`: cópia do código que roda na planilha

Nunca escreva a chave secreta em arquivos deste projeto. Ela fica só no celular.

## Alertas e supérfluos

- Tela **Alertas**: quanto dá para gastar, o que subiu em relação à média dos 3 meses anteriores, tarifas e juros, supérfluos e meta de corte.
- As marcações ficam na aba **Regras** (criada sozinha pelo Apps Script) e valem para qualquer descrição que contenha o termo.
- A aba **Superfluos** da planilha segue o ano escolhido no Painel.
- Depois de atualizar o app, publique a versão nova do Apps Script; até lá as marcações ficam só no celular.

## Do Plano de Vida

- **Mais > Cartões:** a compra cuja forma de pagamento é o cartão pesa no vencimento da fatura. Parcelas podem ser ligadas a um cartão.
- **Mais > Metas**, **Calculadoras** e **Lixeira**.
- A planilha ganha as abas `Cartoes` e `Metas` e a coluna `cartaoId` em `Parcelamentos`, sozinha, na primeira sincronização com o Apps Script novo.

## Saldo e lembretes

- **Mais > Conferir saldo** cria um lançamento "Ajuste de saldo", fora das receitas e despesas.
- Lembretes: no editor do Apps Script, execute `ativarLembretes` e autorize o Google Agenda **antes** de publicar a nova versão. São atualizados quando o app sincroniza.
