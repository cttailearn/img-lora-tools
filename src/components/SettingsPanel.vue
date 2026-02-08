<script setup lang="ts">
import { computed } from 'vue'
import { buildPrompt, promptPresets } from '../lib/presets'

type Settings = {
  apiBase: string
  apiKey: string
  presetId: string
  model: string
  triggerWord: string
  temperature: number
  maxTokens: number
  customSystem: string
  customUser: string
}

const props = defineProps<{ modelValue: Settings }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: Settings): void }>()

const s = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const preset = computed(() => (promptPresets.find((p) => p.id === s.value.presetId) ?? promptPresets[0])!)
const promptPreview = computed(() => {
  if (s.value.presetId !== 'custom')
    return buildPrompt(preset.value, { triggerWord: s.value.triggerWord, fileName: 'example.jpg' })
  const fill = (t: string) => t.replaceAll('{{triggerWord}}', s.value.triggerWord).replaceAll('{{fileName}}', 'example.jpg')
  return { systemPrompt: fill(s.value.customSystem), userPrompt: fill(s.value.customUser) }
})
</script>

<template>
  <div class="card">
    <div class="hd">
      <div class="title">模型与提示词</div>
      <div class="hint">请求直接从浏览器发出，请使用同源/允许CORS的接口地址</div>
    </div>

    <div class="grid">
      <div class="field">
        <div class="label">接口地址 (apiBase)</div>
        <input v-model="s.apiBase" class="input" placeholder="例如 http://localhost:8000" />
      </div>

      <div class="field">
        <div class="label">API Key（可留空）</div>
        <input v-model="s.apiKey" class="input" placeholder="Bearer token" />
      </div>

      <div class="field">
        <div class="label">模型名 (model)</div>
        <input v-model="s.model" class="input" placeholder="例如 qwen2.5-vl / gpt-4.1-mini" />
      </div>

      <div class="field">
        <div class="label">提示词模板</div>
        <select v-model="s.presetId" class="select">
          <option v-for="p in promptPresets" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </div>

      <div class="field">
        <div class="label">触发词</div>
        <input v-model="s.triggerWord" class="input" placeholder="#标签" />
      </div>

      <div class="field two">
        <div class="label">温度 / Max tokens</div>
        <div class="row2">
          <input v-model.number="s.temperature" class="input" type="number" step="0.1" min="0" max="2" />
          <input v-model.number="s.maxTokens" class="input" type="number" step="32" min="64" max="4096" />
        </div>
      </div>

      <div class="field full">
        <div class="label">
          System Prompt
          <span class="mini" v-if="s.presetId === 'custom'">可编辑</span>
          <span class="mini" v-else>预览</span>
        </div>
        <textarea
          class="ta"
          :value="s.presetId === 'custom' ? s.customSystem : promptPreview.systemPrompt"
          :readonly="s.presetId !== 'custom'"
          spellcheck="false"
          @input="(e) => (s.customSystem = (e.target as HTMLTextAreaElement).value)"
        ></textarea>
      </div>

      <div class="field full">
        <div class="label">
          User Prompt
          <span class="mini" v-if="s.presetId === 'custom'">
            可编辑（可用 <span v-pre>{{triggerWord}}</span> / <span v-pre>{{fileName}}</span>）
          </span>
          <span class="mini" v-else>预览</span>
        </div>
        <textarea
          class="ta"
          :value="s.presetId === 'custom' ? s.customUser : promptPreview.userPrompt"
          :readonly="s.presetId !== 'custom'"
          spellcheck="false"
          @input="(e) => (s.customUser = (e.target as HTMLTextAreaElement).value)"
        ></textarea>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.14);
  padding: 10px;
}

.hd {
  display: grid;
  gap: 4px;
  margin-bottom: 10px;
}

.title {
  font-weight: 740;
}

.hint {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.52);
}

.grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

.field {
  display: grid;
  gap: 6px;
}

.label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.66);
}

.mini {
  margin-left: 8px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.46);
}

.select {
  height: 36px;
  padding: 0 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.18);
  outline: none;
}

.select:focus {
  border-color: rgba(247, 184, 75, 0.55);
}

.row2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.ta {
  width: 100%;
  min-height: 84px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.18);
  outline: none;
  resize: vertical;
}

.ta:focus {
  border-color: rgba(247, 184, 75, 0.55);
}
</style>
