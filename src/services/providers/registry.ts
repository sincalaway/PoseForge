import type { ImageProviderId } from '@/types/gallery'
import type { ImageProviderAdapter } from './context'
import { comfyUiAdapter, gptAdapter } from './adapters/legacy'
import { modelScopeAdapter } from './adapters/modelscope'

/** Shared dispatch registry: OpenAI 兼容接口、魔搭、本机 ComfyUI. Add a provider-specific adapter here when introducing a new service. */
export const IMAGE_PROVIDER_ADAPTERS: Record<ImageProviderId, ImageProviderAdapter> = {
  gpt: gptAdapter,
  modelscope: modelScopeAdapter,
  comfyui: comfyUiAdapter,
}
