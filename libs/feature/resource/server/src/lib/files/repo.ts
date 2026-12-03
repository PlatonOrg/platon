import { EXERCISE_CONFIG_FILE, EXERCISE_MAIN_FILE } from '@platon/feature/compiler'
import {
  FileTypes,
  FileVersion,
  FileVersions,
  LATEST,
  ResourceFile,
  ResourceTypes,
  GitLogResult,
} from '@platon/feature/resource/common'
import {
  FileExistsError,
  FileNotFoundError,
  NotADirectoryError,
  PermissionError,
  isDirectory,
  isFile,
  uniquifyFileName,
  withTempFile,
} from '@platon/shared/server'
import AdmZip from 'adm-zip'
import * as fs from 'fs'
import * as git from 'isomorphic-git'
import * as Path from 'path'
import { simpleGit } from 'simple-git'
import { promisify } from 'util'

const ROOT = '.'
const DEFAULT_BRANCH = 'main'

export const RESOURCES_DIR = Path.join(process.cwd(), 'resources')

/** The folders of `RESOURCES_DIR` that hold the repositories of the resources of each type. */
export const RESOURCE_DIRS = { CIRCLE: 'circles', ACTIVITY: 'activites', EXERCISE: 'exercises' } as const

const CIRCLES_DIR = Path.join(RESOURCES_DIR, RESOURCE_DIRS.CIRCLE)

/** The templates that a new repository starts from, one folder for each resource type. */
const TEMPLATES_DIR = Path.join(RESOURCES_DIR, 'templates')

/** Where the upload route of the file controller stores the files it receives, and where `Repo.upload` takes them from. */
export const UPLOADS_DIR = Path.join(RESOURCES_DIR, 'uploads')

/** Where the bundle route of the file controller stores the bundles it receives, and where `Repo` reads them. */
export const BUNDLES_DIR = Path.join(RESOURCES_DIR, 'bundles')

interface User {
  name: string
  email?: string
}

type Node = ResourceFile

const removeLeadingSlash = (path: string) => (path.startsWith('/') ? path.slice(1) : path)

const isInside = (root: string, path: string) => path.startsWith(root + Path.sep)

// Git reads commands to run from its directory, whose name some file systems match whatever the case
const isInGitDir = (root: string, path: string) =>
  Path.relative(root, path)
    .split(Path.sep)
    .some((segment) => segment.toLowerCase() === '.git')

const exists = (path: string): boolean => {
  try {
    fs.lstatSync(path)
    return true
  } catch {
    return false
  }
}

/** `segments` below `root`, or `undefined` if they lead out of it. */
const below = (root: string, ...segments: string[]): string | undefined => {
  const path = Path.resolve(root, ...segments)
  return isInside(root, path) ? path : undefined
}

/** The default exercise of a circle, if the circle has one. */
const circleDefault = (circle?: string): string | undefined => {
  const path = circle ? below(CIRCLES_DIR, circle, 'default.ple') : undefined
  return path && fs.existsSync(path) ? path : undefined
}

export class Repo {
  private ignoreCommits = false
  private readonly resource = this.root.split('/').pop() as string
  private readonly repo = {
    fs,
    dir: this.root,
  }

  private constructor(private readonly root: string, private readonly user: User) {}

  private async gitClient(dir: string) {
    const client = simpleGit(dir)
    if (this.user.name) {
      await client.addConfig('user.name', this.user.name, false, 'local')
    }
    if (this.user.email) {
      await client.addConfig('user.email', this.user.email, false, 'local')
    }
    return client
  }

  static async get(
    name: string,
    options?: {
      user?: User
      create?: boolean
      type?: ResourceTypes
      defaultFiles?: Record<string, string>
      parentCircle?: string
      userCircle?: string
    }
  ) {
    const dir = Path.join(RESOURCES_DIR, name)

    let exists = false
    try {
      exists = await isDirectory(dir)
    } catch {
      // ignore
    }

    if (!exists && !options?.create) {
      throw new FileNotFoundError(name)
    }

    const instance = new Repo(dir, {
      name: options?.user?.name || 'noname',
      email: options?.user?.email || 'noname',
    })

    if (!exists) {
      await git.init({ fs, dir, defaultBranch: DEFAULT_BRANCH })
      try {
        if (options?.defaultFiles) {
          await Promise.all(
            Object.entries(options.defaultFiles).map(([path, content]) => instance.touch(path, content))
          )
        } else {
          const src = circleDefault(options?.parentCircle) ?? circleDefault(options?.userCircle)
          const template = options?.type ? below(TEMPLATES_DIR, options.type.toLowerCase()) : undefined
          if (template) {
            await fs.promises.cp(template, dir, { recursive: true, force: true })
          }
          if (template && src && options?.type === 'EXERCISE') {
            await fs.promises.cp(src, Path.join(dir, EXERCISE_MAIN_FILE), { force: true })
          }
        }
      } catch {
        // can throw error if called twice by the frontend
      }
      await instance.commit('init')
    }

    return instance
  }

