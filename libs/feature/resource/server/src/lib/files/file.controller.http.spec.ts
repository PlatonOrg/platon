import { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { EventService } from '@platon/core/server'
import * as fs from 'fs'
import * as os from 'os'
import * as Path from 'path'
import request from 'supertest'

/**
 * The upload routes of ResourceFileController with their real interceptors. The folders where multer
 * stores the files are relative to the working directory: the spec works in a temporary one, and
 * loads the modules of the feature afterwards since `RESOURCES_DIR` is read when they load.
 */
describe('ResourceFileController uploads over HTTP', () => {
  const initialDir = process.cwd()
  let sandbox: string
  let app: INestApplication
  let permissions: { write: boolean }
  const repo = { upload: jest.fn(), mergeBundle: jest.fn() }

  const stored = (folder: 'uploads' | 'bundles') => fs.readdirSync(Path.join(sandbox, 'resources', folder))

  // The files are removed in the background: they are gone shortly after the answer
  const settled = async (folder: 'uploads' | 'bundles') => {
    for (let attempt = 0; attempt < 50 && stored(folder).length; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    return stored(folder)
  }

  const multipart = (field: string, filename: string) => {
    const boundary = '----upload-spec'
    const body =
      `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\n` +
      `Content-Type: application/octet-stream\r\n\r\npayload\r\n--${boundary}--\r\n`
    return { type: `multipart/form-data; boundary=${boundary}`, body: Buffer.from(body) }
  }

  const post = (filename: string) => {
    const { type, body } = multipart('file', filename)
    return request(app.getHttpServer()).post('/files/resource-1/docs').set('Content-Type', type).send(body)
  }

  const put = (filename = 'resource.git') => {
    const { type, body } = multipart('bundle', filename)
    return request(app.getHttpServer()).put('/files/resource-1/docs').set('Content-Type', type).send(body)
  }

  beforeAll(async () => {
    sandbox = fs.realpathSync(fs.mkdtempSync(Path.join(os.tmpdir(), 'files-http-')))
    process.chdir(sandbox)

    const { ResourceFileController } = await import('./file.controller')
    const { ResourceFileService } = await import('./file.service')
    const { ResourceDependencyService } = await import('../dependency')

    const module = await Test.createTestingModule({
      controllers: [ResourceFileController],
      providers: [
        {
          provide: ResourceFileService,
          useValue: { repo: async () => ({ repo, resource: { id: 'resource-1' }, permissions }) },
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

  beforeEach(() => {
    permissions = { write: true }
    repo.upload.mockReset().mockResolvedValue('uploaded.txt')
    repo.mergeBundle.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    for (const folder of ['uploads', 'bundles'] as const) {
      stored(folder).forEach((name) => fs.rmSync(Path.join(sandbox, 'resources', folder, name), { force: true }))
    }
    fs.rmSync(Path.join(sandbox, 'kept.txt'), { force: true })
  })

  describe('file upload', () => {
    it('keeps the file where the repository put it and nothing else', async () => {
      repo.upload.mockImplementation(async (source: string) => {
        fs.renameSync(source, Path.join(sandbox, 'kept.txt'))
        return 'kept.txt'
      })

      const res = await post('notes.txt')

      expect(res.status).toBe(201)
      expect(fs.readFileSync(Path.join(sandbox, 'kept.txt'), 'utf8')).toBe('payload')
      expect(await settled('uploads')).toEqual([])
    })

    it('removes the file when the person may not write the resource', async () => {
      permissions = { write: false }

      const res = await post('notes.txt')

      expect(res.status).toBe(401)
      expect(repo.upload).not.toHaveBeenCalled()
      expect(await settled('uploads')).toEqual([])
    })

    it('removes the file when the repository refuses it', async () => {
      repo.upload.mockRejectedValue(new Error('refused'))

      const res = await post('notes.txt')

      expect(res.status).toBe(500)
      expect(await settled('uploads')).toEqual([])
    })

    it.each([
      ['../../evil.txt', 'evil.txt'],
      ['/etc/evil.txt', 'evil.txt'],
      ['..\\..\\evil.txt', 'evil.txt'],
      ['C:\\Users\\me\\notes.txt', 'notes.txt'],
    ])('keeps only the last part of the client file name %p', async (clientName, expected) => {
      await post(clientName)

      expect(repo.upload).toHaveBeenCalledWith(expect.any(String), `docs/${expected}`)
    })

    it('ignores a file whose name is only a dot segment', async () => {
      await post('..')

      expect(repo.upload).not.toHaveBeenCalled()
      expect(await settled('uploads')).toEqual([])
    })
  })

  describe('bundle upload', () => {
    it('merges the bundle and leaves no file', async () => {
      const res = await put()

      expect(res.status).toBe(200)
      expect(repo.mergeBundle).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f]{32}$/))
      expect(await settled('bundles')).toEqual([])
    })

    it('removes the bundle when the person may not write the resource', async () => {
      permissions = { write: false }

      const res = await put()

      expect(res.status).toBe(401)
      expect(repo.mergeBundle).not.toHaveBeenCalled()
      expect(await settled('bundles')).toEqual([])
    })

    it('removes the bundle when the merge fails', async () => {
      repo.mergeBundle.mockRejectedValue(new Error('conflict'))

      const res = await put()

      expect(res.status).toBe(500)
      expect(await settled('bundles')).toEqual([])
    })
  })
})
