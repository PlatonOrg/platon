import { CallHandler, ExecutionContext, Logger } from '@nestjs/common'
import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import { firstValueFrom, NEVER, of, throwError } from 'rxjs'
import { DiscardUploadInterceptor } from './upload'

describe('DiscardUploadInterceptor', () => {
  let sandbox: string
  let stored: string

  const contextWith = (file?: { path?: string }) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ file }) }) } as unknown as ExecutionContext)

  const handling = (handle: CallHandler['handle']) => ({ handle } as CallHandler)

  const intercept = (file: { path?: string } | undefined, handle: CallHandler['handle']) =>
    new DiscardUploadInterceptor().intercept(contextWith(file), handling(handle))

  // The removal runs in the background: it ends shortly after the request
  const gone = async (path: string) => {
    for (let attempt = 0; attempt < 50 && fs.existsSync(path); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    return !fs.existsSync(path)
  }

  beforeEach(() => {
    sandbox = fs.mkdtempSync(Path.join(os.tmpdir(), 'discard-upload-'))
    stored = Path.join(sandbox, 'stored')
    fs.writeFileSync(stored, 'payload')
  })

  afterEach(() => {
    jest.restoreAllMocks()
    fs.rmSync(sandbox, { recursive: true, force: true })
  })

  it('removes the stored file once the route has answered', async () => {
    const result = await firstValueFrom(intercept({ path: stored }, () => of('done')))

    expect(result).toBe('done')
    expect(await gone(stored)).toBe(true)
  })

  it('removes the stored file when the route refuses the request', async () => {
    const refused = firstValueFrom(intercept({ path: stored }, () => throwError(() => new Error('refused'))))

    await expect(refused).rejects.toThrow('refused')
    expect(await gone(stored)).toBe(true)
  })

  it('removes the stored file when the client gives up before the answer', async () => {
    const subscription = intercept({ path: stored }, () => NEVER).subscribe()
    expect(fs.existsSync(stored)).toBe(true)

    subscription.unsubscribe()

    expect(await gone(stored)).toBe(true)
  })

  it('logs a removal that fails, with the name of the file, and carries on', async () => {
    // A directory is the one thing `rm` refuses to remove without `recursive`
    const refused = Path.join(sandbox, 'refused')
    fs.mkdirSync(refused)
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation()

    const result = await firstValueFrom(intercept({ path: refused }, () => of('done')))
    for (let attempt = 0; attempt < 50 && !error.mock.calls.length; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }

    expect(result).toBe('done')
    expect(error).toHaveBeenCalledWith(expect.stringContaining(refused), expect.anything())
  })

  it('leaves the file alone that the route moved elsewhere', async () => {
    const moved = Path.join(sandbox, 'moved')

    await firstValueFrom(
      intercept({ path: stored }, () => {
        fs.renameSync(stored, moved)
        return of('done')
      })
    )

    expect(fs.readFileSync(moved, 'utf8')).toBe('payload')
  })

  it.each([undefined, {}])('removes nothing when no file was stored (%p)', async (file) => {
    await firstValueFrom(intercept(file, () => of('done')))

    expect(fs.readFileSync(stored, 'utf8')).toBe('payload')
  })
})
