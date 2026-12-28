import type { ImageProviderId } from '@/types/gallery'
import type { ImageProviderAdapter } from '../context'

// The OpenAI-compatible adapter delegates to the existing protocol implementation so the
// common contract does not alter its established request semantics.
type LegacyProviderId = Extract<ImageProviderId, 'gpt'>

const bridge = (provider: LegacyProviderId): ImageProviderAdapter => ({
  generate: (context) => {
    if (context.provider !== provider) throw new Error(`Provider adapter mismatch: expected ${provider}, got ${context.provider}`)
    return context.runLegacyProtocol()
  },
})

export const gptAdapter = bridge('gpt')

export const comfyUiAdapter: ImageProviderAdapter = {
  generate: (context) => context.runComfyUi(),
}
