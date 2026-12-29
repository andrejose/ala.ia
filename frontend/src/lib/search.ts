// Busca em listas curtas, no próprio navegador: sem acentos e sem maiúsculas,
// e cada palavra digitada pode estar em qualquer parte do texto
// ("cartao nu" encontra "Nubank Cartão").
export function normalizeText(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function matchesSearch(text: string, query: string) {
  const target = normalizeText(text);
  return normalizeText(query)
    .split(/\s+/)
    .every((word) => target.includes(word));
}
