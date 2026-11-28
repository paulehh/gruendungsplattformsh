/**
 * Default readiness dimensions. Articles link to dimensions by key only, so
 * the knowledge base has no dependency on the readiness module. When that
 * module is active the UI asks it for the organization's own dimensions.
 */
export const DEFAULT_DIMENSION_KEYS = [
  'customer',
  'technology',
  'business_model',
  'ip',
  'team',
  'funding',
] as const

export type DefaultDimensionKey = (typeof DEFAULT_DIMENSION_KEYS)[number]

export const MIN_LEVEL = 1
export const MAX_LEVEL = 9

/** Keys are lower-case identifiers such as `business_model`. */
export const DIMENSION_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/
