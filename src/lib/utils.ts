export { cn } from 'cn'

export const formatPercent = (value: number) => `${Math.round(value * 100)}%`

export const IS_MAC = /Mac OS X/.test(navigator.userAgent)
