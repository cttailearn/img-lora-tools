<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { safeBasename } from '../lib/fsAccess'
import type { ImageEntry } from '../lib/fsAccess'

type LabelState = { tags: string[]; updatedAt: number }
type CropState = { data: unknown; updatedAt: number }

const props = defineProps<{
  items: ImageEntry[]
  activeRelativePath: string
  project: string
  labels: Record<string, LabelState | undefined>
  crops: Record<string, CropState | undefined>
}>()

const emit = defineEmits<{ (e: 'select', relativePath: string): void }>()

const rootRef = ref<HTMLDivElement | null>(null)

const keyed = computed(() =>
  props.items.map((it) => {
    const key = `${props.project}::${it.relativePath}`
    const tags = props.labels[key]?.tags ?? []
    const tagCount = tags.length ?? 0
    const hasCrop = !!props.crops[key]?.data
    return {
      ...it,
      fileName: safeBasename(it.relativePath),
      tagCount,
      tagsPreview: tags.slice(0, 6).join(' · '),
      hasCrop,
    }
  }),
)

function onClick(relativePath: string) {
  emit('select', relativePath)
}

watch(
  () => props.activeRelativePath,
  async (v) => {
    if (!v) return
    await nextTick()
    const root = rootRef.value
    if (!root) return
    const el = root.querySelector(`[data-rel="${CSS.escape(v)}"]`) as HTMLElement | null
    if (!el) return
    el.scrollIntoView({ block: 'nearest' })
  },
)
</script>

<template>
  <div ref="rootRef" class="grid">
    <button
      v-for="it in keyed"
      :key="it.relativePath"
      class="cell"
      :class="{ active: it.relativePath === activeRelativePath }"
      @click="onClick(it.relativePath)"
      :title="it.relativePath"
      :data-rel="it.relativePath"
    >
      <div class="corner" v-if="it.hasCrop" title="已保存裁剪"></div>
      <img class="thumb" :src="it.objectUrl" :alt="it.relativePath" loading="lazy" />
      <div class="bar">
        <div class="meta">
          <div class="name">{{ it.fileName }}</div>
          <div class="tags" v-if="it.tagsPreview">{{ it.tagsPreview }}</div>
          <div class="path" v-else>{{ it.relativePath }}</div>
        </div>
        <div class="badge" :class="{ ok: it.tagCount > 0 }">{{ it.tagCount || 0 }}</div>
      </div>
    </button>
  </div>
</template>

<style scoped>
.grid {
  height: 100%;
  min-height: 0;
  padding: 10px;
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}

.cell {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  padding: 0;
  background: rgba(0, 0, 0, 0.18);
  cursor: pointer;
  overflow: hidden;
  text-align: left;
  transition:
    transform 120ms ease,
    border-color 120ms ease,
    background 120ms ease;
  position: relative;
}

.cell:hover {
  transform: translateY(-1px);
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.24);
}

.cell.active {
  border-color: rgba(48, 213, 200, 0.55);
  box-shadow: 0 18px 46px rgba(48, 213, 200, 0.09);
}

.thumb {
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  display: block;
  background: rgba(255, 255, 255, 0.04);
}

.corner {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: rgba(48, 213, 200, 0.95);
  box-shadow:
    0 0 0 2px rgba(0, 0, 0, 0.4),
    0 14px 38px rgba(48, 213, 200, 0.18);
  z-index: 2;
}

.bar {
  padding: 10px 10px 9px;
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  align-items: center;
}

.meta {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.name {
  font-size: 12px;
  font-weight: 680;
  color: rgba(255, 255, 255, 0.9);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.path {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.76);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tags {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.6);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  font-size: 11px;
  min-width: 26px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.72);
  background: rgba(255, 255, 255, 0.05);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.badge.ok {
  border-color: rgba(247, 184, 75, 0.35);
  color: rgba(247, 184, 75, 0.95);
  background: rgba(247, 184, 75, 0.08);
}

@media (max-width: 980px) {
  .grid {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }
}
</style>
