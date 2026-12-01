import { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { EventService } from '@platon/core/server'
import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import request from 'supertest'

/**
 * The upload route of ResourceFileController with its real interceptor, handing the file it stored to a
 * real `Repo.upload`: the folder that the route stores into is the one the repository accepts files from.
 * The folders are relative to the working directory, so the spec works in a temporary one and loads the
 * modules of the feature afterwards, since `RESOURCES_DIR` is read when they load.
 */
describe('ResourceFileController upload route with a real repository', () => {
  const initialDir = process.cwd()
  let sandbox: string
  let app: INestApplication
  let uploadsDir: string

  const inRepo = (path: string) => Path.join(sandbox, 'resources', 'exercises', 'exercise-1', path)

  const post = (filename: string) => {
    const boundary = '----upload-route-spec'
    const body =
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
      `Content-Type: application/octet-stream\r\n\r\npayload\r\n--${boundary}--\r\n`
    return request(app.getHttpServer())
      .post('/files/resource-1/docs')
      .set('Content-Type', `multipart/form-data; boundary=${boundary}`)
      .send(Buffer.from(body))
  }

  beforeAll(async () => {
    sandbox = fs.realpathSync(fs.mkdtempSync(Path.join(os.tmpdir(), 'upload-route-')))
    process.chdir(sandbox)

    const { Repo, UPLOADS_DIR } = await import('./repo')
    uploadsDir = UPLOADS_DIR
    const { ResourceFileController } = await import('./file.controller')
    const { ResourceFileService } = await import('./file.service')
    const { ResourceDependencyService } = await import('../dependency')

    const repo = await Repo.get('exercises/exercise-1', { create: true, defaultFiles: {} })
    await repo.mkdir('docs')

    const module = await Test.createTestingModule({
      controllers: [ResourceFileController],
      providers: [
        {
          provide: ResourceFileService,
          useValue: { repo: async () => ({ repo, resource: { id: 'resource-1' }, permissions: { write: true } }) },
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

  it('moves the stored file into the repository', async () => {
    const res = await post('notes.txt')

    expect(res.status).toBe(201)
    expect(res.body.resource).toBe('notes.txt')
    expect(fs.readFileSync(inRepo('docs/notes.txt'), 'utf8')).toBe('payload')
    expect(fs.readdirSync(uploadsDir)).toEqual([])
  })

  it('names a second file with the same name apart', async () => {
    const res = await post('notes.txt')

    expect(res.status).toBe(201)
    expect(res.body.resource).toBe('notes(1).txt')
    expect(fs.readFileSync(inRepo('docs/notes(1).txt'), 'utf8')).toBe('payload')
  })
})
