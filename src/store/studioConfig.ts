import type { ApiConfig, ImageProviderId } from '@/types/gallery'
import { PROVIDER_META, DEFAULT_COMFY_PRESET, COMFYUI_WORKFLOW_TEMPLATES, LEGACY_COMFY_PRESET_IDS } from '@/services/aiGenerator'

const COMFY_CONFIG_VERSION = 6

export const IMAGE_PROVIDER_IDS: readonly ImageProviderId[] = ['gpt', 'modelscope', 'comfyui']

export const isImageProviderId = (value: unknown): value is ImageProviderId =>
  typeof value === 'string' && (IMAGE_PROVIDER_IDS as readonly string[]).includes(value)

export const shouldEnableProxyByDefault = (provider?: ImageProviderId) => provider === 'modelscope'

export const DEFAULT_API_CONFIG: ApiConfig = {
  activeProvider: 'modelscope',
  imagePassMode: 'url',
  useProxy: false,
  stylePreset: 'realistic',
  sendStitchedSheet: false,
  providers: {
    gpt: {
      baseUrl: PROVIDER_META.gpt.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.gpt.models[0].value,
      customModel: '',
    },
    modelscope: {
      baseUrl: PROVIDER_META.modelscope.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.modelscope.models[0].value,
      customModel: '',
    },
    comfyui: {
      baseUrl: PROVIDER_META.comfyui.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.comfyui.models[0].value,
      customModel: '',
    },
  },
  gptParams: {
    endpointMode: 'images_edits_json',
    size: '1024x1536',
    quality: 'high',
    inputFidelity: 'high',
    background: 'auto',
    outputFormat: 'png',
    moderation: 'auto',
  },
  comfyuiParams: {
    workflowPreset: DEFAULT_COMFY_PRESET,
    workflowJson: JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].workflow, null, 2),
    ...COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].defaults,
    randomizeSeed: true,
    timeoutSec: 600,
    configVersion: COMFY_CONFIG_VERSION,
  },
}

const LEGACY_COMFY_BASE_URLS = ['http://127.0.0.1:8188', 'http://localhost:8188']

function migrateComfy(
  provider: ApiConfig['providers']['comfyui'],
  params: ApiConfig['comfyuiParams']
): { provider: ApiConfig['providers']['comfyui']; params: ApiConfig['comfyuiParams'] } {
  if ((params.configVersion ?? 1) >= COMFY_CONFIG_VERSION) return { provider, params }
  const nextParams = { ...params, configVersion: COMFY_CONFIG_VERSION }
  // v4 → v5：Qwen Image Edit 2509 预设（qwen2509_3img / qwen2509_2img）已移除，旧 qwen21_3img / qwen21_2img
  // 改名为本机 int8 版 qwen21_int8_3img / qwen21_int8_2img；保存的旧 id 一律切回默认的 qwen21_multiref
  if ((LEGACY_COMFY_PRESET_IDS as readonly string[]).includes(params.workflowPreset)) {
    Object.assign(nextParams, {
      workflowPreset: DEFAULT_COMFY_PRESET,
      workflowJson: JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].workflow, null, 2),
      ...COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].defaults,
    })
  }
  const nextProvider = { ...provider }
  // 仅 v1 配置才把 8188 视为旧默认；之后用户自己填的 8188 不能被迁移覆盖
  if (!nextProvider.baseUrl.trim() || ((params.configVersion ?? 1) < 2 && LEGACY_COMFY_BASE_URLS.includes(nextProvider.baseUrl.trim()))) {
    nextProvider.baseUrl = PROVIDER_META.comfyui.defaultBaseUrl
  }
  // v5 → v6：默认端口改为 8188；仅迁移仍是旧默认 8000 的配置
  if ((params.configVersion ?? 1) < 6 && ['http://127.0.0.1:8000', 'http://localhost:8000'].includes(nextProvider.baseUrl.trim().replace(/\/+$/, ''))) {
    nextProvider.baseUrl = PROVIDER_META.comfyui.defaultBaseUrl
  }
  if (!PROVIDER_META.comfyui.models.some((m) => m.value === nextProvider.model)) {
    nextProvider.model = PROVIDER_META.comfyui.models[0].value
  }
  return { provider: nextProvider, params: nextParams }
}

export function mergeStoredConfig(raw: unknown): ApiConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_API_CONFIG
  const obj = raw as Partial<ApiConfig>
  const storedVer = obj.comfyuiParams?.configVersion ?? 1
  const comfy = migrateComfy(
    { ...DEFAULT_API_CONFIG.providers.comfyui, ...obj.providers?.comfyui },
    { ...DEFAULT_API_CONFIG.comfyuiParams, configVersion: 1, ...obj.comfyuiParams }
  )
  // 已移除的接口（Gemini、通义、豆包、Pollinations、PixAI）一律切回默认的魔搭
  const storedProvider: unknown = obj.activeProvider
  const providerRemoved = storedProvider !== undefined && !isImageProviderId(storedProvider)
  const activeProvider = isImageProviderId(storedProvider) ? storedProvider : DEFAULT_API_CONFIG.activeProvider
  // v3 起服务端 CORS 代理默认关闭，仅在切换到 ModelScope 时自动关联开启
  const useProxy =
    storedVer < 3 || providerRemoved
      ? shouldEnableProxyByDefault(activeProvider)
      : (obj.useProxy ?? shouldEnableProxyByDefault(activeProvider))
  const { geminiParams: _g, qwenParams: _q, doubaoParams: _d, pixaiParams: _p, ...rest } = obj as Partial<ApiConfig> & Record<'geminiParams' | 'qwenParams' | 'doubaoParams' | 'pixaiParams', unknown>
  return {
    ...DEFAULT_API_CONFIG,
    ...rest,
    activeProvider,
    useProxy,
    providers: {
      gpt: { ...DEFAULT_API_CONFIG.providers.gpt, ...obj.providers?.gpt },
      modelscope: { ...DEFAULT_API_CONFIG.providers.modelscope, ...obj.providers?.modelscope },
      comfyui: comfy.provider,
    },
    gptParams: { ...DEFAULT_API_CONFIG.gptParams, ...obj.gptParams },
    comfyuiParams: comfy.params,
  }
}

