/**
 * Wraps a loader (a library, a data file) so that it runs once: every caller shares the same promise, and a failure
 * (network) is forgotten so that the next caller tries again.
 */
export function loadOnce<A extends unknown[], T>(load: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  let loading: Promise<T> | undefined
  return (...args) => {
    loading ??= load(...args).catch((error) => {
      loading = undefined
      throw error
    })
    return loading
  }
}
