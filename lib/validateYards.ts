import { getMinYards, SizeType } from "@/constants/designMinYards";

export class YardageValidationError extends Error {
  public readonly statusCode = 422;
  public readonly minimumYards: number;

  constructor(message: string, minimumYards: number) {
    super(message);
    this.name = "YardageValidationError";
    this.minimumYards = minimumYards;
  }
}

export function validateYards(
  design: string,
  sizeType: SizeType,
  yardsOrdered: number
): number {
  if (typeof yardsOrdered !== "number" || !Number.isFinite(yardsOrdered)) {
    throw new YardageValidationError(
      "Ordered yardage must be a valid finite number.",
      0
    );
  }

  const minimum = getMinYards(design, sizeType);

  if (yardsOrdered < minimum) {
    throw new YardageValidationError(
      `Minimum yardage for ${design} (${sizeType}) is ${minimum} yd; received ${yardsOrdered} yd.`,
      minimum
    );
  }

  return yardsOrdered;
}
