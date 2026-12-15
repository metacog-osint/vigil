/**
 * Leak-site and onion addresses are shown as text that cannot be opened by a
 * click or a careless paste: `hxxp` for `http`, and `[.]` for the dot that
 * makes the host resolve. They are never given an href.
 */
const ONION = /\.onion(?![a-z0-9-])/i

/** True when the text holds an onion address. */
export function isOnion(text) {
  return ONION.test(String(text ?? ''))
}

/** Defang every web address and onion host in a piece of text, such as a claim's name. */
export function defang(text) {
  if (text === null || text === undefined) return text
  return String(text)
    .replace(/\bhttp(s?):\/\//gi, 'hxxp$1://')
    .replace(/\.onion(?![a-z0-9-])/gi, '[.]onion')
}

/** Defang a bare host name, where every dot belongs to the address. */
export function defangHost(host) {
  if (host === null || host === undefined) return host
  return String(host)
    .replace(/^http(s?):\/\//i, 'hxxp$1://')
    .replace(/\[\.\]/g, '.')
    .replace(/\./g, '[.]')
}

/** Defang an indicator only when it is an onion address; any other is shown as published. */
export function defangOnion(value) {
  return isOnion(value) ? defang(value) : value
}
