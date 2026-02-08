<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import ImageGrid from './components/ImageGrid.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import TagChipsEditor from './components/TagChipsEditor.vue'
import ImageCropper from './components/ImageCropper.vue'
import ImageViewer from './components/ImageViewer.vue'
import { buildPrompt, promptPresets } from './lib/presets'
import { idbDelete, idbGetAllWithPrefix, idbSetOne } from './lib/idb'
import {
  ensureDir,
  fileToDataUrl,
  listImagesInDirectory,
  safeBasename,
  writeTextFile,
} from './lib/fsAccess'
import { callOpenAIChatVision } from './lib/openaiVision'
import { parseTagsFromModelText } from './lib/tagParse'

type LabelState = {
  tags: string[]
  updatedAt: number
}

type CropState = {
  data: unknown
  updatedAt: number
}

const ui = reactive({
  toast: '' as string,
  isBusy: false,
  isBatching: false,
  batchProgress: 0,
  batchTotal: 0,
})

const activeTab = ref<'label' | 'crop'>((localStorage.getItem('il_tab') as any) ?? 'label')
watch(activeTab, (v) => localStorage.setItem('il_tab', v))

const projectName = ref<string>(localStorage.getItem('il_projectName') ?? '默认项目')
watch(projectName, (v) => localStorage.setItem('il_projectName', v))

const images = ref<Array<Awaited<ReturnType<typeof listImagesInDirectory>>[number]>>([])
const selectedIndex = ref(0)
const imageDirHandle = ref<FileSystemDirectoryHandle | null>(null)
const outputDirHandle = ref<FileSystemDirectoryHandle | null>(null)
const searchQuery = ref('')
const statusFilter = ref<'all' | 'untagged' | 'tagged' | 'cropped'>(
  (localStorage.getItem('il_statusFilter') as any) ?? 'all',
)
watch(statusFilter, (v) => localStorage.setItem('il_statusFilter', v))

const settings = reactive({
  apiBase: localStorage.getItem('il_apiBase') ?? 'http://localhost:8000',
  apiKey: localStorage.getItem('il_apiKey') ?? '',
  presetId: localStorage.getItem('il_presetId') ?? promptPresets[0]?.id ?? 'generic-cn',
  model: localStorage.getItem('il_model') ?? 'qwen2.5-vl',
  triggerWord: localStorage.getItem('il_triggerWord') ?? '#标签',
  temperature: Number(localStorage.getItem('il_temperature') ?? '0.2'),
  maxTokens: Number(localStorage.getItem('il_maxTokens') ?? '512'),
  customSystem: localStorage.getItem('il_customSystem') ?? promptPresets[0]?.system ?? '',
  customUser: localStorage.getItem('il_customUser') ?? promptPresets[0]?.user ?? '',
})
watch(
  () => ({ ...settings }),
  (v) => {
    localStorage.setItem('il_apiBase', v.apiBase)
    localStorage.setItem('il_apiKey', v.apiKey)
    localStorage.setItem('il_presetId', v.presetId)
    localStorage.setItem('il_model', v.model)
    localStorage.setItem('il_triggerWord', v.triggerWord)
    localStorage.setItem('il_temperature', String(v.temperature))
    localStorage.setItem('il_maxTokens', String(v.maxTokens))
    localStorage.setItem('il_customSystem', v.customSystem)
    localStorage.setItem('il_customUser', v.customUser)
  },
  { deep: true },
)

const labels = reactive<Record<string, LabelState>>({})
const crops = reactive<Record<string, CropState>>({})
const sidecarTxt = reactive<Record<string, string>>({})

const fsApiAvailable = typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function'
const isFileProtocol = typeof window !== 'undefined' && window.location?.protocol === 'file:'

type CropperExpose = { getData: () => any | null; clear: () => void; toBlob: () => Promise<Blob> }
const cropperRef = ref<CropperExpose | null>(null)

