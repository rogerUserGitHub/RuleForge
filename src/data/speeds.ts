/**
 * Rough hardware profiles. Speeds are MD5 hashes per second; other modes are divided by the
 * mode's `cost` (src/data/hashModes.ts). These are ballpark figures only: users should
 * replace them with their own `hashcat -b -m <mode>` result.
 */
export interface HardwareProfile {
  id: string
  label: string
  /** MD5 H/s */
  md5: number
}

export const HARDWARE_PROFILES: readonly HardwareProfile[] = [
  { id: 'vm', label: 'VM CPU (4 cores)', md5: 100e6 },
  { id: 'laptop', label: 'Laptop GPU (mid-range)', md5: 20e9 },
  { id: 'desktop', label: 'Desktop GPU (high-end)', md5: 100e9 },
]

/** Online guessing: roughly this many tries per second, often far less. */
export const ONLINE_TRIES_PER_SECOND = 10
