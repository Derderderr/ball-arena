import en from './en.json' with { type: 'json' }

export type Key = keyof typeof en

export function t(key: Key, data: Record<string, string | number> = {}): string {
  if (!en[key]) throw Error('Unknown translation: ' + key)
  return en[key].replace(/\{(\w+)\}/g, (_, field) => {
    if (!Object.hasOwn(data, field)) throw Error(key + ' needs ' + field)
    return String(data[field])
  })
}
