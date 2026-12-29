import { normalize, parseBrlAmount, parseDate, ParseError } from "../text.js";

// Santander — "Extrato Consolidado Inteligente", o PDF mensal da conta. Traz
// várias seções (resumo, conta corrente, comprovantes, investimentos,
// poupança); só a movimentação da conta corrente entra:
//   Data   Descrição                  Nº Documento   Movimento   Saldo
//          SALDO EM 31/12                                         1.000,00
//   02/01  PIX ENVIADO                -                240,00-
//          Academia Exemplo                                                <- detalhe
//          REMUNERACAO APLICACAO      -                  0,02      760,02
//          SALDO EM 31/01                                        5.609,79
//
// A data só aparece no primeiro lançamento do dia, saídas têm o "-" no fim e a
// tabela continua nas páginas seguintes, com rodapé e cabeçalho no meio. O ano
// vem do título ("janeiro/2026").
//
// O saldo impresso confere a leitura: se a soma dos lançamentos não bater com
// ele, o arquivo é recusado, em vez de importar com algo faltando.

const DAY = /^(\d{2})\/(\d{2})$/;
const MONEY = /^\d{1,3}(?:\.\d{3})*,\d{2}-?$/;
const BALANCE = /^saldo em \d{2}\/\d{2}$/;
const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// Início de cada coluna (x)
const DESCRIPTION_X = 60;
const DOCUMENT_X = 290;
const AMOUNT_X = 400;
const BALANCE_X = 500;

// "240,00-" -> -24000. Em centavos, para a conferência não acumular arredondamento
function toCents(text) {
  const value = parseBrlAmount(text.replace(/-$/, ""));
  if (value === null) return null;
  return Math.round(value * 100) * (text.endsWith("-") ? -1 : 1);
}

function referenceMonth(lines) {
  for (const line of lines) {
    const match = /^([a-z]+)\/(\d{4})$/.exec(normalize(line.text));
    const month = match ? MONTHS.indexOf(match[1]) + 1 : 0;
    if (month > 0) return { month, year: Number(match[2]) };
  }
  return null;
}

const between = (line, from, to) => line.cells.filter((c) => c.x >= from && c.x < to);
const textOf = (cells) => cells.map((c) => c.text).join(" ");
const moneyIn = (line, from, to) => between(line, from, to).find((c) => MONEY.test(c.text))?.text;

// O nome vem às vezes na mesma linha ("PIX ENVIADO Fulano"), às vezes embaixo:
// os dois viram "PIX ENVIADO · Fulano"
const splitPix = (text) => text.replace(/^(PIX (?:ENVIADO|RECEBIDO|AGENDADO)) (?=\S)/i, "$1 · ");

export const santanderConsolidatedPdf = {
  id: "santander-consolidated-pdf",
  label: "Santander, extrato consolidado (PDF)",
  format: "pdf",
  kind: "checking",

  detect({ text }) {
    const t = normalize(text);
    return t.includes("extrato consolidado") && t.includes("conta corrente") && t.includes("documento movimento (r$) saldo (r$)");
  },

  parse({ lines }) {
    const reference = referenceMonth(lines);
    if (!reference) throw new ParseError("Não encontrei o mês do extrato do Santander");

    const isBalance = (line) => BALANCE.test(normalize(textOf(between(line, DESCRIPTION_X, DOCUMENT_X))));
    const start = lines.findIndex(isBalance);
    const end = lines.findIndex((line, index) => index > start && isBalance(line));
    if (start === -1 || end === -1) throw new ParseError("Não encontrei a movimentação da conta corrente no extrato do Santander");

    const unexpected = (index) => new ParseError("Linha do extrato do Santander em formato inesperado", index + 1);
    const checkBalance = (index, sum) => {
      const printed = moneyIn(lines[index], BALANCE_X, Infinity);
      if (printed && toCents(printed) !== sum) {
        throw new ParseError("A soma dos lançamentos não bate com o saldo do extrato do Santander", index + 1);
      }
      return Boolean(printed);
    };

    const opening = moneyIn(lines[start], BALANCE_X, Infinity);
    if (!opening) throw unexpected(start);
    let balance = toCents(opening);

    const result = [];
    let date = null;
    let current = null;
    for (let index = start + 1; index < end; index += 1) {
      const line = lines[index];
      const amount = moneyIn(line, AMOUNT_X, BALANCE_X);
      const description = textOf(between(line, DESCRIPTION_X, DOCUMENT_X));

      if (!amount) {
        // Detalhe do lançamento de cima; rodapé e cabeçalho de página ficam fora da coluna
        const onlyDescription = line.cells.every((c) => c.x >= DESCRIPTION_X && c.x < DOCUMENT_X);
        if (onlyDescription && current) current.details.push(description);
        continue;
      }

      const [first] = line.cells;
      if (first.x < DESCRIPTION_X) {
        const day = DAY.exec(first.text);
        if (!day) throw unexpected(index);
        // Um dia de dezembro no extrato de janeiro é do ano anterior
        const year = Number(day[2]) > reference.month ? reference.year - 1 : reference.year;
        date = parseDate(`${day[1]}/${day[2]}/${year}`);
      }
      if (!date || !description) throw unexpected(index);

      const cents = toCents(amount);
      balance += cents;
      checkBalance(index, balance);
      current = { line: index + 1, date, entry: splitPix(description), details: [], amount: cents / 100 };
      result.push(current);
    }
    if (!checkBalance(end, balance)) throw unexpected(end);

    return result
      .filter((row) => row.amount !== 0)
      .map(({ entry, details, ...row }) => ({
        line: row.line,
        date: row.date,
        description: details.length > 0 ? `${entry} · ${details.join(" ")}` : entry,
        amount: row.amount,
      }));
  },
};
