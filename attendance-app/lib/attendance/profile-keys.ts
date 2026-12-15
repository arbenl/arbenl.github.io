// Comparison for search and review only. Authentication requires the original identifier.
export function indexKey(value:string) {
  return value.toLowerCase().replace(/[\s/-]/gu, "");
}
export function searchKey(value:string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("sq").trim().replace(/\s+/gu," ");
}
export const indexWarning = "Kontrollo shkronjat, vizat dhe pjerrëset e indeksit të regjistrimit të parë. Nëse problemi vazhdon, kërko verifikim nga profesori.";
