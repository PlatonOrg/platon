import { liveRevisionOf } from './player-live.model'

describe('liveRevisionOf', () => {
  it('fingerprints a text with FNV-1a in base 36', () => {
    expect(liveRevisionOf('')).toBe('ztntfp')
    expect(liveRevisionOf('a')).toBe('1r9wi7g')
  })

  it('changes with the text', () => {
    expect(liveRevisionOf('form\n')).not.toBe(liveRevisionOf('form'))
  })
})
