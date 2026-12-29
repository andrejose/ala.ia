import { buildPdf } from "../../helpers/pdf.js";

// Extratos fictícios em PDF, no mesmo layout que cada banco gera. Os dados são
// os mesmos dos CSVs fictícios ao lado (bb.csv, santander.csv, nubank-fatura.csv),
// para os testes conferirem que CSV e PDF do mesmo extrato batem.

// Banco do Brasil: histórico logo acima da linha da data, detalhe logo abaixo.
// O Pix recebido tem o detalhe longo: começa na linha da data e continua embaixo.
export function bbPdf() {
  const head = [
    { x: 25, y: 803, text: "Extrato de Conta Corrente" },
    { x: 25, y: 783, text: "Cliente: PESSOA EXEMPLO" },
    { x: 30, y: 740, text: "Lançamentos" },
    { x: 30, y: 726, text: "Dia" },
    { x: 99, y: 726, text: "Lote" },
    { x: 148, y: 726, text: "Documento" },
    { x: 265, y: 726, text: "Histórico" },
    { x: 550, y: 726, text: "Valor" },
  ];
  const main = (y, date, doc, value, history) => [
    { x: 30, y, text: date },
    { x: 99, y, text: "99008" },
    ...(doc ? [{ x: 148, y, text: doc }] : []),
    ...(history ? [{ x: 265, y, text: history }] : []),
    { x: 530, y, text: value },
  ];
  const entry = (y, date, doc, value, title, detail) => [
    { x: 265, y: y + 5, text: title },
    ...main(y, date, doc, value),
    ...(detail ? [{ x: 265, y: y - 6, text: detail }] : []),
  ];

  const page1 = [
    ...head,
    ...main(711, "31/10/2026", "", "100,00 (+)", "Saldo Anterior"),
    ...entry(691, "03/11/2026", "140111", "39,99 (-)", "Compra com Cartão", "31/10 11:08 PADARIA PAO QUENTE"),
    ...entry(667, "03/11/2026", "110301", "66,00 (-)", "Pix - Enviado", "31/10 20:18 PIZZARIA BELLA LTDA"),
    ...entry(643, "03/11/2026", "110302", "66,00 (-)", "Pix - Enviado", "31/10 20:18 PIZZARIA BELLA LTDA"),
    ...entry(619, "03/11/2026", "1", "1.234,56 (-)", "Tarifa Pacote de Serviços", "Tarifa mensal"),
    ...entry(595, "03/11/2026", "9903", "1.306,55 (+)", "BB Rende Fácil", "Rende Facil"),
    ...main(581, "03/11/2026", "", "0,00 (+)", "Saldo do dia"),
  ];
  const page2 = [
    ...head,
    { x: 265, y: 702, text: "Pix - Recebido" },
    ...main(691, "05/11/2026", "555", "2.500,00 (+)", "05/11 09:00 EMPRESA EXEMPLO"),
    { x: 265, y: 679, text: "SA" },
    ...main(655, "12/11/2026", "", "2.500,00 (+)", "S A L D O"),
    { x: 30, y: 620, text: "Informações Adicionais" },
    { x: 30, y: 605, text: "Saldo" },
    { x: 516, y: 605, text: "2.500,00 (+)" },
    { x: 30, y: 560, text: "Lançamentos Futuros" },
    { x: 30, y: 540, text: "13/11/2026" },
    { x: 100, y: 540, text: "PAG BOLETO" },
    { x: 518, y: 540, text: "500,00 (-)" },
  ];
  return buildPdf([page1, page2]);
}