  // Creation

  async exists(path: string): Promise<boolean> {
    try {
      await fs.promises.access(this.abspath(path))
      return true
    } catch {
      return false
    }
  }

  isDir(path: string): Promise<boolean> {
    return isDirectory(this.abspath(path))
  }

  isFile(path: string): Promise<boolean> {
    return isFile(this.abspath(path))
  }

  /**
   * Creates a new directory at the given `path`
   * @param path  A path relative to the directory.
   * @throws
   * `TypeError`: If `path` is null or empty.
   * `FileNotFoundError`: If parent of  `path` does not points to an existing directory.
   * `FileExistsError`: If `path` points to an existing file.
   * `PermissionError`: If `path` points to a file outside of the current directory.
   */
  async mkdir(path: string): Promise<void> {
    const abspath = this.abspath(path)
    await fs.promises.mkdir(abspath)
    await fs.promises.writeFile(Path.join(abspath, '.keep'), '') // allow to list empty directories
    await this.commit(`create ${path}`)
  }

  /**
   * Creates a new file at the given `path`
   * @param path A path relative to the current directory.
   * @param content Initial content of the file.
   * @throws
   * - `TypeError`: If `path` is null or empty.
   * - `FileNotFoundError`: If parent of `path` does not points to an existing directory.
   * - `FileExistsError`: If `path` points to an existing file.
   * - `PermissionError`: If `path` points to a file outside of the current directory.
   */
  async touch(path: string, content?: string): Promise<void> {
    const abspath = this.abspath(path)
    if (path === EXERCISE_CONFIG_FILE && !content) {
      await fs.promises.cp(Path.join(TEMPLATES_DIR, 'exercise-optional', EXERCISE_CONFIG_FILE), abspath)
    } else {
      await fs.promises.writeFile(abspath, content || '')
    }
    await this.commit(`create ${path}`)
  }

  /**
   * Moves the file/folder `src` to `dst`
   * @param src Source file/directory path to move relative to the current directory.
   * @param dst Target directory path relative to the current directory.
   * @param copy Copy Source instead of moving?
   * @throws
   * - `TypeError`: If any of `src` is null or empty.
   * - `PermissionError`: If the operation is not permitted.
   */
  async move(src: string, dst: string, copy = false) {
    const absSrcPath = this.abspath(src)
    let absDstPath = this.abspath(dst, true)

    if (!isDirectory(absDstPath)) {
      throw new NotADirectoryError(dst)
    }

    //  move inside the same directory
    if (!copy && Path.dirname(absSrcPath) === Path.resolve(absDstPath)) {
      return
    }

    absDstPath = uniquifyFileName(absDstPath, Path.basename(absSrcPath))
    if (copy) {
      if (await isDirectory(absSrcPath)) {
        await fs.promises.cp(absSrcPath, absDstPath, { recursive: true })
      } else {
        await fs.promises.copyFile(absSrcPath, absDstPath, fs.constants.COPYFILE_EXCL)
      }
    } else {
      await fs.promises.rename(absSrcPath, absDstPath)
    }

    await this.commit(`${copy ? 'copy' : 'move'} ${src} to ${dst}`)
  }

  /**
   * Rename `oldPath` to `newPath`.
   * @param oldPath (str): Path to the file to rename (relative to the current directory).
   * @param newPath Path to the new file name (relative to the current directory).
   * @throws
   * - `FileNotFoundError`: If `oldPath` does not points to an existing file.
   * - `FileExistsError`: If `newPath` points to an existing file.
   * - `PermissionError`: If `oldPath` or `newPath` points to a file outside of the current directory.
   * - `PermissionError`: If `oldPath` and `newPath` does not have the same parent.
   */
  async rename(oldPath: string, newPath: string): Promise<void> {
    const oabspath = this.abspath(oldPath)
    const nabspath = this.abspath(newPath)

    if (!(await this.exists(oabspath))) throw new FileNotFoundError(oldPath)

    if (await this.exists(nabspath)) throw new FileExistsError(oldPath)

    if (Path.dirname(oabspath) !== Path.dirname(nabspath)) {
      throw new PermissionError('new file name should be inside the same directory')
    }

    await fs.promises.rename(oabspath, nabspath)
    await this.commit(`rename ${oldPath} to ${newPath}`)
  }

