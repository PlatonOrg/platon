import { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { EventService } from '@platon/core/server'
import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import request from 'supertest'

/**
 * The bundle route of ResourceFileController with its real interceptor, handing the bundle it stored to a
 * real `Repo.mergeBundle` and a real git: the folder that the route stores into is the one the repository
 * reads bundles from. The folders are relative to the working directory, so the spec works in a temporary
 * one and loads the modules of the feature afterwards, since `RESOURCES_DIR` is read when they load.
 */
describe('ResourceFileController bundle route with a real repository', () => {
  const initialDir = process.cwd()
  let sandbox: string
  let app: INestApplication
  let bundle: Buffer
  let bundlesDir: string

  const target = (path: string) => Path.join(sandbox, 'resources', 'exercises', 'target', path)

  // The bundles are removed in the background: they are gone shortly after the answer
  const bundlesLeft = async () => {
    for (let attempt = 0; attempt < 50 && fs.readdirSync(bundlesDir).length; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    return fs.readdirSync(bundlesDir)
  }

  beforeAll(async () => {
    sandbox = fs.realpathSync(fs.mkdtempSync(Path.join(os.tmpdir(), 'bundle-route-')))
    process.chdir(sandbox)

    const { Repo, BUNDLES_DIR } = await import('./repo')
    bundlesDir = BUNDLES_DIR
    const { ResourceFileController } = await import('./file.controller')
    const { ResourceFileService } = await import('./file.service')
    const { ResourceDependencyService } = await import('../dependency')

    // A copy of a repository is a repository with the same history, to which the bundle of the original applies
    const source = await Repo.get('exercises/source', { create: true, defaultFiles: { 'main.ple': 'first' } })
    fs.cpSync(
      Path.join(sandbox, 'resources', 'exercises', 'source'),
      Path.join(sandbox, 'resources', 'exercises', 'target'),
      {
        recursive: true,
      }
    )
    await source.touch('extra.txt', 'from the bundle')
    const bundlePath = await source.bundle()
    bundle = fs.readFileSync(bundlePath)
    fs.rmSync(bundlePath, { force: true })

    const targetRepo = await Repo.get('exercises/target')
    const module = await Test.createTestingModule({
      controllers: [ResourceFileController],
      providers: [
        {
          provide: ResourceFileService,
          useValue: {
            repo: async () => ({ repo: targetRepo, resource: { id: 'resource-1' }, permissions: { write: true } }),
          },
        },
        { provide: EventService, useValue: { emit: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(3600) } },
        { provide: ResourceDependencyService, useValue: {} },
      ],
    }).compile()
    app = module.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
    process.chdir(initialDir)
    fs.rmSync(sandbox, { recursive: true, force: true })
  })

  it('merges the uploaded bundle into the repository and leaves no file', async () => {
    const boundary = '----bundle-route-spec'
    const head = `--${boundary}\r\nContent-Disposition: form-data; name="bundle"; filename="resource.git"\r\n`
    const body = Buffer.concat([
      Buffer.from(`${head}Content-Type: application/octet-stream\r\n\r\n`),
      bundle,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ])

    const res = await request(app.getHttpServer())
      .put('/files/resource-1/docs')
      .set('Content-Type', `multipart/form-data; boundary=${boundary}`)
      .send(body)

    expect(res.status).toBe(200)
    expect(fs.readFileSync(target('extra.txt'), 'utf8')).toBe('from the bundle')
    expect(await bundlesLeft()).toEqual([])
  })
})
