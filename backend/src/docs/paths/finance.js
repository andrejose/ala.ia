import { createAccountSchema, listAccountsQuery, updateAccountSchema } from "../../schemas/accounts.schemas.js";
import { createCategorySchema, listCategoriesQuery, updateCategorySchema } from "../../schemas/categories.schemas.js";
import { budgetParams, upsertBudgetSchema } from "../../schemas/budgets.schemas.js";
import {
  exportQueryFields,
  MAX_BULK,
  MAX_EXPORT,
  recategorizeSchema,
  searchQueryFields,
} from "../../schemas/transactionSearch.schemas.js";
import {
  createRecurrenceSchema,
  deleteRecurrenceQuery,
  updateRecurrenceSchema,
} from "../../schemas/recurrences.schemas.js";
import { commitImportSchema, MAX_IMPORT_FILE, MAX_IMPORT_ROWS, previewQuery } from "../../schemas/imports.schemas.js";
import {
  byCategoryFields,
  MAX_SERIES_MONTHS,
  monthlyQueryFields,
  reportSummaryFields,
  summaryQuery,
} from "../../schemas/reports.schemas.js";
import {
  createTransactionSchema,
  listTransactionsQuery,
  updateTransactionSchema,
} from "../../schemas/transactions.schemas.js";
import {
  badRequest,
  error,
  householdIdParam,
  idParam,
  json,
  jsonBody,
  noContent,
  notFound,
  queryParams,
  ref,
  unauthorized,
} from "../helpers.js";

const invalidReference = error(
  "Conta ou categoria inexistente, de outro household ou de tipo incompatível.",
  "INVALID_REFERENCE",
  "Referência inválida: verifique se os ids informados existem, pertencem ao mesmo household e são do tipo correto."
);

// CRUD padrão de um recurso do household: lista, cria, detalha, edita e exclui
function crud({ path, tag, schema, singular, create, update, listQuery, listResponse, extra = {} }) {
  const collection = `/households/{householdId}/${path}`;
  const item = `${collection}/{id}`;

  return {
    [collection]: {
      parameters: [householdIdParam],
      get: {
        tags: [tag],
        summary: `Lista ${extra.plural ?? path}`,
        ...(extra.listDescription && { description: extra.listDescription }),
        parameters: listQuery ? queryParams(listQuery) : [],
        responses: {
          200: listResponse ?? json("Lista.", { type: "array", items: ref(schema) }),
          400: badRequest,
          401: unauthorized,
          404: notFound,
        },
      },
      post: {
        tags: [tag],
        summary: `Cria ${singular}`,
        ...(extra.createDescription && { description: extra.createDescription }),
        requestBody: jsonBody(create),
        responses: {
          201: json("Criado.", ref(schema)),
          400: badRequest,
          401: unauthorized,
          404: notFound,
          ...extra.createErrors,
        },
      },
    },
    [item]: {
      parameters: [householdIdParam, idParam(singular)],
      get: {
        tags: [tag],
        summary: `Detalha ${singular}`,
        responses: { 200: json("Encontrado.", ref(schema)), 400: badRequest, 401: unauthorized, 404: notFound },
      },
      patch: {
        tags: [tag],
        summary: `Edita ${singular}`,
        ...(extra.updateDescription && { description: extra.updateDescription }),
        requestBody: jsonBody(update),
        responses: {
          200: json("Atualizado.", ref(schema)),
          400: badRequest,
          401: unauthorized,
          404: notFound,
          ...extra.updateErrors,
        },
      },
      delete: {
        tags: [tag],
        summary: `Exclui ${singular}`,
        responses: {
          204: noContent("Excluído."),
          400: badRequest,
          401: unauthorized,
          404: notFound,
          ...extra.deleteErrors,
        },
      },
    },
  };
}

