export const ranges = [7, 30, 90, 0];
export const rangeKey = (id: string) => 'ryven:progress-range:' + id;
export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private browsing: keep in memory. */
  }
}
export function savedRange(id: string) {
  const value = Number(read(rangeKey(id)) ?? 30);
  return ranges.includes(value) ? value : 30;
}
