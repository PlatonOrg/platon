import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import type { ResourceFileService as ResourceFileServiceClass } from './file.service'

/**
 * ResourceFileService opens the repository of a resource, which `Repo.get` creates from the template of
 * its type and from the default exercise of its parent circle. The folders are relative to the working
 * directory, so the spec works in a temporary one and loads the modules afterwards, since `RESOURCES_DIR`
 * is read when they load.
 */
describe('ResourceFileService repositories on disk', () => {
  const initialDir = process.cwd()
  let sandbox: string
  let service: ResourceFileServiceClass
  let RESOURCES_DIR: string
  let RESOURCE_DIRS: typeof import('./repo').RESOURCE_DIRS

  const write = (path: string, content: string) => {
    fs.mkdirSync(Path.dirname(Path.join(sandbox, 'resources', path)), { recursive: true })
    fs.writeFileSync(Path.join(sandbox, 'resources', path), content)
  }

  const open = (resource: { id: string; type: string; parentId?: string }) => service.repo(resource as never)

  const read = async (resource: { id: string; type: string; parentId?: string }, path: string) => {
    const [, content] = await (await open(resource)).repo.read(path)
    return Buffer.from((await content) as Uint8Array).toString()
  }

  beforeAll(async () => {
    sandbox = fs.realpathSync(fs.mkdtempSync(Path.join(os.tmpdir(), 'file-service-')))
    process.chdir(sandbox)
    const { ResourceFileService } = await import('./file.service')
    const repo = await import('./repo')
    RESOURCES_DIR = repo.RESOURCES_DIR
    RESOURCE_DIRS = repo.RESOURCE_DIRS

    write('templates/exercise/main.ple', 'template of an exercise')
    write('templates/circle/readme.md', 'template of a circle')
    write('templates/activity/main.pla', 'template of an activity')
    service = new ResourceFileService(
      {} as never,
      { userPermissionsOnResource: async () => ({ read: true, write: true }) } as never,
      {} as never
    )
  })

  afterAll(() => {
    process.chdir(initialDir)
    fs.rmSync(sandbox, { recursive: true, force: true })
  })

  it('starts an exercise from the default exercise that the repository of its parent circle holds', async () => {
    const circle = { id: 'circle-1', type: 'CIRCLE' }
    await (await open(circle)).repo.touch('default.ple', 'default of the circle')

    expect(await read({ id: 'exercise-1', type: 'EXERCISE', parentId: 'circle-1' }, 'main.ple')).toBe(
      'default of the circle'
    )
  })

  it.each([
    ['CIRCLE', 'circle-folder'],
    ['ACTIVITY', 'activity-folder'],
    ['EXERCISE', 'exercise-folder'],
  ] as const)('keeps the repository of a resource of type %s in the folder for its type', async (type, id) => {
    await open({ id, type })

    expect(fs.existsSync(Path.join(RESOURCES_DIR, RESOURCE_DIRS[type], id, '.git'))).toBe(true)
  })

  it('starts an exercise from the template of its type when the parent circle has no default', async () => {
    await open({ id: 'circle-2', type: 'CIRCLE' })

    expect(await read({ id: 'exercise-2', type: 'EXERCISE', parentId: 'circle-2' }, 'main.ple')).toBe(
      'template of an exercise'
    )
  })
})