// Santander: títulos de dia à esquerda; lançamento em uma linha ou em três.
// O detalhe do "Liquido de vencimento" vem diferente do CSV, como no PDF real
// (onde o detalhe aparece encurtado ou trocado).
export function santanderPdf() {
  const money = (y, value, balance) => [
    { x: 420, y, text: value },
    { x: 500, y, text: balance },
  ];
  return buildPdf([
    [
      { x: 388, y: 782, text: "EXTRATO DE CONTA" },
      { x: 40, y: 732, text: "Período: 01/11/2026 a 12/11/2026" },
      { x: 40, y: 598, text: "DETALHE DOS MOVIMENTOS" },
      { x: 40, y: 578, text: "Data" },
      { x: 112, y: 578, text: "Descrição" },
      { x: 430, y: 578, text: "Valor" },
      { x: 512, y: 578, text: "Saldo" },
      { x: 44, y: 543, text: "Segunda, 9 de novembro de 2026" },
      { x: 40, y: 522, text: "09/11/2026" },
      { x: 112, y: 522, text: "Remuneracao aplicacao automatica" },
      ...money(522, "R$ 0,03", "R$ 1.000,03"),
      { x: 44, y: 463, text: "Terça, 3 de novembro de 2026" },
      { x: 112, y: 442, text: "Pix enviado" },
      { x: 40, y: 433, text: "03/11/2026" },
      ...money(433, "-R$ 2.800,00", "R$ 1.000,00"),
      { x: 112, y: 424, text: "Pet Shop Exemplo" },
      { x: 44, y: 365, text: "Domingo, 1 de novembro de 2026" },
      { x: 112, y: 344, text: "Liquido de vencimento" },
      { x: 40, y: 335, text: "01/11/2026" },
      ...money(335, "R$ 3.800,00", "R$ 3.800,00"),
      { x: 112, y: 326, text: "Fundacao Exemplo" },
      { x: 542, y: 20, text: "1/1" },
    ],
  ]);
}

// Nubank: "06 OUT" e a descrição na mesma altura (1 ponto de diferença), sem ano.
export function nubankPdf({ invoice = "13 NOV 2026", rows } = {}) {
  const transactions = rows ?? [
    ["01 NOV", "•••• 1234", "Posto Exemplo", "R$ 228,49"],
    ["30 OUT", null, 'IOF de "Assinatura Exemplo"', "R$ 4,00"],
    ["30 OUT", "•••• 1234", "Assinatura Exemplo", "R$ 114,40"],
    ["13 OUT", null, "Pagamento em 13 OUT", "-R$ 3.339,70"],
    ["10 OUT", null, "Estorno Loja Exemplo", "-R$ 50,00"],
  ];
  const cells = [
    { x: 327, y: 795, text: "PESSOA EXEMPLO" },
    { x: 327, y: 782, text: `FATURA ${invoice}` },
    { x: 438, y: 782, text: "EMISSÃO E ENVIO 06 NOV 2026" },
    { x: 50, y: 732, text: "TRANSAÇÕES" },
    { x: 119, y: 666, text: "Pessoa Exemplo" },
    { x: 491, y: 666, text: "R$ 397,89" },
  ];
  transactions.forEach(([date, card, title, value], index) => {
    const y = 640 - index * 22;
    cells.push({ x: 123, y: y + 1, text: date });
    if (card) cells.push({ x: 172, y, text: card });
    cells.push({ x: card ? 214 : 185, y, text: title }, { x: 500, y, text: value });
  });
  // Linha de conversão de moeda, sem data: não é lançamento
  cells.push({ x: 214, y: 640 - transactions.length * 22, text: "USD 20.00" });
  cells.push({ x: 50, y: 120, text: "Nu Pagamentos S.A." });
  return buildPdf([cells]);
}