  /**
   * Delete the file/folder (recursive) at the given `path`.
   * @param path
   * @throws
   * - `TypeError`: If `path` is null or empty.
   * - `FileNotFoundError`: If `path` does not exists.
   * - `PermissionError`: If `oldpath` or `newpath` points to a file outside of the current directory.
   */
  async remove(path: string): Promise<void> {
    const abspath = this.abspath(path)
    if (!this.exists(abspath)) {
      throw new FileNotFoundError('path')
    }
    await fs.promises.rm(abspath, { recursive: true })
    await this.commit(`delete ${path}`)
  }

  /**
   * Delete the repository.
   */
  async removeRepo() {
    await fs.promises.rm(this.root, { recursive: true })
  }

  // Write/Read

  async read(path = ROOT, version = LATEST): Promise<[Node, Promise<Uint8Array>?]> {
    path = removeLeadingSlash(path || ROOT)

    const ref = version === 'latest' ? 'HEAD' : version
    const prefix = path === ROOT ? '' : path

    let match: Node | undefined
    let download: Promise<Uint8Array> | undefined

    await git.walk({
      ...this.repo,
      trees: [git.TREE({ ref })],
      map: async (filepath, [entry]) => {
        if (match && match.type === FileTypes.file) return

        if (filepath !== ROOT && (!filepath.startsWith(prefix) || Path.basename(filepath).startsWith('.'))) return

        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        const [oid, type] = await Promise.all([entry!.oid(), entry!.type()])

        const base = `/api/v1/files/${this.resource}/${filepath === '.' ? '' : filepath}`

        const node: Node = {
          oid,
          type: type === 'tree' ? FileTypes.folder : FileTypes.file,
          path: filepath,
          version: version === 'HEAD' ? LATEST : version,
          url: `${base}?version=${version}`,
          bundleUrl: `${base}?bundle`,
          resourceId: this.resource,
          describeUrl: `${base}?describe`,
          downloadUrl: `${base}?download&version=${version}`,
        }

        if (filepath === path) {
          match = node
          if (type === 'blob') {
            match = node
            download = entry?.content() as Promise<Uint8Array>
          }
        }
        return node
      },
      reduce: (parent, children) => {
        if (parent && parent.type !== FileTypes.file) {
          Object.assign(parent, { children })
        }
        return parent
      },
    })

    if (!match) {
      throw new FileNotFoundError(path)
    }
    return [match, download]
  }

  /**
   * Write data into the file at `path`.
   * @param path A path relative to the directory.
   * @param data data to write.
   * @throws
   * - `TypeError`: If `path` is null or empty.
   * - `FileNotFoundError`: If `path` does not points to an existing file.
   * - `PermissionError`: If `path` points to a file outside of the current directory.
   */
  async write(path: string, data: string | Buffer) {
    const abspath = this.abspath(path)
    if (!this.exists(abspath)) {
      throw new FileNotFoundError(abspath)
    }
    await fs.promises.writeFile(abspath, data)
    await this.commit(`update ${path}`)
  }

  async unzip(path: string) {
    const abspath = this.abspath(path)
    const dstpath = Path.dirname(abspath)

    const zip = new AdmZip(abspath)
    this.checkEntries(dstpath, zip.getEntries())

    const asyncUnzip = promisify(zip.extractAllToAsync.bind(zip))
    await asyncUnzip(dstpath, true, false)

    // Remove macOS and Windows  metadata folders
    const specialFolders = ['__MACOSX', '__win32.ini', '__win32'].filter((x) => this.exists(Path.join(dstpath, x)))
    await Promise.all(
      specialFolders.map(async (x) => {
        try {
          await fs.promises.access(Path.join(dstpath, x))
        } catch {
          return
        }
        await fs.promises.rm(Path.join(dstpath, x), { recursive: true })
      })
    )

    await this.commit(`unzip ${path}`)
  }