const currentImage = computed(() => images.value[selectedIndex.value] ?? null)
const currentKey = computed(() =>
  currentImage.value ? `${projectName.value}::${currentImage.value.relativePath}` : '',
)
const currentFileName = computed(() => (currentImage.value ? safeBasename(currentImage.value.relativePath) : ''))
const currentSidecarName = computed(() => (currentImage.value ? getSidecarTxtName(currentImage.value.relativePath) : ''))
const currentSidecarText = computed(() => (currentImage.value ? sidecarTxt[currentImage.value.relativePath] ?? '' : ''))

const filteredImages = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = images.value.filter((it) => {
    const k = `${projectName.value}::${it.relativePath}`
    const hasTags = !!labels[k]?.tags?.length
    const hasCrop = !!crops[k]?.data
    if (statusFilter.value === 'untagged' && hasTags) return false
    if (statusFilter.value === 'tagged' && !hasTags) return false
    if (statusFilter.value === 'cropped' && !hasCrop) return false
    if (!q) return true
    const t = labels[k]?.tags?.join(' ') ?? ''
    return it.relativePath.toLowerCase().includes(q) || t.toLowerCase().includes(q)
  })
  return list
})

async function loadSidecarFor(relativePath: string) {
  try {
    await syncFromSidecarIfEmpty(relativePath)
    const text = await readSidecarTxt(relativePath)
    if (text != null) sidecarTxt[relativePath] = text
  } catch (e) {
    toast((e as Error)?.message ?? '读取标签文件失败')
  }
}

function toast(message: string) {
  ui.toast = message
  window.clearTimeout((toast as any)._t)
  ;(toast as any)._t = window.setTimeout(() => (ui.toast = ''), 2400)
}

function clearProjectCache() {
  for (const k of Object.keys(labels)) delete labels[k]
  for (const k of Object.keys(crops)) delete crops[k]
  for (const k of Object.keys(sidecarTxt)) delete sidecarTxt[k]
}

function getSidecarTxtName(imageRelativePath: string) {
  const base = safeBasename(imageRelativePath)
  const stem = base.replace(/\.[^./\\]+$/g, '')
  return `${stem}.txt`
}

async function getParentDirHandle(relativePath: string) {
  const root = imageDirHandle.value
  if (!root) return null
  const parts = relativePath.replaceAll('\\', '/').split('/').filter(Boolean)
  parts.pop()
  let cur: FileSystemDirectoryHandle = root
  for (const p of parts) {
    cur = await cur.getDirectoryHandle(p, { create: false })
  }
  return cur
}

async function readSidecarTxt(relativePath: string) {
  const dir = await getParentDirHandle(relativePath)
  if (!dir) return null
  const name = getSidecarTxtName(relativePath)
  try {
    const file = await (await dir.getFileHandle(name, { create: false })).getFile()
    return await file.text()
  } catch (e) {
    const n = (e as any)?.name
    if (n === 'NotFoundError') return null
    throw e
  }
}

async function writeSidecarTxt(relativePath: string, tags: string[]) {
  const dir = await getParentDirHandle(relativePath)
  if (!dir) return
  const content = tags.join('\n')
  await writeTextFile(dir, getSidecarTxtName(relativePath), content)
  sidecarTxt[relativePath] = content
}

async function syncFromSidecarIfEmpty(relativePath: string) {
  const key = `${projectName.value}::${relativePath}`
  if (labels[key]?.tags?.length) return
  const text = await readSidecarTxt(relativePath)
  if (text == null) return
  sidecarTxt[relativePath] = text
  const parsed = parseTagsFromModelText(text, '')
  if (!parsed.length) return
  await persistLabel(relativePath, { tags: parsed, updatedAt: Date.now() })
}

async function pickImagesDir() {
  try {
    if (!fsApiAvailable) {
      toast('当前浏览器不支持目录选择，请使用 Chromium 内核浏览器')
      return
    }
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' })
    ui.isBusy = true
    imageDirHandle.value = handle
    const list = await listImagesInDirectory(handle)
    images.value.forEach((it) => URL.revokeObjectURL(it.objectUrl))
    images.value = list
    selectedIndex.value = 0
    clearProjectCache()
    await loadPersisted()
    toast(`已加载 ${list.length} 张图片`)
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') toast('未选择目录')
  } finally {
    ui.isBusy = false
  }
}

