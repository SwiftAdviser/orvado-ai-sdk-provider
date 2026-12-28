/**
 * Curated text/chat model IDs available on Orvado.
 * Live catalog and pricing: https://orvado.dev/v1/pricing
 */
export const ORVADO_CHAT_MODELS = [
  // OpenAI GPT-6 family
  'gpt-6-astra',
  'gpt-6.1-sol',
  'gpt-6.3-astra',
  // Anthropic Claude 5.5 family
  'claude-opus-5-5',
  'claude-sonnet-5-5',
  // Google Gemini 4 & 3.8 family
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-3.8-flash',
  'gemini-helium',
] as const;

/**
 * Curated image generation model IDs available on Orvado.
 */
export const ORVADO_IMAGE_MODELS = [
  // OpenAI GPT Image 2.6 & 2.5
  'gpt-image-2.6-flare',
  'gpt-image-2.6-sunburst',
  'gpt-image-2.5-flare',
  'gpt-image-2.5-sunburst',
  // Google Nano Banana 3 & 2.x
  'nano-banana-3',
  'nano-banana-2.1',
  'nano-banana-2',
  'nano-banana-2-lite',
  'nano-banana-pro',
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3-pro-image',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
] as const;

/**
 * Curated async video generation model IDs available on Orvado (/v1/async/videos).
 */
export const ORVADO_VIDEO_MODELS = [
  // Seedance / Dreamina
  'seedance-2.6',
  'seedance-2.6-flash',
  'seedance-2.5',
  'seedance-2.0',
  'seedance-2.0-fast',
  'seedance-2.0-mini',
  'dreamina-seedance-2-6-261215',
  'dreamina-seedance-2-5-260628',
  'dreamina-seedance-2-0-260128',
  'dreamina-seedance-2-0-fast-260128',
  'dreamina-seedance-2-0-mini-260615',
  // Kling
  'kling-4.5-preview',
  'kling-4.5-multi',
  'kling-4.0',
  'kling-4.0-flash',
  // Runway & Magi
  'runway-gen-4.5',
  'runway-gen-4-turbo',
  'magi-2',
] as const;

export type OrvadoChatModelId =
  | (typeof ORVADO_CHAT_MODELS)[number]
  | (string & {});

export type OrvadoImageModelId =
  | (typeof ORVADO_IMAGE_MODELS)[number]
  | (string & {});

export type OrvadoVideoModelId =
  | (typeof ORVADO_VIDEO_MODELS)[number]
  | (string & {});

export type OrvadoCompletionModelId = OrvadoChatModelId;

export type OrvadoEmbeddingModelId = string & {};
