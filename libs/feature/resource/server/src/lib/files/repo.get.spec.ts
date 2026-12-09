import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import type { Repo as RepoClass } from './repo'

/**
 * Repo.get starts a new repository from the files of the `resources` folder: the template of its type,
 * and the default exercise of a circle. The folder is relative to the working directory, so the spec works
 * in a temporary one and loads `./repo` afterwards, since `RESOURCES_DIR` is read when it loads.
 */
describe('Repo.get default files', () => {
  const initialDir = process.cwd()
  let sandbox: string
  let Repo: typeof RepoClass
  let circles: string
  let count = 0

  const write = (path: string, content: string) => {
    fs.mkdirSync(Path.dirname(Path.join(sandbox, 'resources', path)), { recursive: true })
    fs.writeFileSync(Path.join(sandbox, 'resources', path), content)
  }

  // A fresh exercise repository, and what its main file holds
  const create = async (options: { parentCircle?: string; userCircle?: string; type?: string }) => {
    const name = `exercises/exercise-${count++}`
    await Repo.get(name, { create: true, type: 'EXERCISE' as never, ...options } as never)
    const dir = Path.join(sandbox, 'resources', name)
    return {
      main: fs.existsSync(Path.join(dir, 'main.ple')) ? fs.readFileSync(Path.join(dir, 'main.ple'), 'utf8') : undefined,
      files: fs.readdirSync(dir),
    }
  }

  beforeAll(async () => {
    sandbox = fs.realpathSync(fs.mkdtempSync(Path.join(os.tmpdir(), 'repo-get-')))
    process.chdir(sandbox)
    const module = await import('./repo')
    Repo = module.Repo
    circles = module.RESOURCE_DIRS.CIRCLE

    write('templates/exercise/main.ple', 'template')
    write(`${circles}/parent/default.ple`, 'parent default')
    write(`${circles}/personal/default.ple`, 'personal default')
    // Reached from the circles and templates folders by `..`
    write('outside/default.ple', 'outside default')
  })

  afterAll(() => {
    process.chdir(initialDir)
    fs.rmSync(sandbox, { recursive: true, force: true })
  })

  it('starts from the default exercise of the parent circle', async () => {
    expect((await create({ parentCircle: 'parent', userCircle: 'personal' })).main).toBe('parent default')
  })

  it('falls back on the default exercise of the personal circle', async () => {
    expect((await create({ parentCircle: 'without-default', userCircle: 'personal' })).main).toBe('personal default')
  })

  it('starts from the template when no circle has a default exercise', async () => {
    expect((await create({ parentCircle: 'without-default' })).main).toBe('template')
  })

  it.each(['../outside', '../../resources/outside', 'parent/../../outside'])(
    'ignores a parent circle that leads out of the circles folder: %s',
    async (parentCircle) => {
      expect((await create({ parentCircle })).main).toBe('template')
    }
  )

  it('ignores a personal circle that leads out of the circles folder', async () => {
    expect((await create({ userCircle: '../outside' })).main).toBe('template')
  })

  it('copies no template that leads out of the templates folder', async () => {
    const { files } = await create({ type: '../outside' })

    expect(files).not.toContain('default.ple')
  })
})