async function pickOutputDir() {
  try {
    if (!fsApiAvailable) {
      toast('当前浏览器不支持目录选择，请使用 Chromium 内核浏览器')
      return
    }
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' })
    outputDirHandle.value = handle
    toast(`输出目录：${handle.name}`)
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') toast('未选择输出目录')
  }
}

async function loadPersisted() {
  const prefix = `${projectName.value}::`
  const persistedLabels = await idbGetAllWithPrefix<LabelState>('labels', prefix)
  for (const [key, value] of persistedLabels) labels[key] = value
  const persistedCrops = await idbGetAllWithPrefix<CropState>('crops', prefix)
  for (const [key, value] of persistedCrops) crops[key] = value
}

async function persistLabel(relativePath: string, state: LabelState) {
  const key = `${projectName.value}::${relativePath}`
  labels[key] = state
  await idbSetOne('labels', key, state)
  if (imageDirHandle.value) {
    try {
      await writeSidecarTxt(relativePath, state.tags)
    } catch (e) {
      const n = (e as any)?.name
      if (n === 'NotAllowedError' || n === 'SecurityError') {
        toast('写入同名TXT失败：请在目录授权中允许写入')
      }
    }
  }
}

async function persistCrop(relativePath: string, state: CropState | null) {
  const key = `${projectName.value}::${relativePath}`
  if (!state) {
    delete crops[key]
    await idbDelete('crops', key)
    return
  }
  crops[key] = state
  await idbSetOne('crops', key, state)
}

async function recognizeOne(relativePath: string) {
  if (!imageDirHandle.value) {
    toast('请先选择图片目录')
    return
  }
  const entry = images.value.find((x) => x.relativePath === relativePath)
  if (!entry) return

  ui.isBusy = true
  try {
    const file = await entry.handle.getFile()
    const imageDataUrl = await fileToDataUrl(file)
    const preset = (promptPresets.find((p) => p.id === settings.presetId) ?? promptPresets[0])!
    const fill = (t: string) =>
      t.replaceAll('{{triggerWord}}', settings.triggerWord).replaceAll('{{fileName}}', safeBasename(entry.relativePath))
    const { systemPrompt, userPrompt } =
      settings.presetId === 'custom'
        ? { systemPrompt: fill(settings.customSystem), userPrompt: fill(settings.customUser) }
        : buildPrompt(preset, { triggerWord: settings.triggerWord, fileName: safeBasename(entry.relativePath) })
    const text = await callOpenAIChatVision({
      apiBase: settings.apiBase,
      apiKey: settings.apiKey,
      model: settings.model,
      systemPrompt,
      userPrompt,
      imageDataUrl,
      temperature: settings.temperature,
      maxTokens: settings.maxTokens,
    })
    const tags = parseTagsFromModelText(text, settings.triggerWord)
    await persistLabel(relativePath, { tags, updatedAt: Date.now() })
    toast(tags.length ? `识别完成：${tags.join('，')}` : '识别完成：未解析到标签')
  } catch (e) {
    toast((e as Error)?.message ?? '识别失败')
  } finally {
    ui.isBusy = false
  }
}

let batchAbort: AbortController | null = null

async function recognizeBatchUntagged() {
  if (ui.isBatching) {
    batchAbort?.abort()
    return
  }
  if (!imageDirHandle.value) {
    toast('请先选择图片目录')
    return
  }

  const todo = images.value.filter((it) => {
    const key = `${projectName.value}::${it.relativePath}`
    return !(labels[key]?.tags?.length)
  })
  if (!todo.length) {
    toast('没有未标注图片')
    return
  }

  ui.isBatching = true
  ui.batchProgress = 0
  ui.batchTotal = todo.length
  batchAbort = new AbortController()

  try {
    for (const it of todo) {
      if (batchAbort.signal.aborted) break
      await recognizeOne(it.relativePath)
      ui.batchProgress += 1
      await new Promise((r) => setTimeout(r, 40))
    }
  } finally {
    ui.isBatching = false
    batchAbort = null
  }
}

