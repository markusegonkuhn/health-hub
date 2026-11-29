/** Linear scales and tick values for the SVG charts. No chart library needed. */

export interface ChartPoint {
  x: number;
  y: number;
}

export interface Domain {
  min: number;
  max: number;
}

export const linearScale =
  (domain: Domain, rangeStart: number, rangeEnd: number) =>
  (value: number): number => {
    const span = domain.max - domain.min || 1;
    return rangeStart + ((value - domain.min) / span) * (rangeEnd - rangeStart);
  };

/** Data extent padded to round numbers, so gridlines land on readable values. */
export const niceDomain = (values: number[], step: number, minimumSpan = step * 2): Domain => {
  if (values.length === 0) {
    return { min: 0, max: minimumSpan };
  }
  let min = Math.floor(Math.min(...values) / step) * step;
  let max = Math.ceil(Math.max(...values) / step) * step;
  if (max - min < minimumSpan) {
    const center = (min + max) / 2;
    min = Math.floor((center - minimumSpan / 2) / step) * step;
    max = min + minimumSpan;
  }
  // An even number of steps puts the middle gridline on a round value too.
  if (Math.round((max - min) / step) % 2 === 1) {
    max += step;
  }
  return { min, max };
};

const TICK_PRECISION = 1000;

/** Evenly spaced tick values; rounded only to strip floating-point noise. */
export const ticksFor = (domain: Domain, count: number): number[] => {
  const step = (domain.max - domain.min) / (count - 1);
  return Array.from({ length: count }, (_, index) => Math.round((domain.min + index * step) * TICK_PRECISION) / TICK_PRECISION);
};

export interface BandPoint {
  x: number;
  low: number;
  high: number;
}

/** Closed SVG area between the lower and upper edge of a band; gaps start a new area. */
export const areaPath = (
  band: BandPoint[],
  scaleX: (value: number) => number,
  scaleY: (value: number) => number,
  maxGap = Number.POSITIVE_INFINITY,
): string => {
  const segments: BandPoint[][] = [];
  for (const point of band) {
    const current = segments.at(-1);
    if (!current || point.x - current[current.length - 1].x > maxGap) {
      segments.push([point]);
    } else {
      current.push(point);
    }
  }
  return segments
    .map((segment) => {
      const upper = segment.map((point) => `${scaleX(point.x).toFixed(1)},${scaleY(point.high).toFixed(1)}`);
      const lower = [...segment].reverse().map((point) => `${scaleX(point.x).toFixed(1)},${scaleY(point.low).toFixed(1)}`);
      return `M${upper.join('L')}L${lower.join('L')}Z`;
    })
    .join('');
};

/** SVG path through the points; gaps longer than `maxGap` break the line instead of bridging it. */
export const linePath = (
  points: ChartPoint[],
  scaleX: (value: number) => number,
  scaleY: (value: number) => number,
  maxGap = Number.POSITIVE_INFINITY,
): string => {
  let path = '';
  let previousX: number | null = null;
  for (const point of points) {
    const command = previousX === null || point.x - previousX > maxGap ? 'M' : 'L';
    path += `${command}${scaleX(point.x).toFixed(1)},${scaleY(point.y).toFixed(1)}`;
    previousX = point.x;
  }
  return path;
};

/** The point closest to `x` along the x axis (points sorted by x). */
export const nearestPoint = (points: ChartPoint[], x: number): ChartPoint | null => {
  let nearest: ChartPoint | null = null;
  for (const point of points) {
    if (!nearest || Math.abs(point.x - x) < Math.abs(nearest.x - x)) {
      nearest = point;
    }
  }
  return nearest;
};
