export interface MemoizedPromiseOptions {
  /**
   * Forgets a failure, so that the next call runs the operation again: for a download that a network error can
   * interrupt. By default every call gets the failure of the first run.
   */
  retryOnError?: boolean
}

/**
 * Represents a memoized promise that caches the result of an asynchronous operation.
 * The promise is executed only once and subsequent calls return the cached result.
 * Concurrent calls share the run in progress.
 * @example
 * ```ts
 * const memoizedPromise = new MemoizedPromise(() => fetch('https://example.com/data'))
 * const result = await memoizedPromise.execute()
 * ```
 * @template T - The type of the result returned by the asynchronous operation.
 */
export class MemoizedPromise<T> {
  private promise: Promise<T> | undefined

  /**
   * Creates a new instance of the MemoizedPromise class.
   *
   * @param executor - A function that returns a promise representing the asynchronous operation.
   * @param options - How a failure is kept.
   */
  constructor(private readonly executor: () => Promise<T>, private readonly options: MemoizedPromiseOptions = {}) {}

  /**
   * Executes the asynchronous operation and returns the result.
   * If the operation has already been executed, the cached result is returned.
   *
   * @returns A promise that resolves to the result of the asynchronous operation.
   * @throws If the asynchronous operation throws an error.
   */
  execute(): Promise<T> {
    if (!this.promise) {
      // async turns an executor that throws before returning its promise into a rejection
      const run = (async () => this.executor())()
      this.promise = this.options.retryOnError
        ? run.catch((error) => {
            this.promise = undefined
            throw error
          })
        : run
    }
    return this.promise
  }
}
