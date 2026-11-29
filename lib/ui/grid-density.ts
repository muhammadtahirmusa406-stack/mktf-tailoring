export interface GridDensity {
  tier: 'standard' | 'compact' | 'dense';
  minCardWidth: string;
  imageHeight: string;
  cardPadding: string;
  gap: string;
  isDense: boolean;
}

/**
 * Automatically scales catalog cards down as item count grows,
 * but locks at a readable minimum floor (160px width / 135px image)
 * so photos never become too small to see—even with 1,000+ items.
 */
export function getGridDensity(itemCount: number): GridDensity {
  if (itemCount >= 17) {
    return {
      tier: 'dense',
      minCardWidth: '160px',
      imageHeight: '135px',
      cardPadding: '10px',
      gap: '10px',
      isDense: true,
    };
  }
  if (itemCount >= 7) {
    return {
      tier: 'compact',
      minCardWidth: '185px',
      imageHeight: '155px',
      cardPadding: '12px',
      gap: '12px',
      isDense: false,
    };
  }
  return {
    tier: 'standard',
    minCardWidth: '220px',
    imageHeight: '190px',
    cardPadding: '14px',
    gap: '16px',
    isDense: false,
  };
}