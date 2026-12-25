import type { ExpressionSpecification } from "maplibre-gl";

// Evenly spaced samples of Matplotlib's magma, from low to high density.
const magma = [
  "#000004", "#1d1147", "#51127c", "#832681", "#b73779",
  "#e75263", "#fc8961", "#fec488", "#fcfdbf",
] as const;

export const heatTicks = [0, 25, 50, 75, 100];
export const heatGradient = `linear-gradient(to right, ${magma.join(", ")})`;

// The square-root ramp keeps quieter areas visible alongside dense cities.
const alpha = ["00", "42", "75", "a8", "cc", "e3", "f5", "ff", "ff"];
export const heatColors = ["interpolate", ["linear"], ["heatmap-density"],
  ...magma.flatMap((color, i) => [(i / (magma.length - 1)) ** 2, color + alpha[i]]),
] satisfies ExpressionSpecification;

// One radius per zoom. Grow the footprint more slowly than the basemap
// so a regional hotspot gradually resolves into individual sites.
const radii = [16, 19, 23, 27, 32, 38, 45, 54, 66, 80, 95, 108, 116, 120, 120, 120, 120];
export const heatRadius = ["interpolate", ["linear"], ["zoom"],
  ...radii.flatMap((radius, i) => [i + 2, radius]),
] satisfies ExpressionSpecification;

type HeatPoint = { lat: number; lon: number; count: number };

export function heatIntensity(points: HeatPoint[]): ExpressionSpecification {
  // Sample MapLibre's Gaussian at each site in Web Mercator. Include the
  // entire filtered set so panning alone never changes the color scale.
  const projected = points.map(({ lat, lon, count }) => ({
    x: lon / 360, y: Math.asinh(Math.tan(lat * Math.PI / 180)) / (2 * Math.PI), count,
  })).sort((a, b) => a.x - b.x);
  const stops = radii.flatMap((radius, i) => {
    const zoom = i + 2;
    const width = 512 * 2 ** zoom;
    const sigma = radius / (3 * width);
    const limit = 4 * sigma;
    const sums = projected.map(p => p.count);
    let peak = 1;
    for (let a = 0; a < projected.length; a++) {
      const p = projected[a];
      for (let b = a + 1; b < projected.length; b++) {
        const q = projected[b];
        const dx = q.x - p.x;
        if (dx > limit) break;
        const dy = q.y - p.y;
        if (Math.abs(dy) > limit) continue;
        const contribution = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
        sums[a] += q.count * contribution;
        sums[b] += p.count * contribution;
      }
      peak = Math.max(peak, sums[a]);
    }
    return [zoom, Math.sqrt(2 * Math.PI) / peak];
  });
  return ["interpolate", ["linear"], ["zoom"], ...stops];
}