// Santander, fatura do cartão: resumo na primeira página e, na segunda, os
// lançamentos em duas colunas, com a data no mesmo texto da descrição, dígitos
// soltos antes da data (ícones da fatura), parcelas e um cartão adicional.
export function santanderCardPdf({ closing = "30/10", due = "08/11/2026" } = {}) {
  const left = (y, text, value, installment) => [
    { x: 17, y: y - 2, text: "3" },
    { x: 33, y, text },
    ...(installment ? [{ x: 168, y, text: installment }] : []),
    { x: 205, y, text: value },
  ];
  const right = (y, text, value, installment) => [
    { x: 327, y, text },
    ...(installment ? [{ x: 462, y, text: installment }] : []),
    { x: 500, y, text: value },
  ];
  return buildPdf([
    [
      { x: 19, y: 785, text: "Olá, Pessoa! Esta é a fatura do seu cartão SANTANDER" },
      { x: 19, y: 756, text: `realizados até ${closing}.` },
      { x: 313, y: 761, text: "Total a Pagar" },
      { x: 412, y: 761, text: "Vencimento" },
      { x: 304, y: 748, text: "R$ 509,40" },
      { x: 401, y: 748, text: due },
      { x: 289, y: 637, text: "SET." },
      { x: 503, y: 637, text: "04/08/26 a 31/08/26" },
    ],
    [
      { x: 14, y: 537, text: "Detalhamento da Fatura" },
      { x: 9, y: 517, text: "PESSOA EXEMPLO - 5228 XXXX XXXX 0001" },
      { x: 10, y: 496, text: "Pagamento e Demais Créditos" },
      ...left(472, "08/10 DEB AUTOM DE FATURA EM C/", "-1.000,00"),
      { x: 10, y: 452, text: "Despesas" },
      ...left(427, "02/10 MERCADO EXEMPLO", "61,16"),
      ...left(416, "14/10 POSTO EXEMPLO LTDA", "237,25"),
      ...left(404, "30/10 ANUIDADE DIFERENCIADA", "0,00", "04/12"),
      { x: 34, y: 390, text: "VALOR TOTAL" },
      { x: 203, y: 390, text: "298,41" },
      { x: 9, y: 85, text: "@ PESSOA EXEMPLO - 5480 XXXX XXXX 0002" },
      { x: 10, y: 64, text: "Parcelamentos" },
      ...left(39, "30/08 LOJA PARCELADA", "9,99", "02/12"),
      // Coluna da direita: continua os parcelamentos e depois as despesas do adicional
      ...right(520, "23/09 PET EXEMPLO*OR1", "141,58", "02/03"),
      { x: 310, y: 508, text: "2" },
      ...right(508, "04/10 LOJA NOVA", "27,81", "01/02"),
      { x: 303, y: 463, text: "Despesas" },
      ...right(439, "30/09 MERCADOLIVRE*EXEMPLO", "22,90"),
      { x: 327, y: 427, text: "18/10 ASAAS" },
      { x: 371, y: 427, text: "*FOTO" },
      { x: 499, y: 427, text: "9,51" },
      { x: 328, y: 322, text: "VALOR TOTAL" },
      { x: 497, y: 322, text: "211,80" },
      { x: 534, y: 322, text: "0,00" },
      { x: 303, y: 298, text: "Resumo da Fatura" },
      { x: 326, y: 274, text: "Saldo Anterior" },
      { x: 495, y: 274, text: "1.000,00" },
    ],
  ]);
}

// Banco do Brasil, poupança: data e valor numa linha, descrição na de baixo.
// Depois da tabela vêm os "Saldos por data-base", que não são lançamentos.
export function bbSavingsPdf() {
  const entry = (y, date, value, description) => [
    { x: 30, y, text: date },
    { x: 450, y, text: value },
    { x: 30, y: y - 18, text: description },
  ];
  return buildPdf([
    [
      { x: 30, y: 800, text: "Extrato de Poupança" },
      { x: 30, y: 780, text: "Pessoa Exemplo" },
      { x: 30, y: 750, text: "Dados da Conta" },
      { x: 450, y: 712, text: "R$ 1.000,00" },
      { x: 30, y: 710, text: "Saldo em 30/09/2026" },
      { x: 450, y: 692, text: "R$ 1.506,23" },
      { x: 30, y: 690, text: "Saldo Atual" },
      { x: 30, y: 660, text: "Lançamentos" },
      ...entry(630, "01/10/2026", "R$ 1.000,00", "Transferência de Crédito"),
      ...entry(590, "14/10/2026", "R$ 5,13", "Reajuste Monetário - Bacen"),
      ...entry(550, "14/10/2026", "R$ 15,01", "Juros"),
      ...entry(510, "30/10/2026", "-R$ 513,91", "Transferencia Para Conta"),
      { x: 30, y: 440, text: "Saldos por data-base" },
      { x: 30, y: 420, text: "Dia 14" },
      { x: 450, y: 420, text: "R$ 1.506,23" },
    ],
  ]);
}

