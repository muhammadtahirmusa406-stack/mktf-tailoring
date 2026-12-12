export type SizeType = "adult" | "child";

export type GarmentDesign = "babban-riga" | "kaftan";

export interface DesignYardageConfig {
  label: string;
  step: number;
  minima: Record<SizeType, number>;
}

export const DESIGN_MIN_YARDS: Record<GarmentDesign, DesignYardageConfig> = {
  "babban-riga": {
    label: "Babban-Riga",
    step: 0.5,
    minima: {
      adult: 6,
      child: 4,
    },
  },
  kaftan: {
    label: "Kaftan",
    step: 0.5,
    minima: {
      adult: 4,
      child: 2.5,
    },
  },
};

export const DEFAULT_MIN_YARDS: Record<SizeType, number> = {
  adult: 3.5,
  child: 2.5,
};

export function normalizeGarmentDesign(styleName: string): GarmentDesign | "default" {
  const normalized = String(styleName || "").trim().toLowerCase();
  if (normalized.includes("babban") || normalized.includes("baban")) {
    return "babban-riga";
  }
  if (normalized.includes("kaftan")) {
    return "kaftan";
  }
  return "default";
}

export function getMinYards(design: string, sizeType: SizeType): number {
  const key = normalizeGarmentDesign(design);
  if (key === "default") {
    return DEFAULT_MIN_YARDS[sizeType];
  }
  return DESIGN_MIN_YARDS[key].minima[sizeType];
}

export function getDesignStep(design: string): number {
  const key = normalizeGarmentDesign(design);
  if (key === "default") return 0.5;
  return DESIGN_MIN_YARDS[key].step;
}
