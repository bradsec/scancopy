export const REQUIRED_TEXT_READS = 3;

export interface TextCandidate { value: string; reads: number }

export function confirmTextRead(previous: TextCandidate | null, value: string | null, current: boolean): {
  candidate: TextCandidate | null;
  confirmed: boolean;
} {
  if (!current) return { candidate: previous, confirmed: false };
  const candidate = value === null ? null : {
    value,
    reads: previous?.value === value ? previous.reads + 1 : 1,
  };
  return { candidate, confirmed: candidate !== null && candidate.reads >= REQUIRED_TEXT_READS };
}
