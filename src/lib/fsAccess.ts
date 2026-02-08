export type ImageEntry = {
  relativePath: string
  handle: FileSystemFileHandle
  objectUrl: string
  size: number
  type: string
  lastModified: number
}

const IMG_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif'])

function isImageFileName(name: string) {
  const lower = name.toLowerCase()
  const dot = lower.lastIndexOf('.')
  if (dot < 0) return false
  return IMG_EXT.has(lower.slice(dot))
}

export function safeBasename(p: string) {
  const s = p.replaceAll('\\', '/')
  const idx = s.lastIndexOf('/')
  return idx >= 0 ? s.slice(idx + 1) : s
}

export async function listImagesInDirectory(dir: FileSystemDirectoryHandle): Promise<ImageEntry[]> {
  const out: ImageEntry[] = []

  async function walk(handle: FileSystemDirectoryHandle, prefix: string) {
    for await (const [name, entry] of handle.entries()) {
      if (entry.kind === 'directory') {
        await walk(entry, prefix ? `${prefix}/${name}` : name)
        continue
      }
      if (!isImageFileName(name)) continue
      const file = await entry.getFile()
      const relativePath = prefix ? `${prefix}/${name}` : name
      out.push({
        relativePath,
        handle: entry,
        objectUrl: URL.createObjectURL(file),
        size: file.size,
        type: file.type,
        lastModified: file.lastModified,
      })
    }
  }

  await walk(dir, '')
  out.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'zh-Hans-CN'))
  return out
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

export async function ensureDir(root: FileSystemDirectoryHandle, path: string): Promise<FileSystemDirectoryHandle> {
  const parts = path.split('/').filter(Boolean)
  let cur = root
  for (const p of parts) cur = await cur.getDirectoryHandle(p, { create: true })
  return cur
}

export async function writeTextFile(dir: FileSystemDirectoryHandle, filename: string, content: string) {
  const fileHandle = await dir.getFileHandle(filename, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(content)
  await writable.close()
}

