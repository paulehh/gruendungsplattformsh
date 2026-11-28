import { BlockList, isIP } from 'node:net'

/**
 * Which IP addresses a news fetch may connect to (ADR 0019): public unicast
 * only. Loopback, private networks, link-local, carrier-grade NAT,
 * multicast, documentation and reserved ranges are blocked – in IPv4, IPv6
 * and IPv4 embedded in IPv6.
 */
const blocked = new BlockList()

const IPV4_BLOCKED: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]
const IPV6_BLOCKED: Array<[string, number]> = [
  // Unspecified, loopback and the deprecated IPv4-compatible form.
  ['::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  // IETF protocol assignments incl. Teredo, documentation, 6to4.
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
]
for (const [network, prefix] of IPV4_BLOCKED) blocked.addSubnet(network, prefix, 'ipv4')
for (const [network, prefix] of IPV6_BLOCKED) blocked.addSubnet(network, prefix, 'ipv6')

/** The eight 16-bit groups of an IPv6 address, or `null` if it is none. */
export function expandIpv6(address: string): number[] | null {
  let value = address.split('%')[0]!.toLowerCase()
  const tail: number[] = []
  // Dotted IPv4 at the end (e.g. `::ffff:127.0.0.1`).
  const dotted = value.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/)
  if (dotted) {
    if (isIP(dotted[2]!) !== 4) return null
    const [a, b, c, d] = dotted[2]!.split('.').map(Number) as [number, number, number, number]
    tail.push((a << 8) | b, (c << 8) | d)
    value = dotted[1]!.endsWith('::') ? dotted[1]! : dotted[1]!.slice(0, -1)
  }
  const halves = value.split('::')
  if (halves.length > 2) return null
  const parse = (part: string) =>
    part === '' ? [] : part.split(':').map((group) => Number.parseInt(group, 16))
  const head = parse(halves[0]!)
  const rest = halves.length === 2 ? parse(halves[1]!) : []
  const known = head.length + rest.length + tail.length
  if (halves.length === 1 && known !== 8) return null
  if (known > 8 || [...head, ...rest].some((group) => Number.isNaN(group) || group > 0xffff))
    return null
  return [...head, ...Array<number>(8 - known).fill(0), ...rest, ...tail]
}

/** IPv4 inside an IPv4-mapped (`::ffff:a.b.c.d`) or NAT64 (`64:ff9b::/96`) address. */
function embeddedIpv4(groups: number[]): string | null {
  const zero = (from: number, to: number) => groups.slice(from, to).every((group) => group === 0)
  const mapped = zero(0, 5) && groups[5] === 0xffff
  const nat64 = groups[0] === 0x64 && groups[1] === 0xff9b && zero(2, 6)
  if (!mapped && !nat64) return null
  const high = groups[6]!
  const low = groups[7]!
  return `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`
}

/** Whether a fetch may connect to this address. Anything that is not an IP address is not. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) return !blocked.check(address, 'ipv4')
  if (family !== 6) return false
  const groups = expandIpv6(address)
  if (!groups) return false
  const ipv4 = embeddedIpv4(groups)
  if (ipv4) return isPublicAddress(ipv4)
  return !blocked.check(address.split('%')[0]!, 'ipv6')
}
