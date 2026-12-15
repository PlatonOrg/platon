import { loadOnce } from './load-once'

describe('loadOnce', () => {
  it('shares one load between its callers', async () => {
    const load = jest.fn().mockResolvedValue('library')
    const loader = loadOnce(load)

    await expect(Promise.all([loader(), loader()])).resolves.toEqual(['library', 'library'])
    await loader()

    expect(load).toHaveBeenCalledTimes(1)
  })

  it('tries again after a failure', async () => {
    const load = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('library')
    const loader = loadOnce(load)

    await expect(loader()).rejects.toThrow('offline')
    await expect(loader()).resolves.toBe('library')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