  async unzipFile(path: string, file: string) {
    const abspath = this.abspath(path)
    const dstpath = Path.dirname(abspath)

    const zip = new AdmZip(abspath)

    const entry = zip.getEntry(file)
    if (!entry) {
      throw new FileNotFoundError(file)
    }

    // A directory comes with everything under it
    const extracted = zip
      .getEntries()
      .filter(
        ({ entryName }) => entryName === entry.entryName || (entry.isDirectory && entryName.startsWith(entry.entryName))
      )
    this.checkEntries(dstpath, extracted)

    zip.extractEntryTo(entry, dstpath, true, true)

    await this.commit(`unzip ${path}`)
  }

  async listZipFiles(path: string): Promise<string[]> {
    const abspath = this.abspath(path)
    const zip = new AdmZip(abspath)
    return zip.getEntries().map((entry) => entry.entryName)
  }

  /**
   * Moves the file `src`, which the upload route stored in the uploads folder, to `dst`.
   * @param src Path of the stored file, relative to the working directory or absolute.
   * @param dst Target path relative to the current directory.
   * @returns The name of the file in the repository, which differs from `dst` if it already existed.
   * @throws `PermissionError`: If `src` is not a file of the uploads folder.
   */
  async upload(src: string, dst: string): Promise<string> {
    const uploaded = below(UPLOADS_DIR, Path.resolve(src))
    if (!uploaded || Path.dirname(uploaded) !== UPLOADS_DIR) {
      throw new PermissionError(`${src}: is not an uploaded file`)
    }

    const abspath = this.abspath(dst)
    const dirname = Path.dirname(abspath)
    const basename = Path.basename(abspath)
    const pathWithNewName = uniquifyFileName(dirname, basename)
    await fs.promises.rename(uploaded, pathWithNewName)
    await this.commit(`upload ${dst}`)
    const parts = pathWithNewName.split(/[/\\]/)
    const fileName = parts.pop()
    return fileName === undefined ? '' : fileName // return '' if cannot parse the new name should not append
  }

  // Git

  async commit(message: string): Promise<boolean> {
    if (this.ignoreCommits) return false

    const status = await git.statusMatrix(this.repo)
    const toAdd = status.filter(([, , worktreeStatus]) => worktreeStatus).map(([filepath]) => filepath)
    const toRemove = status.filter(([, , worktreeStatus]) => !worktreeStatus).map(([filepath]) => filepath)

    if (toAdd.length) await git.add({ ...this.repo, filepath: toAdd })
    for (const filepath of toRemove) {
      await git.remove({ ...this.repo, filepath })
    }

    await git.commit({
      ...this.repo,
      message,
      author: this.user,
      committer: this.user,
    })

    return true
  }

  async bundle(version = LATEST) {
    return await withTempFile(
      async (path) => {
        const client = await this.gitClient(this.root)
        await client.raw('bundle', 'create', path, 'HEAD', version === LATEST ? DEFAULT_BRANCH : 'latest')
        return path
      },
      { prefix: 'bundles', suffix: '.git', cleanup: false }
    )
  }

  async mergeBundle(name: string) {
    const client = await this.gitClient(this.repo.dir)
    await client.pull(['--rebase', Path.join(BUNDLES_DIR, `${name}.git`)])
  }

  async copy(to: Repo) {
    try {
      const client = await this.gitClient(this.root)
      await client.raw('bundle', 'create', Path.join(BUNDLES_DIR, `${this.resource}.git`), 'HEAD', 'main')
      await to.mergeBundle(this.resource)
      await fs.promises.rm(Path.join(BUNDLES_DIR, `${this.resource}.git`))
    } catch (error) {
      console.error('Failed to merge bundle', error)
      throw error
    }
  }

  async archive(path = ROOT, version = LATEST) {
    version = version === LATEST ? 'HEAD' : version
    const treeish = path === ROOT ? version : `${version}:${path}`
    return withTempFile(
      async (tmppath) => {
        const client = await this.gitClient(this.repo.dir)
        await client.raw(['archive', '-o', tmppath, treeish])
        return tmppath
      },
      { prefix: 'archives', suffix: '.zip', cleanup: false }
    )
  }

  async search(options: { query: string; matchWord?: boolean; matchCase?: boolean; useRegex?: boolean }) {
    if (!options.query) {
      throw new TypeError('query is required')
    }

    const { query, matchCase, matchWord, useRegex } = options

    const args: string[] = []

    args.push('-I') // no binary files

    if (!useRegex) {
      args.push('-F')
    }

    if (matchWord) {
      args.push('-w')
    }

    if (!matchCase) {
      args.push('-i')
    }

    const client = await this.gitClient(this.root)
    return client.grep(query, args)
  }