// Santander, "Extrato Consolidado Inteligente" (mensal): a data só vem no
// primeiro lançamento do dia, saídas têm "-" no fim, o saldo aparece no último
// do dia e a tabela continua na página seguinte. Depois dela vêm outras seções,
// com datas e valores que não podem entrar.
export function santanderConsolidatedPdf({ closing = "5.609,79" } = {}) {
  const header = (y) => [
    { x: 34, y, text: "Data" },
    { x: 65, y, text: "Descrição" },
    { x: 298, y, text: "Nº Documento" },
    { x: 409, y, text: "Movimento (R$)" },
    { x: 508, y, text: "Saldo (R$)" },
  ];
  const title = [
    { x: 421, y: 815, text: "EXTRATO CONSOLIDADO INTELIGENTE" },
    { x: 511, y: 806, text: "janeiro/2026" },
  ];
  const footer = (page) => [
    { x: 34, y: 32, text: "Extrato_PF_A4_Inteligente - 27/11/2024" },
    { x: 34, y: 27, text: "BALP_UY_EXEMPLO.PIM -" },
    { x: 529, y: 20, text: `Pagina: ${page}/3` },
  ];
  const entry = (y, day, description, amount, balance, document = "-") => [
    ...(day ? [{ x: 34, y, text: day }] : []),
    { x: 65, y, text: description },
    { x: 319, y, text: document },
    { x: 433, y, text: amount },
    ...(balance ? [{ x: 509, y, text: balance }] : []),
  ];
  const detail = (y, text) => ({ x: 65, y, text });
  return buildPdf([
    [
      ...title,
      { x: 54, y: 462, text: "(+)" },
      { x: 74, y: 462, text: "Total de Créditos" },
      { x: 379, y: 462, text: "5.000,02" },
      { x: 71, y: 294, text: "Conta Corrente" },
      { x: 34, y: 269, text: "Movimentação" },
      ...header(247),
      detail(236, "SALDO EM 31/12"),
      { x: 509, y: 236, text: "1.000,00" },
      ...entry(227, "02/01", "PIX ENVIADO", "240,00-"),
      detail(217, "Academia Exemplo Ltda"),
      ...entry(208, null, "REMUNERACAO APLICACAO AUTOMATICA", "0,02", "760,02"),
      ...entry(198, "07/01", "CREDITO DE SALARIO", "5.000,00", null, "010107"),
      ...footer(1),
    ],
    [
      ...title,
      ...header(776),
      // O detalhe do salário ficou na página seguinte
      detail(766, "CNPJ 000000000000000"),
      ...entry(757, null, "PIX ENVIADO Pessoa Exemplo", "12,00-", "5.748,02"),
      ...entry(748, "12/01", "DEBITO AUT. CTA ENERGIA ELETRICA", "100,00-"),
      detail(738, "ENERGIA EXEMPLO"),
      ...entry(728, null, "DEBITO AUT. CONTA AGUA E ESGOTO", "38,23-", "5.609,79"),
      detail(718, "AGUAS EXEMPLO"),
      detail(708, "SALDO EM 31/01"),
      { x: 509, y: 708, text: closing },
      { x: 34, y: 690, text: "Se você não tem Limite da Conta e a sua conta ficou com saldo devedor" },
      { x: 71, y: 676, text: "Débito Automático em Conta Corrente" },
      { x: 34, y: 630, text: "12/01" },
      { x: 77, y: 630, text: "ENERGIA EXEMPLO" },
      { x: 320, y: 630, text: "100,00" },
      ...footer(2),
    ],
    [
      ...title,
      { x: 34, y: 475, text: "Poupança" },
      { x: 34, y: 406, text: "Data" },
      { x: 34, y: 385, text: "02/01" },
      { x: 74, y: 385, text: "JUROS TAXA = 0,50 %" },
      { x: 419, y: 385, text: "1,17" },
      ...footer(3),
    ],
  ]);
}
