/**
 * RR-interval maths for the live view and the session detail. Mirrors the
 * server's artefact rules (300–2000 ms, jumps > 20 %) so live and stored
 * numbers agree.
 */

const MIN_PLAUSIBLE_RR_MS = 300;
const MAX_PLAUSIBLE_RR_MS = 2000;
const MAX_RELATIVE_JUMP = 0.2;
/** Fewer beats than this give an RMSSD that is mostly noise. */
const MIN_INTERVALS_FOR_HRV = 20;

export const cleanRrIntervals = (intervalsMs: number[]): number[] => {
  const kept: number[] = [];
  let previous: number | null = null;
  for (const interval of intervalsMs) {
    const isPlausible = interval >= MIN_PLAUSIBLE_RR_MS && interval <= MAX_PLAUSIBLE_RR_MS;
    const isJump = previous !== null && Math.abs(interval - previous) / previous > MAX_RELATIVE_JUMP;
    if (isPlausible && !isJump) {
      kept.push(interval);
      previous = interval;
    }
  }
  return kept;
};

export const rmssd = (intervalsMs: number[]): number | null => {
  if (intervalsMs.length < MIN_INTERVALS_FOR_HRV) {
    return null;
  }
  let sumOfSquares = 0;
  for (let index = 1; index < intervalsMs.length; index += 1) {
    const difference = intervalsMs[index] - intervalsMs[index - 1];
    sumOfSquares += difference * difference;
  }
  return Math.sqrt(sumOfSquares / (intervalsMs.length - 1));
};

export interface PoincareDescriptors {
  /** Short-term variability (beat to beat), ≈ RMSSD / √2. */
  sd1: number;
  /** Long-term variability. */
  sd2: number;
}

/** SD1/SD2 of the Poincaré plot (RRn against RRn+1). */
export const poincareDescriptors = (intervalsMs: number[]): PoincareDescriptors | null => {
  if (intervalsMs.length < MIN_INTERVALS_FOR_HRV) {
    return null;
  }
  const differences: number[] = [];
  const sums: number[] = [];
  for (let index = 1; index < intervalsMs.length; index += 1) {
    differences.push((intervalsMs[index] - intervalsMs[index - 1]) / Math.SQRT2);
    sums.push((intervalsMs[index] + intervalsMs[index - 1]) / Math.SQRT2);
  }
  const standardDeviation = (values: number[]): number => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
  };
  return { sd1: standardDeviation(differences), sd2: standardDeviation(sums) };
};
