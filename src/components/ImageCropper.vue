<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Cropper from 'cropperjs'
import 'cropperjs/dist/cropper.css'

const props = defineProps<{
  src: string
  savedCrop: unknown | null
}>()

const imgRef = ref<HTMLImageElement | null>(null)
let cropper: Cropper | null = null

function ensureCropper() {
  if (!imgRef.value) return
  cropper?.destroy()
  cropper = new Cropper(imgRef.value, {
    viewMode: 1,
    dragMode: 'crop',
    autoCropArea: 0.9,
    background: false,
    movable: true,
    zoomable: true,
    rotatable: false,
    scalable: false,
    responsive: true,
    restore: false,
    guides: true,
    center: true,
    highlight: false,
  })
}

async function syncSavedCrop() {
  if (!cropper) return
  const v = props.savedCrop
  if (!v) return
  try {
    cropper.setData(v as any)
  } catch {
    return
  }
}

watch(
  () => props.src,
  async () => {
    await nextTick()
    ensureCropper()
    await nextTick()
    await syncSavedCrop()
  },
  { immediate: true },
)

watch(
  () => props.savedCrop,
  async () => {
    await nextTick()
    await syncSavedCrop()
  },
)

function getData() {
  if (!cropper) return null
  return cropper.getData(true)
}

function clear() {
  cropper?.clear()
}

async function toBlob(): Promise<Blob> {
  if (!cropper) throw new Error('裁剪器未就绪')
  const canvas = cropper.getCroppedCanvas({
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillColor: '#00000000',
  })
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b: Blob | null) => (b ? resolve(b) : reject(new Error('导出失败'))), 'image/png'),
  )
}

defineExpose({ getData, clear, toBlob })

onMounted(() => ensureCropper())
onBeforeUnmount(() => cropper?.destroy())
</script>

<template>
  <div class="wrap">
    <div class="stage">
      <img ref="imgRef" class="img" :src="src" alt="preview" />
    </div>
  </div>
</template>

<style scoped>
.wrap {
  height: 100%;
  display: grid;
}

.stage {
  height: 100%;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(0, 0, 0, 0.18);
  overflow: hidden;
  display: grid;
}

.img {
  max-width: 100%;
  display: block;
}

:deep(.cropper-container) {
  width: 100% !important;
  height: 100% !important;
}
</style>
