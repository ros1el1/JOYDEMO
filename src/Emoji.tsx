import { appPath } from './paths'

export const emojiOptions = [
  ['✈️', '2708-fe0f', 'Airplane'], ['🤠', '1f920', 'Cowboy'], ['🌉', '1f309', 'Bridge'],
  ['🌴', '1f334', 'Palm tree'], ['🥐', '1f950', 'Croissant'], ['🚋', '1f68b', 'Tram'],
  ['🏖️', '1f3d6-fe0f', 'Beach'], ['🏔️', '1f3d4-fe0f', 'Mountain'], ['🏙️', '1f3d9-fe0f', 'City'],
  ['🍷', '1f377', 'Wine'], ['🏕️', '1f3d5-fe0f', 'Camping'], ['🌎', '1f30e', 'Globe'],
  ['🎂', '1f382', 'Birthday cake'], ['🚗', '1f697', 'Car'], ['🧳', '1f9f3', 'Suitcase'],
] as const

export function Emoji({ value }: { value: string }) {
  const item = emojiOptions.find(option => option[0] === value)
  return item ? <img className="trip-emoji" src={appPath('/assets/emoji/' + item[1] + '.png')} alt={item[2]} /> : <span>{value}</span>
}
