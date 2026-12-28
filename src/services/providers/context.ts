import type { ApiConfig, ImageProviderId, RecipeState } from '@/types/gallery'

export interface ProviderGenerationResult {
  imageUrl: string
  modelUsed: string
}

export interface ProviderGenerationContext {
  provider: ImageProviderId
  config: ApiConfig
  recipe: RecipeState
  prompt: string
  model: string
  baseUrl: string
  apiKey: string
  imageRefs: string[]
  allImageRefs: string[]
  /** 输出尺寸（如 1536x1024），仅角色卡创作台使用；不传时由服务端决定 */
  size?: string
  onProgress?: (progress: { stage: 'check' | 'upload' | 'queue' | 'running' | 'download'; message: string; percent?: number }) => void
  /** Compatibility bridge for the pre-adapter OpenAI-compatible protocol code. */
  runLegacyProtocol: () => Promise<ProviderGenerationResult>
  /** ComfyUI's stateful workflow runner stays in aiGenerator but follows the same contract. */
  runComfyUi: () => Promise<ProviderGenerationResult>
}

export interface ImageProviderAdapter {
  generate(context: ProviderGenerationContext): Promise<ProviderGenerationResult>
}
