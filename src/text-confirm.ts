export function confirmTextRead(previous: string | null, value: string | null, current: boolean): {
  candidate: string | null;
  confirmed: boolean;
} {
  if (!current) return { candidate: previous, confirmed: false };
  return { candidate: value, confirmed: value !== null && value === previous };
}
