import { MemoizedPromise } from './memoized-promise'

describe('MemoizedPromise', () => {
  it('should execute the asynchronous operation and return the result', async () => {
    const executor = jest.fn().mockResolvedValue('result')
    const memoizedPromise = new MemoizedPromise(executor)

    const result = await memoizedPromise.execute()

    expect(executor).toHaveBeenCalledTimes(1)
    expect(result).toBe('result')
  })

  it('should cache the result and return it on subsequent calls', async () => {
    const executor = jest.fn().mockResolvedValue('result')
    const memoizedPromise = new MemoizedPromise(executor)

    await memoizedPromise.execute()
    const result = await memoizedPromise.execute()

    expect(executor).toHaveBeenCalledTimes(1)
    expect(result).toBe('result')
  })

  it('should throw an error if the asynchronous operation throws an error', async () => {
    const error = new Error('Async operation failed')
    const executor = jest.fn().mockRejectedValue(error)
    const memoizedPromise = new MemoizedPromise(executor)

    await expect(memoizedPromise.execute()).rejects.toThrow(error)
  })

  it('should handle concurrent calls', async () => {
    const executor = jest.fn().mockResolvedValue('result')
    const memoizedPromise = new MemoizedPromise(executor)

    const results = await Promise.all([memoizedPromise.execute(), memoizedPromise.execute()])

    expect(executor).toHaveBeenCalledTimes(1)
    expect(results).toEqual(['result', 'result'])
  })

  it('keeps a failure for the next calls by default', async () => {
    const executor = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('result')
    const memoizedPromise = new MemoizedPromise(executor)

    await expect(memoizedPromise.execute()).rejects.toThrow('offline')
    await expect(memoizedPromise.execute()).rejects.toThrow('offline')

    expect(executor).toHaveBeenCalledTimes(1)
  })

  it('runs the operation again after a failure with retryOnError', async () => {
    const executor = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('result')
    const memoizedPromise = new MemoizedPromise(executor, { retryOnError: true })

    await expect(Promise.all([memoizedPromise.execute(), memoizedPromise.execute()])).rejects.toThrow('offline')
    await expect(memoizedPromise.execute()).resolves.toBe('result')
    await expect(memoizedPromise.execute()).resolves.toBe('result')

    expect(executor).toHaveBeenCalledTimes(2)
  })
})
