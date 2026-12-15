const shortCode = /^[A-HJ-NP-Z2-9]{8}$/
const legacyCode = /^[-A-Za-z0-9_]{20}$/

export function normalizeCode(input: string) {
  const trimmed = input.trim()
  if (legacyCode.test(trimmed)) return trimmed
  const normalized = trimmed.toUpperCase().replace(/[\s-]/g, '')
  return shortCode.test(normalized) ? normalized : null
}

export function displayCode(code: string) {
  return shortCode.test(code) ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

export function invitationSearch(code: string | null) {
  return code ? `?${new URLSearchParams({ salon: code })}` : ''
}
