/**
 * Reads the reference range printed on a lab report ("4.6-6.1", "<100", ">30",
 * "0-160") and says whether a value lies outside it. Unreadable ranges count as inside.
 */
const RANGE_PATTERN = /^\s*(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\s*$/;
const UPPER_PATTERN = /^\s*<\s*(\d+(?:[.,]\d+)?)\s*$/;
const LOWER_PATTERN = /^\s*>\s*(\d+(?:[.,]\d+)?)\s*$/;

const toNumber = (text: string): number => Number(text.replace(',', '.'));

export const isOutsideReference = (value: number, reference: string | undefined): boolean => {
  if (!reference) {
    return false;
  }
  const range = RANGE_PATTERN.exec(reference);
  if (range) {
    return value < toNumber(range[1]) || value > toNumber(range[2]);
  }
  const upper = UPPER_PATTERN.exec(reference);
  if (upper) {
    return value >= toNumber(upper[1]);
  }
  const lower = LOWER_PATTERN.exec(reference);
  return lower ? value <= toNumber(lower[1]) : false;
};
