export type TimeBucket = 'morning' | 'day' | 'evening' | 'night'

/** Buckets per design D5: morning 05–11, day 11–17, evening 17–20, night 20–05. */
export function getTimeBucket(date: Date): TimeBucket {
  const hour = date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'day'
  if (hour >= 17 && hour < 20) return 'evening'
  return 'night'
}