  async versions(): Promise<FileVersions> {
    const client = await this.gitClient(this.repo.dir)
    const tags = await client.tags({
      '--format': '%(refname:lstrip=2) %(taggername) %(taggeremail) %(creatordate:iso-strict) %(subject)',
    })

    const parse = (tag: string): FileVersion => {
      const [name, taggerName, taggerEmail, createdAt, ...message] = tag.split(' ')
      return {
        tag: name,
        tagger: {
          name: taggerName,
          email: taggerEmail,
        },
        createdAt: createdAt,
        message: message.join(' '),
      }
    }

    return {
      all: tags.all.map(parse).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
      latest: tags.latest ? parse(tags.latest) : undefined,
    }
  }

  async release(name: string, message: string): Promise<void> {
    await git.annotatedTag({
      ...this.repo,
      message,
      ref: name,
      tagger: this.user,
    })
  }

  async describe(): Promise<string> {
    const client = await this.gitClient(this.root)
    return client.raw('describe', '--always')
  }

  async withNoCommit<T = unknown>(consumer: () => Promise<T>): Promise<T> {
    this.ignoreCommits = true
    try {
      return await consumer()
    } finally {
      this.ignoreCommits = false
    }
  }

  /**
   * The absolute form of `path`, relative to the repository or already absolute.
   * @throws `PermissionError` if it leads outside the repository or into its git directory.
   */
  private abspath(path = ROOT, authorizeRoot = false) {
    path = (path || ROOT).trim()

    if (path === ROOT || (authorizeRoot && Path.resolve(this.root, path) === this.root)) {
      if (authorizeRoot) return this.root
      throw new PermissionError('path should not points to root.')
    }

    // Resolved first: `..` segments must not survive the check, even in an absolute path
    const abspath = Path.resolve(this.root, path)
    if (!isInside(this.root, abspath) || isInGitDir(this.root, abspath) || this.linksAway(abspath)) {
      throw new PermissionError(`${path}: points to an invalid file`)
    }
    return abspath
  }

  /** Whether a symbolic link on the way to `abspath` leads outside the repository or into its git directory. */
  private linksAway(abspath: string): boolean {
    let existing = abspath
    while (existing !== this.root && !exists(existing)) {
      existing = Path.dirname(existing)
    }
    if (existing === this.root) return false

    try {
      const root = fs.realpathSync(this.root)
      const target = fs.realpathSync(existing)
      return (target !== root && !isInside(root, target)) || isInGitDir(root, target)
    } catch {
      return true // a link to nothing: writing to it would create its target
    }
  }

  private checkEntries(dstpath: string, entries: AdmZip.IZipEntry[]): void {
    entries.forEach(({ entryName }) => {
      // The name under which AdmZip writes the entry: `\` read as `/`, `..` stopping at the destination
      const written = Path.posix.normalize(`/${entryName.split('\\').join('/')}`)
      this.abspath(Path.join(dstpath, written), true)
    })
  }

  async log() {
    const tags = await git.listTags({ ...this.repo })
    const commitsTags = await Promise.all(
      tags.map(async (tag) => {
        const tagOid = await git.resolveRef({ ...this.repo, ref: 'tags/' + tag })
        const tagCommit = await git.readTag({ ...this.repo, oid: tagOid })
        return { tag, commit: tagCommit.tag.object }
      })
    )
    const commits: GitLogResult[] = (
      await git.log({
        ...this.repo,
      })
    ).map((commit) => ({ ...commit, tags: [] }))
    commitsTags.forEach((commitTag) => {
      const commit = commits.find((c) => c.oid === commitTag.commit)
      if (commit) {
        commit.tags.push(commitTag.tag)
      }
    })
    commits[0].tags.push('latest')
    return commits
  }

  async getCurrentBranch() {
    const client = await this.gitClient(this.root)
    return (await client.branch()).current
  }

  async checkout(branch: string) {
    const client = await this.gitClient(this.root)
    await client.checkout(branch)
  }

  async checkoutTag(tag: string) {
    const client = await this.gitClient(this.root)
    await client.checkout('tags/' + tag, ['-f'])
  }

  async moveTag(tag: string) {
    const client = await this.gitClient(this.root)
    await client.raw('tag', '-f', tag, 'HEAD')
  }

  async checkoutLocalBranch(branch: string) {
    const client = await this.gitClient(this.root)
    await client.checkoutLocalBranch(branch)
  }

  async deleteLocalBranch(branch: string) {
    const client = await this.gitClient(this.root)
    await client.deleteLocalBranch(branch, true)
  }
}
