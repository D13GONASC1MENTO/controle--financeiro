# Controle Financeiro

App pessoal (PWA) em Angular. Os dados ficam na sua conta do Firebase, com login do Google, e o app funciona sem internet depois do primeiro acesso.

| Comando                                                                                 | O que faz                                               |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `npm ci`                                                                                | Instala as dependências                                 |
| `npm run emuladores`                                                                    | Liga o login e o banco de mentira (precisa de Java 21+) |
| `npm start`                                                                             | Abre em http://localhost:4200, para desenvolver         |
| `npm test -- --watch=false`                                                             | Roda os testes                                          |
| `npm run build`                                                                         | Gera a versão final em `dist/`                          |
| `npx firebase-tools@latest deploy --only hosting,firestore:rules --project SEU-PROJETO` | Publica o app e as regras de acesso                     |

- `src/app/core`: modelos, Firebase, dados e motor de projeção
- `src/app/funcionalidades`: telas
- `firestore.rules`: quem pode ler e gravar

## Configurar o Firebase (uma vez)

1. No [console do Firebase](https://console.firebase.google.com), abra ou crie o projeto.
2. **Authentication > Sign-in method:** ative **Google**.
3. **Firestore Database:** crie o banco em modo de produção, na região `southamerica-east1` (São Paulo). A região não pode ser trocada depois.
4. **Configurações do projeto > Seus apps:** crie um app da Web e copie `apiKey`, `authDomain`, `projectId` e `appId` para `src/app/core/firebase/config.ts`.
5. Rode `npm run build` e o comando de publicar da tabela.

Os valores do passo 4 não são segredos. Quem protege os dados são o login e o `firestore.rules`, por isso publique as regras junto com o app.

Enquanto `config.ts` estiver vazio, `npm start` usa os emuladores.

## Dados

- Ficam em `usuarios/{uid}/{aba}/{id}`. Cada conta só enxerga o que é dela.
- Excluir só marca o registro, que vai para **Mais > Lixeira**.
- Se o mesmo registro for editado em dois aparelhos, vale a gravação que chegar por último ao servidor.
- **Sair** apaga a cópia local do aparelho; a conta continua com tudo.

## Vindo da versão com planilha

Abra o app novo no mesmo aparelho e endereço de antes, entre com o Google e toque em **Levar para a conta**. O banco antigo do aparelho não é apagado. Em outro aparelho ou endereço, use **Exportar backup** na versão antiga e **Restaurar** na nova.

## Exportar planilha

**Configurações > Exportar planilha** gera um `.xlsx` com as abas de dados, `Mes_a_Mes`, `Detalhe`, `Superfluos` e `Painel` com gráficos. É uma cópia do momento: alterar o arquivo não altera o app.

## Outras telas

- **Alertas:** quanto dá para gastar, o que subiu em relação à média dos 3 meses anteriores, tarifas e juros, supérfluos e meta de corte. As marcações valem para qualquer descrição que contenha o termo.
- **Mais > Cartões:** a compra cuja forma de pagamento é o cartão pesa no vencimento da fatura. Parcelas podem ser ligadas a um cartão.
- **Mais > Conferir saldo** cria um lançamento "Ajuste de saldo", fora das receitas e despesas.