async function exportLabels() {
  if (!outputDirHandle.value) {
    toast('请先选择输出目录')
    return
  }
  if (!images.value.length) {
    toast('没有图片可导出')
    return
  }

  ui.isBusy = true
  try {
    const project = projectName.value
    const exportedAt = new Date().toISOString()
    const labelsMap: Record<string, { tags: string[]; updatedAt: number }> = {}
    for (const it of images.value) {
      const key = `${project}::${it.relativePath}`
      if (labels[key]?.tags?.length) labelsMap[it.relativePath] = labels[key]
    }
    await writeTextFile(
      outputDirHandle.value,
      'labels.json',
      JSON.stringify(
        {
          project,
          imageRootName: imageDirHandle.value?.name ?? '',
          exportedAt,
          labels: labelsMap,
        },
        null,
        2,
      ),
    )

    const csvRows = ['relativePath,tags,updatedAt']
    for (const [p, v] of Object.entries(labelsMap)) {
      const tagText = v.tags.map((x) => x.replaceAll('"', '""')).join('|')
      csvRows.push(`"${p.replaceAll('"', '""')}","${tagText}",${v.updatedAt}`)
    }
    await writeTextFile(outputDirHandle.value, 'labels.csv', csvRows.join('\n'))
    toast('已导出 labels.json / labels.csv')
  } catch (e) {
    toast((e as Error)?.message ?? '导出失败')
  } finally {
    ui.isBusy = false
  }
}

async function onSelectRelativePath(relativePath: string) {
  const idx = images.value.findIndex((x) => x.relativePath === relativePath)
  if (idx >= 0) selectedIndex.value = idx
  await loadSidecarFor(relativePath)
}

async function onUpdateTags(tags: string[]) {
  if (!currentImage.value) return
  await persistLabel(currentImage.value.relativePath, { tags, updatedAt: Date.now() })
}

async function onSaveCrop(data: unknown) {
  if (!currentImage.value) return
  await persistCrop(currentImage.value.relativePath, { data, updatedAt: Date.now() })
  toast('已保存裁剪设置')
}

async function onClearCrop() {
  if (!currentImage.value) return
  await persistCrop(currentImage.value.relativePath, null)
  toast('已清除裁剪设置')
}

async function onSaveCropFromRef() {
  if (!currentImage.value) return
  const data = cropperRef.value?.getData?.()
  if (!data) {
    toast('裁剪器未就绪')
    return
  }
  await onSaveCrop(data)
}

async function onClearCropFromRef() {
  cropperRef.value?.clear?.()
  await onClearCrop()
}

async function exportCroppedCurrentFromRef() {
  if (!currentImage.value) return
  try {
    const blob = await cropperRef.value?.toBlob?.()
    if (!blob) return
    await exportCroppedCurrent(blob)
  } catch (e) {
    toast((e as Error)?.message ?? '导出裁剪图失败')
  }
}

async function exportCroppedCurrent(blob: Blob) {
  if (!outputDirHandle.value) {
    toast('请先选择输出目录')
    return
  }
  if (!currentImage.value) return

  ui.isBusy = true
  try {
    const cropsDir = await ensureDir(outputDirHandle.value, 'crops')
    const name = safeBasename(currentImage.value.relativePath)
    const outName = name.replace(/\.[a-z0-9]+$/i, '') + '_crop.png'
    const fileHandle = await cropsDir.getFileHandle(outName, { create: true })
    const writable = await fileHandle.createWritable()
    await writable.write(blob)
    await writable.close()
    toast(`已写入 crops/${outName}`)
  } catch (e) {
    toast((e as Error)?.message ?? '导出裁剪图失败')
  } finally {
    ui.isBusy = false
  }
}

