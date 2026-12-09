import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import type { Repo as RepoClass } from './repo'

/**
 * Repo.upload moves a file that the upload route stored in the uploads folder into the repository. The
 * folders are relative to the working directory, so the spec works in a temporary one and loads `./repo`
 * afterwards, since `RESOURCES_DIR` is read when it loads.
 */
describe('Repo.upload', () => {
  const initialDir = process.cwd()
  let sandbox: string
  let Repo: typeof RepoClass
  let uploadsDir: string
  let repo: RepoClass
  let count = 0

  const write = (path: string, content = 'payload') => {
    fs.mkdirSync(Path.dirname(path), { recursive: true })
    fs.writeFileSync(path, content)
  }

  // The path of a stored file as multer gives it: relative to the working directory
  const relative = (path: string) => Path.relative(sandbox, path)

  const inRepo = (name: string) => Path.join(sandbox, 'resources', 'exercises', 'upload', name)

  beforeAll(async () => {
    sandbox = fs.realpathSync(fs.mkdtempSync(Path.join(os.tmpdir(), 'repo-upload-')))
    process.chdir(sandbox)
    const module = await import('./repo')
    Repo = module.Repo
    uploadsDir = module.UPLOADS_DIR
  })

  afterAll(() => {
    process.chdir(initialDir)
    fs.rmSync(sandbox, { recursive: true, force: true })
  })

  beforeEach(async () => {
    fs.rmSync(Path.join(sandbox, 'resources'), { recursive: true, force: true })
    write(Path.join(sandbox, 'secret.txt'), 'secret')
    repo = await Repo.get('exercises/upload', { create: true, defaultFiles: {} })
    count++
  })

  it.each([
    ['the relative path that multer gives', (stored: string) => relative(stored)],
    ['the absolute path of the same file', (stored: string) => stored],
  ])('moves a file stored in the uploads folder into the repository, from %s', async (_case, source) => {
    const stored = Path.join(uploadsDir, `stored-${count}`)
    write(stored)

    const name = await repo.upload(source(stored), 'notes.txt')

    expect(name).toBe('notes.txt')
    expect(fs.readFileSync(inRepo('notes.txt'), 'utf8')).toBe('payload')
    expect(fs.existsSync(stored)).toBe(false)
  })

  it.each([
    ['a file outside the uploads folder', () => 'secret.txt'],
    ['a path that climbs out of the uploads folder', () => `${relative(uploadsDir)}/../../secret.txt`],
    ['a file in a folder of the uploads folder', () => `${relative(uploadsDir)}/submissions/copy.zip`],
    ['the absolute path of a file elsewhere', () => Path.join(sandbox, 'secret.txt')],
  ])('refuses %s', async (_case, source) => {
    const copy = Path.join(uploadsDir, 'submissions', 'copy.zip')
    write(copy, 'a copy')

    await expect(repo.upload(source(), 'notes.txt')).rejects.toThrow('is not an uploaded file')

    expect(fs.existsSync(inRepo('notes.txt'))).toBe(false)
    expect(fs.readFileSync(Path.join(sandbox, 'secret.txt'), 'utf8')).toBe('secret')
    expect(fs.readFileSync(copy, 'utf8')).toBe('a copy')
  })
})