export const financePaths = {
  ...crud({
    path: "accounts",
    tag: "Contas",
    schema: "Account",
    singular: "uma conta",
    create: createAccountSchema,
    update: updateAccountSchema,
    listQuery: listAccountsQuery,
    extra: {
      plural: "as contas com o saldo atual",
      listDescription: "O saldo atual considera apenas lançamentos pagos (com payment_date).",
      updateDescription: 'Para arquivar uma conta, envie `{ "is_active": false }`.',
      deleteErrors: {
        409: error(
          "A conta tem lançamentos.",
          "RESOURCE_IN_USE",
          'A conta tem lançamentos e não pode ser excluída. Arquive-a com PATCH { "is_active": false }.'
        ),
      },
    },
  }),

  ...crud({
    path: "categories",
    tag: "Categorias",
    schema: "Category",
    singular: "uma categoria",
    create: createCategorySchema,
    update: updateCategorySchema,
    listQuery: listCategoriesQuery,
    extra: {
      plural: "as categorias",
      listDescription: "Inclui as categorias arquivadas (`is_active: false`); filtre com `?is_active=true`.",
      updateDescription: 'Para arquivar uma categoria (ela sai das listas, mas o histórico continua), envie `{ "is_active": false }`.',
      createErrors: {
        409: error("Já existe categoria com esse nome e tipo.", "CONFLICT", "Já existe uma categoria com esse nome e tipo neste household."),
      },
      updateErrors: {
        409: error("Nome duplicado, ou mudança de tipo de categoria com lançamentos.", "RESOURCE_IN_USE", 'A categoria tem lançamentos: não pode ser excluída nem mudar de tipo. Para tirá-la das listas, arquive-a com PATCH { "is_active": false }.'),
      },
      deleteErrors: {
        409: error("A categoria tem lançamentos.", "RESOURCE_IN_USE", 'A categoria tem lançamentos: não pode ser excluída nem mudar de tipo. Para tirá-la das listas, arquive-a com PATCH { "is_active": false }.'),
      },
    },
  }),

  ...crud({
    path: "transactions",
    tag: "Lançamentos",
    schema: "Transaction",
    singular: "um lançamento",
    create: createTransactionSchema,
    update: updateTransactionSchema,
    listQuery: listTransactionsQuery,
    listResponse: json("Lançamentos paginados, do vencimento mais recente para o mais antigo.", ref("TransactionList")),
    extra: {
      plural: "os lançamentos",
      createDescription:
        "- **income / expense:** exigem `category_id` do mesmo tipo; sem `destination_account_id`.\n" +
        "- **transfer:** exige `destination_account_id` diferente de `account_id`; sem categoria.\n" +
        "- Sem `payment_date` o lançamento fica **pendente** e não entra no saldo.\n" +
        "- O autor (`user_id`) é sempre o usuário logado.",
      createErrors: { 400: { ...invalidReference, description: "Dados inválidos ou referência inválida (INVALID_REFERENCE)." } },
      updateDescription:
        "As regras de tipo valem sobre o lançamento resultante. Ex.: para virar transferência, envie " +
        '`{ "type": "transfer", "destination_account_id": "...", "category_id": null }`. ' +
        "Para marcar como pago, envie `payment_date`.",
    },
  }),

  "/households/{householdId}/reports/summary": {
    parameters: [householdIdParam],
    get: {
      tags: ["Relatórios"],
      summary: "Resumo do mês ou de um período",
      description:
        "Receitas, despesas e resultado, separando pagos e pendentes, de um mês (`month`) ou de um período " +
        "(`from` e `to`, datas inclusive, até " + MAX_SERIES_MONTHS + " meses). Sem nada, o mês atual. Vale a data " +
        "de vencimento (`due_date`). Transferências não entram.",
      parameters: queryParams(reportSummaryFields),
      responses: { 200: json("Resumo.", ref("ReportSummary")), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/reports/by-category": {
    parameters: [householdIdParam],
    get: {
      tags: ["Relatórios"],
      summary: "Total por categoria no mês ou num período",
      description:
        "Ordenado do maior para o menor total, de um mês (`month`) ou de um período (`from` e `to`, datas " +
        "inclusive). Vale a data de vencimento (`due_date`).",
      parameters: queryParams(byCategoryFields),
      responses: { 200: json("Totais por categoria.", ref("ReportByCategory")), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/reports/monthly": {
    parameters: [householdIdParam],
    get: {
      tags: ["Relatórios"],
      summary: "Resumo mês a mês",
      description:
        "O resumo de cada mês do intervalo, do mais antigo para o mais recente, inclusive os meses sem " +
        `lançamentos (zerados). Padrão: os últimos 6 meses. No máximo ${MAX_SERIES_MONTHS} meses. ` +
        "Com datas (`from` e `to` em YYYY-MM-DD), traz os meses que o período cobre, com o primeiro e o último " +
        "cortados nas datas do período.",
      parameters: queryParams(monthlyQueryFields),
      responses: { 200: json("Meses do intervalo.", ref("ReportMonthly")), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/imports/preview": {
    parameters: [householdIdParam],
    post: {
      tags: ["Importação"],
      summary: "Lê um extrato e mostra a prévia",
      description:
        "Envie o arquivo do extrato **cru no corpo** (ex.: `Content-Type: text/csv`), como veio do banco, " +
        `até ${MAX_IMPORT_FILE}. Aceita o CSV do extrato do Banco do Brasil e do Santander e o CSV da fatura do ` +
        "cartão Nubank, os PDFs do Banco do Brasil, do Santander (incluindo o extrato consolidado mensal) e do Nubank, e OFX; o banco é reconhecido pelo conteúdo. Nada é gravado: a resposta traz cada linha com o " +
        "tipo, a categoria sugerida (pelas categorias já usadas em descrições parecidas) e o status: " +
        "`new`, `imported` (já importada nesta conta) ou `similar` (mesma data e valor de um lançamento que já " +
        "está na conta). O arquivo é lido em memória e descartado.",
      parameters: queryParams(previewQuery),
      requestBody: {
        required: true,
        content: { "text/csv": { schema: { type: "string", format: "binary" } } },
      },
      responses: {
        200: json("Prévia da importação.", ref("ImportPreview")),
        400: error(
          "Arquivo vazio, formato não reconhecido ou linha em formato inesperado.",
          "UNSUPPORTED_FORMAT",
          "Não reconheci este arquivo. Por enquanto, a importação aceita: ..."
        ),
        401: unauthorized,
        404: notFound,
        413: error("Arquivo grande demais.", "PAYLOAD_TOO_LARGE", "O arquivo ou os dados enviados são grandes demais."),
      },
    },
  },

  "/households/{householdId}/imports": {
    parameters: [householdIdParam],
    post: {
      tags: ["Importação"],
      summary: "Grava as linhas escolhidas da prévia",
      description:
        `Até ${MAX_IMPORT_ROWS} linhas por vez, gravadas como lançamentos pagos na data do extrato, num único ` +
        "insert: ou entram todas, ou nenhuma. Linha já importada na conta (mesmo `import_hash`) é ignorada e " +
        "contada em `skipped`, então reenviar a mesma importação não duplica nada.",
      requestBody: jsonBody(commitImportSchema),
      responses: {
        201: json("Resultado da importação.", ref("ImportResult")),
        400: badRequest,
        401: unauthorized,
        404: notFound,
      },
    },
  },

  "/households/{householdId}/recurrences": {
    parameters: [householdIdParam],
    get: {
      tags: ["Recorrentes"],
      summary: "Lista as recorrências",
      description: "As ativas primeiro, em ordem de descrição.",
      responses: {
        200: json("Lista.", { type: "array", items: ref("Recurrence") }),
        401: unauthorized,
        404: notFound,
      },
    },
    post: {
      tags: ["Recorrentes"],
      summary: "Cria uma recorrência",
      description:
        "Cria a regra e já gera os lançamentos dos meses que faltam, do primeiro mês até o fim do mês seguinte. " +
        "Sem débito automático, cada mês entra pendente; com débito automático, entra pago, mas só quando o dia " +
        "chega. Com `occurrences`, as descrições ganham o número da parcela, como \"Geladeira (2/10)\". " +
        "As regras de tipo são as mesmas dos lançamentos.",
      requestBody: jsonBody(createRecurrenceSchema),
      responses: {
        201: json("Criada.", ref("RecurrenceWithGenerated")),
        400: badRequest,
        401: unauthorized,
        404: notFound,
      },
    },
  },

  "/households/{householdId}/recurrences/materialize": {
    parameters: [householdIdParam],
    post: {
      tags: ["Recorrentes"],
      summary: "Gera os lançamentos que faltam",
      description:
        "Gera, para todas as recorrências ativas, os meses que ainda não foram gerados, até o fim do mês seguinte. " +
        "Pode ser chamada quantas vezes for preciso: cada mês é gerado uma vez só, e um mês cujo lançamento foi " +
        "excluído não volta. O app chama ao abrir.",
      responses: {
        200: json("Quantos lançamentos foram criados.", {
          type: "object",
          properties: { generated: { type: "integer", example: 3 } },
        }),
        401: unauthorized,
        404: notFound,
      },
    },
  },

  "/households/{householdId}/recurrences/{id}": {
    parameters: [householdIdParam, idParam("da recorrência")],
    get: {
      tags: ["Recorrentes"],
      summary: "Detalha uma recorrência",
      responses: { 200: json("Recorrência.", ref("Recurrence")), 400: badRequest, 401: unauthorized, 404: notFound },
    },
    patch: {
      tags: ["Recorrentes"],
      summary: "Edita, pausa ou reativa uma recorrência",
      description:
        "Mudar valor, dia, conta, categoria ou descrição refaz os lançamentos futuros ainda pendentes; os pagos e " +
        "os atrasados ficam como estão. `is_active: false` pausa e tira os pendentes futuros; reativar volta a " +
        "gerar a partir do mês atual, sem preencher os meses pausados.",
      requestBody: jsonBody(updateRecurrenceSchema),
      responses: {
        200: json("Atualizada.", ref("RecurrenceWithGenerated")),
        400: badRequest,
        401: unauthorized,
        404: notFound,
      },
    },
    delete: {
      tags: ["Recorrentes"],
      summary: "Exclui uma recorrência",
      description:
        "Os lançamentos já gerados continuam, sem o vínculo. Por padrão, os futuros ainda pendentes saem junto " +
        "(`remove_pending=false` para mantê-los).",
      parameters: queryParams(deleteRecurrenceQuery),
      responses: { 204: noContent("Excluída."), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/budgets": {
    parameters: [householdIdParam],
    get: {
      tags: ["Orçamento"],
      summary: "Orçamento do mês",
      description:
        "Cada categoria com limite, com o quanto já foi gasto no mês. A conta é a mesma do relatório por " +
        "categoria: mês do vencimento, pendentes incluídos, transferências fora. O limite vale para todo mês.",
      parameters: queryParams(summaryQuery),
      responses: { 200: json("Orçamento do mês.", ref("BudgetList")), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/budgets/{categoryId}": {
    parameters: [
      householdIdParam,
      { name: "categoryId", in: "path", required: true, description: "Id da categoria de despesa", schema: { type: "string", format: "uuid" } },
    ],
    put: {
      tags: ["Orçamento"],
      summary: "Define ou troca o limite de uma categoria",
      description: "Só categorias de despesa. Se a categoria já tem limite, ele é trocado.",
      requestBody: jsonBody(upsertBudgetSchema),
      responses: {
        200: json("Limite salvo.", {
          type: "object",
          properties: {
            category_id: { type: "string", format: "uuid" },
            amount: { type: "number", example: 800 },
            updated_at: { type: "string", format: "date-time" },
          },
        }),
        400: invalidReference,
        401: unauthorized,
        404: notFound,
      },
    },
    delete: {
      tags: ["Orçamento"],
      summary: "Tira o limite de uma categoria",
      responses: { 204: noContent("Limite removido."), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/transactions/search": {
    parameters: [householdIdParam],
    get: {
      tags: ["Lançamentos"],
      summary: "Busca lançamentos com filtros e ordenação (tabela)",
      description:
        "Todos os filtros são opcionais e se somam. Listas vão separadas por vírgula. A busca na descrição não " +
        "diferencia maiúsculas nem acentos. Traz os nomes da conta, da conta de destino e da categoria, a situação " +
        "e os totais de tudo o que passou no filtro (não só da página).",
      parameters: queryParams(searchQueryFields),
      responses: { 200: json("Página da busca, com os totais do filtro.", ref("TransactionSearch")), 400: badRequest, 401: unauthorized, 404: notFound },
    },
  },

  "/households/{householdId}/transactions/export": {
    parameters: [householdIdParam],
    get: {
      tags: ["Lançamentos"],
      summary: "Exporta em CSV os lançamentos do filtro",
      description:
        `Mesmos filtros e ordenação da busca, até ${MAX_EXPORT} linhas. Formato do Excel em português: separador ` +
        "`;`, vírgula decimal, datas DD/MM/AAAA e BOM. Despesas saem com valor negativo.",
      parameters: queryParams(exportQueryFields),
      responses: {
        200: { description: "Arquivo CSV.", content: { "text/csv": { schema: { type: "string" } } } },
        400: badRequest,
        401: unauthorized,
        404: notFound,
      },
    },
  },

  "/households/{householdId}/transactions/recategorize": {
    parameters: [householdIdParam],
    post: {
      tags: ["Lançamentos"],
      summary: "Troca a categoria de vários lançamentos",
      description:
        `Pelos ids (até ${MAX_BULK}) ou por um filtro (os mesmos campos da busca). Só muda os lançamentos do ` +
        "mesmo tipo da categoria; transferências e os de outro tipo ficam como estão e entram em `skipped`.",
      requestBody: jsonBody(recategorizeSchema),
      responses: {
        200: json("Quantos mudaram e quantos ficaram de fora.", {
          type: "object",
          properties: { updated: { type: "integer", example: 112 }, skipped: { type: "integer", example: 0 } },
        }),
        400: badRequest,
        401: unauthorized,
        404: error("Categoria inexistente ou de outro household.", "NOT_FOUND", "Categoria não encontrada."),
      },
    },
  },
};