function moveSelection(delta: number) {
  const cur = currentImage.value
  if (!cur) return
  const list = filteredImages.value
  const idxInFiltered = list.findIndex((x) => x.relativePath === cur.relativePath)
  if (idxInFiltered < 0) return
  const next = Math.min(Math.max(idxInFiltered + delta, 0), list.length - 1)
  const nextPath = list[next]?.relativePath
  if (!nextPath) return
  const idx = images.value.findIndex((x) => x.relativePath === nextPath)
  if (idx >= 0) selectedIndex.value = idx
}

function onKeydown(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  const tag = t?.tagName?.toLowerCase?.() ?? ''
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t as any)?.isContentEditable) return
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    moveSelection(-1)
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    moveSelection(1)
  } else if (e.key === 'Home') {
    e.preventDefault()
    moveSelection(-999999)
  } else if (e.key === 'End') {
    e.preventDefault()
    moveSelection(999999)
  } else if (e.key === 'Enter') {
    if (activeTab.value === 'label' && currentImage.value) recognizeOne(currentImage.value.relativePath)
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown, { passive: false }))
watch(
  projectName,
  async () => {
    clearProjectCache()
    if (images.value.length) await loadPersisted()
  },
  { flush: 'post' },
)
watch(
  () => currentImage.value?.relativePath ?? '',
  async (p) => {
    if (!p) return
    await loadSidecarFor(p)
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown as any)
  images.value.forEach((it) => URL.revokeObjectURL(it.objectUrl))
})
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <div class="mark" aria-hidden="true"></div>
        <div class="title">
          <div class="name">图像数据集打标</div>
          <div class="sub">本地目录 · 浏览器端处理 · OpenAI类VL接口</div>
        </div>
      </div>

      <div class="actions">
        <button class="btn" :disabled="ui.isBusy" @click="pickImagesDir">选择图片目录</button>
        <button class="btn" :disabled="ui.isBusy" @click="pickOutputDir">选择输出目录</button>
        <button class="btn primary" :disabled="ui.isBusy" @click="exportLabels">导出标签</button>
      </div>
    </header>

    <main class="layout">
      <aside class="panel left">
        <div class="panelHeader">
          <div class="hgroup">
            <div class="h">图库</div>
            <div class="meta">{{ filteredImages.length }} / {{ images.length }}</div>
          </div>
          <div class="filters">
            <input v-model="searchQuery" class="input" placeholder="搜索路径或标签…" />
            <div class="seg">
              <button class="segBtn" :class="{ active: statusFilter === 'all' }" @click="statusFilter = 'all'">
                全部
              </button>
              <button class="segBtn" :class="{ active: statusFilter === 'untagged' }" @click="statusFilter = 'untagged'">
                未标注
              </button>
              <button class="segBtn" :class="{ active: statusFilter === 'tagged' }" @click="statusFilter = 'tagged'">
                已标注
              </button>
              <button class="segBtn" :class="{ active: statusFilter === 'cropped' }" @click="statusFilter = 'cropped'">
                已裁剪
              </button>
            </div>
          </div>
          <div v-if="!fsApiAvailable" class="warn">目录选择需要 Chromium 内核浏览器</div>
          <div v-if="isFileProtocol" class="warn">当前为 file:// 打开，建议用 start-dist.bat 启动本地服务</div>
        </div>

        <ImageGrid
          class="fill"
          :items="filteredImages"
          :active-relative-path="currentImage?.relativePath ?? ''"
          :project="projectName"
          :labels="labels"
          :crops="crops"
          @select="onSelectRelativePath"
        />
      </aside>

      <section class="panel center">
        <div class="panelHeader centerHeader">
          <div class="tabs">
            <button class="tab" :class="{ active: activeTab === 'label' }" @click="activeTab = 'label'">图像打标</button>
            <button class="tab" :class="{ active: activeTab === 'crop' }" @click="activeTab = 'crop'">裁剪导出</button>
          </div>
          <div class="centerActions">
            <template v-if="activeTab === 'label'">
              <button
                class="btn"
                :disabled="!currentImage || ui.isBusy"
                @click="currentImage && recognizeOne(currentImage.relativePath)"
              >
                识别当前 (Enter)
              </button>
              <button class="btn" :disabled="ui.isBusy" @click="recognizeBatchUntagged">
                {{ ui.isBatching ? '停止批量' : '批量识别未标注' }}
                <span v-if="ui.isBatching" class="mini">{{ ui.batchProgress }}/{{ ui.batchTotal }}</span>
              </button>
            </template>
            <template v-else>
              <button class="btn" :disabled="!currentImage || ui.isBusy" @click="onSaveCropFromRef">保存裁剪</button>
              <button class="btn" :disabled="!currentImage || ui.isBusy" @click="onClearCropFromRef">清除裁剪</button>
              <button class="btn primary" :disabled="!currentImage || ui.isBusy" @click="exportCroppedCurrentFromRef">
                导出裁剪图
              </button>
            </template>
          </div>
        </div>
        <div v-if="ui.isBatching" class="progress">
          <div
            class="bar"
            :style="{ width: ui.batchTotal ? `${Math.round((ui.batchProgress / ui.batchTotal) * 100)}%` : '0%' }"
          ></div>
        </div>

        <div class="preview fill">
          <div v-if="!currentImage" class="empty">
            <div class="emptyTitle">选择一个本地图片目录开始</div>
            <div class="emptyHint">支持 jpg / png / webp / bmp / gif</div>
          </div>
          <div v-else class="previewInner">
            <ImageViewer
              v-if="activeTab === 'label'"
              :src="currentImage.objectUrl"
              :alt="currentImage.relativePath"
            />
            <ImageCropper v-else ref="cropperRef" :src="currentImage.objectUrl" :saved-crop="crops[currentKey]?.data ?? null" />
          </div>
        </div>
      </section>

      <aside class="panel right">
        <div class="panelHeader">
          <div class="hgroup">
            <div class="h">标签</div>
            <div class="meta">{{ projectName }}</div>
          </div>
        </div>

        <div class="rightBody fill">
          <div class="field">
            <div class="label">项目名</div>
            <input v-model="projectName" class="input" />
          </div>

          <template v-if="activeTab === 'label'">
            <div class="field">
              <div class="label">文件名</div>
              <div class="note">
                <div>{{ currentFileName || '—' }}</div>
                <div v-if="currentImage" class="noteSub">{{ currentImage.relativePath }}</div>
              </div>
            </div>
            <div class="field">
              <div class="label">同名标签文件（{{ currentSidecarName }}）</div>
              <div v-if="currentImage" class="note pre">{{ currentSidecarText || '（未找到同名txt，将在保存标签后自动生成）' }}</div>
              <div v-else class="note">—</div>
            </div>
            <div class="field">
              <div class="label">当前图片标签</div>
              <TagChipsEditor
                :model-value="currentImage ? labels[currentKey]?.tags ?? [] : []"
                :disabled="!currentImage"
                @update:model-value="onUpdateTags"
              />
            </div>
            <SettingsPanel v-model="settings" />
          </template>

          <template v-else>
            <div class="field">
              <div class="label">裁剪状态</div>
              <div class="note">
                <span v-if="currentImage && crops[currentKey]?.data">已保存</span>
                <span v-else>未保存</span>
              </div>
            </div>
            <div class="field">
              <div class="label">导出位置</div>
              <div class="note">
                <span v-if="outputDirHandle">crops/（{{ outputDirHandle.name }}）</span>
                <span v-else>请先选择输出目录</span>
              </div>
            </div>
            <div class="field">
              <div class="label">快捷键</div>
              <div class="note">↑/↓ 切图 · Home/End 快速跳转</div>
            </div>
          </template>
        </div>
      </aside>
    </main>

    <div v-if="ui.toast" class="toast">{{ ui.toast }}</div>
  </div>
</template>
