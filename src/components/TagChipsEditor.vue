<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  modelValue: string[]
  disabled?: boolean
}>()

const emit = defineEmits<{ (e: 'update:model-value', value: string[]): void }>()

const input = ref('')
const bulk = ref('')

const normalized = computed(() => (props.modelValue ?? []).map((x) => x.trim()).filter(Boolean))

watch(
  () => props.modelValue,
  (v) => {
    bulk.value = (v ?? []).join('\n')
  },
  { immediate: true },
)

function normalizeTag(t: string) {
  return t
    .trim()
    .replaceAll('\u200b', '')
    .replace(/^[#\-\*\u2022\s]+/g, '')
    .replace(/[，、;；]+$/g, '')
}

function commit(list: string[]) {
  const out: string[] = []
  const seen = new Set<string>()
  for (const t of list.map(normalizeTag).filter(Boolean)) {
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  emit('update:model-value', out.slice(0, 64))
}

function addFromInput() {
  const v = input.value.trim()
  if (!v) return
  const parts = v.split(/[,，、;；|\n]+/g).map(normalizeTag).filter(Boolean)
  input.value = ''
  commit([...normalized.value, ...parts])
}

function removeTag(t: string) {
  commit(normalized.value.filter((x) => x !== t))
}

function applyBulk() {
  const parts = bulk.value
    .replaceAll('\r', '\n')
    .split(/[\n,，、;；|]+/g)
    .map(normalizeTag)
    .filter(Boolean)
  commit(parts)
}
</script>

<template>
  <div class="wrap" :class="{ disabled: !!disabled }">
    <div class="chips">
      <button v-for="t in normalized" :key="t" class="chip" type="button" :disabled="disabled" @click="removeTag(t)">
        <span class="txt">{{ t }}</span>
        <span class="x">×</span>
      </button>
      <div v-if="!normalized.length" class="placeholder">暂无标签</div>
    </div>

    <div class="row">
      <input
        v-model="input"
        class="input"
        :disabled="disabled"
        placeholder="输入标签，回车添加（支持逗号/换行批量）"
        @keydown.enter.prevent="addFromInput"
      />
      <button class="btn" type="button" :disabled="disabled" @click="addFromInput">添加</button>
    </div>

    <div class="bulk">
      <textarea v-model="bulk" class="ta" :disabled="disabled" spellcheck="false"></textarea>
      <button class="btn" type="button" :disabled="disabled" @click="applyBulk">应用文本</button>
    </div>
  </div>
</template>

<style scoped>
.wrap {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.16);
  padding: 10px;
}

.wrap.disabled {
  opacity: 0.62;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 38px;
  align-items: center;
}

.placeholder {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
}

.chip {
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.84);
  padding: 6px 10px;
  cursor: pointer;
  display: inline-flex;
  gap: 8px;
  align-items: center;
  max-width: 100%;
}

.chip:hover {
  border-color: rgba(255, 92, 124, 0.5);
  background: rgba(255, 92, 124, 0.08);
}

.txt {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
}

.x {
  opacity: 0.7;
  font-size: 12px;
}

.row {
  display: grid;
  grid-template-columns: 1fr 84px;
  gap: 10px;
  margin-top: 10px;
}

.input {
  height: 36px;
  padding: 0 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.18);
  outline: none;
}

.input:focus {
  border-color: rgba(48, 213, 200, 0.5);
}

.btn {
  height: 36px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  cursor: pointer;
}

.btn:hover {
  border-color: rgba(255, 255, 255, 0.22);
}

.bulk {
  margin-top: 10px;
  display: grid;
  gap: 10px;
}

.ta {
  width: 100%;
  min-height: 128px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.18);
  outline: none;
  resize: vertical;
}

.ta:focus {
  border-color: rgba(48, 213, 200, 0.5);
}
</style>

