export const views = ["karta", "piket", "detyrat", "vijueshmeria"] as const;
export const viewNames = ["Karta ime", "Pikët dhe kolokviumet", "Detyrat sipas javëve", "Vijueshmëria ime"];
export function viewIndex(value: unknown) {
  return Math.max(0, views.findIndex(key => key === value));
}
export function viewPath(index: number) {
  return index && views[index] ? "/progress?view=" + views[index] : "/progress";
}
