/* eslint-disable @typescript-eslint/no-explicit-any */

type Obj = Record<string, any>

/**
 * Merge two objects recursively
 * @param target The object to merge into
 * @param source The object to merge from
 * @param replace Whether to replace sub-objects instead of merging them if they already exists on target (default: `false`)
 * @returns The merged object
 */
export const deepMerge = <T extends Obj>(target: T, source: any, replace = false): Obj => {
  for (const key in source) {
    // Assigning this key would replace the prototype of the target
    if (key === '__proto__') continue

    const value = source[key]
    if (typeof value !== 'object' || value === null || Array.isArray(value) || replace) {
      Object.assign(target, { [key]: value })
    } else if (Object.prototype.hasOwnProperty.call(target, key)) {
      // Only into an own property: an inherited one such as `constructor` would lead to `Object.prototype`
      deepMerge(target[key] as any, value)
    } else {
      Object.assign(target, { [key]: deepMerge({}, value) })
    }
  }
  return target
}

export function deepCopy<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj
  }
  const copy: any = obj instanceof Array ? [] : {}
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      copy[key] = deepCopy(obj[key])
    }
  }
  return copy as T
}
