export type PromptPreset = {
  id: string
  name: string
  system: string
  user: string
}

export const promptPresets: PromptPreset[] = [
  {
    id: 'generic-cn',
    name: '通用中文标签（JSON数组）',
    system:
      '你是一个图像数据集标注助手。你的任务：根据用户提供的图片，输出用于训练/检索的中文标签。只输出标签，不要解释。',
    user:
      '请观察图片内容并给出标签。\n要求：\n1) 只输出一个JSON数组，例如 ["标签1","标签2"]\n2) 标签使用中文短语，2~8个字为宜\n3) 10~25个标签，覆盖主体、场景、动作、材质、光照、视角、风格等\n4) 不要输出任何额外文本\n触发词：{{triggerWord}}\n文件名：{{fileName}}\n请以触发词开头输出，例如：{{triggerWord}} ["标签1","标签2"]',
  },
  {
    id: 'qwen-image',
    name: 'qwen-image 标签模板（中文）',
    system:
      '你是一个严格的图像中文标签生成器。只输出标签JSON数组，不要解释，不要Markdown，不要编号。',
    user:
      '为这张图片生成中文标签。\n格式：必须以触发词开头，随后紧跟JSON数组。\n规则：\n- 标签去重\n- 避免抽象词（如“好看”“漂亮”），优先具体可见特征\n- 同时给出主体/场景/细节/风格/镜头\n触发词：{{triggerWord}}\n文件名：{{fileName}}\n输出示例：{{triggerWord}} ["猫","室内","木地板","暖色光"]',
  },
  {
    id: 'z-image',
    name: 'z-image 标签模板（中文）',
    system:
      '你是图像识别与数据集制作助手。目标：为图片生成可用于分类/检索/训练的中文标签集合。只输出标签，不要解释。',
    user:
      '请生成中文标签：\n- 12~30个\n- 包含：主体类别、数量、颜色、动作、环境、材质、天气/时间、构图/镜头、风格\n- 只输出 JSON 数组，且必须以触发词开头\n触发词：{{triggerWord}}\n文件名：{{fileName}}\n输出：{{triggerWord}} ["标签1","标签2"]',
  },
  {
    id: 'custom',
    name: '自定义提示词',
    system: '（在右侧面板编辑）',
    user: '（在右侧面板编辑）',
  },
]

export function buildPrompt(preset: PromptPreset, vars: { triggerWord: string; fileName: string }) {
  const fill = (t: string) =>
    t.replaceAll('{{triggerWord}}', vars.triggerWord).replaceAll('{{fileName}}', vars.fileName)
  return { systemPrompt: fill(preset.system), userPrompt: fill(preset.user) }
}
