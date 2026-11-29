export const emojiOptions = [
  ['✈️', 'Airplane'], ['🤠', 'Cowboy'], ['🌉', 'Bridge'],
  ['🌴', 'Palm tree'], ['🥐', 'Croissant'], ['🚋', 'Tram'],
  ['🏖️', 'Beach'], ['🏔️', 'Mountain'], ['🏙️', 'City'],
  ['🍷', 'Wine'], ['🏕️', 'Camping'], ['🌎', 'Globe'],
  ['🎂', 'Birthday cake'], ['🚗', 'Car'], ['🧳', 'Suitcase'],
] as const

export function Emoji({ value }: { value: string }) {
  const label = emojiOptions.find(([emoji]) => emoji === value)?.[1]
  return <span className="trip-emoji" role={label ? 'img' : undefined} aria-label={label}>{value}</span>
}
