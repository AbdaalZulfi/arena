/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 22nd: a place in English. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}
