/** AGE-1: the product's age bands. Content keeps a continuous [ageMin, ageMax]; a band matches by overlap. */
export const AGE_BANDS = [
  { id: '0-3', min: 0, max: 3 },
  { id: '4-6', min: 4, max: 6 },
  { id: '7-9', min: 7, max: 9 },
  { id: '10-12', min: 10, max: 12 },
] as const

export type AgeBandId = (typeof AGE_BANDS)[number]['id']

export const bandById = (id: string) => AGE_BANDS.find((b) => b.id === id)

/** True when the item's age range overlaps the band. */
export const overlapsBand = (
  item: { ageMin: number; ageMax: number },
  band: { min: number; max: number },
): boolean => item.ageMax >= band.min && item.ageMin <= band.max
