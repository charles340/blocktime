export const FLIGHT_CATEGORIES = ['VFR', 'MVFR', 'IFR', 'LIFR'] as const;
export type FlightCategory = (typeof FLIGHT_CATEGORIES)[number];

export type CloudLayer = {
  /** FEW, SCT, BKN, OVC, OVX (sky obscured), or CAVOK, CLR, SKC, NSC. */
  cover: string;
  baseFt: number | null;
};

const CEILING_COVERS = new Set(['BKN', 'OVC', 'OVX']);

/**
 * Height of the lowest broken or overcast layer, or the vertical visibility
 * when the sky is obscured. Null when there is no ceiling.
 */
export function ceilingFt(layers: CloudLayer[]): number | null {
  let lowest: number | null = null;
  for (const layer of layers) {
    if (layer.baseFt === null || !CEILING_COVERS.has(layer.cover)) continue;
    if (lowest === null || layer.baseFt < lowest) lowest = layer.baseFt;
  }
  return lowest;
}

// Index into FLIGHT_CATEGORIES; a higher number is worse weather.
function ceilingRank(ceiling: number | null): number {
  if (ceiling === null || ceiling > 3000) return 0;
  if (ceiling >= 1000) return 1;
  if (ceiling >= 500) return 2;
  return 3;
}

function visibilityRank(miles: number | null): number {
  if (miles === null || miles > 5) return 0;
  if (miles >= 3) return 1;
  if (miles >= 1) return 2;
  return 3;
}

/**
 * US flight category: the worse of what the ceiling and the visibility give.
 *
 *   VFR   ceiling above 3000 ft and visibility above 5 SM
 *   MVFR  ceiling 1000 to 3000 ft or visibility 3 to 5 SM
 *   IFR   ceiling 500 to 999 ft or visibility 1 to under 3 SM
 *   LIFR  ceiling under 500 ft or visibility under 1 SM
 *
 * A null argument is treated as no restriction from that element.
 */
export function flightCategory(
  ceiling: number | null,
  visibilitySm: number | null,
): FlightCategory {
  const rank = Math.max(ceilingRank(ceiling), visibilityRank(visibilitySm));
  return FLIGHT_CATEGORIES[rank]!;
}
