import {
  createOpenAICompatible,
  type OpenAICompatibleProvider,
  type OpenAICompatibleProviderSettings,
} from '@ai-sdk/openai-compatible';
import type {
  OrvadoChatModelId,
  OrvadoCompletionModelId,
  OrvadoEmbeddingModelId,
  OrvadoImageModelId,
} from './models';
import {
  DEFAULT_ORVADO_BASE_URL,
  generateOrvadoVideo,
  getOrvadoVideoTask,
  resolveOrvadoApiKey,
  type GenerateOrvadoVideoOptions,
  type GetOrvadoVideoTaskOptions,
  type OrvadoVideoTask,
} from './video';

export interface OrvadoProviderSettings
  extends Omit<OpenAICompatibleProviderSettings<'orvado'>, 'baseURL' | 'name'> {
  /**
   * Base URL for Orvado API requests.
   * Defaults to `https://orvado.dev/v1`.
   */
  baseURL?: string;
  /**
   * Provider name used in AI SDK provider options/metadata.
   * Defaults to `'orvado'`.
   */
  name?: 'orvado';
}

export type OrvadoProvider = OpenAICompatibleProvider<
  OrvadoChatModelId,
  OrvadoCompletionModelId,
  OrvadoEmbeddingModelId,
  OrvadoImageModelId,
  'orvado'
> & {
  /**
   * Submits and optionally polls an async video generation task on `/v1/async/videos`
   * using this provider's base URL, API key, headers, and fetch implementation.
   */
  generateVideo(
    options: Omit<GenerateOrvadoVideoOptions, 'apiKey' | 'baseURL' | 'fetch'> &
      Partial<Pick<GenerateOrvadoVideoOptions, 'apiKey' | 'baseURL' | 'fetch'>>
  ): Promise<OrvadoVideoTask>;
  /**
   * Fetches the current status and result of an async video task (`GET /v1/async/videos/{id}`).
   */
  getVideoTask(
    taskId: string,
    options?: GetOrvadoVideoTaskOptions
  ): Promise<OrvadoVideoTask>;
};

/**
 * Creates a configured Orvado provider instance for the Vercel AI SDK.
 */
export function createOrvado(
  options: OrvadoProviderSettings = {}
): OrvadoProvider {
  const baseURL = (options.baseURL ?? DEFAULT_ORVADO_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const apiKey = options.apiKey ?? (() => resolveOrvadoApiKey());

  const baseProvider = createOpenAICompatible<
    OrvadoChatModelId,
    OrvadoCompletionModelId,
    OrvadoEmbeddingModelId,
    OrvadoImageModelId,
    'orvado'
  >({
    ...options,
    name: options.name ?? 'orvado',
    baseURL,
    apiKey,
    includeUsage: options.includeUsage ?? true,
  });

  const provider = Object.assign(
    ((modelId: OrvadoChatModelId) => baseProvider(modelId)) as OrvadoProvider,
    baseProvider,
    {
      generateVideo(
        videoOptions: Omit<
          GenerateOrvadoVideoOptions,
          'apiKey' | 'baseURL' | 'fetch'
        > &
          Partial<
            Pick<GenerateOrvadoVideoOptions, 'apiKey' | 'baseURL' | 'fetch'>
          >
      ): Promise<OrvadoVideoTask> {
        return generateOrvadoVideo({
          ...videoOptions,
          apiKey: videoOptions.apiKey ?? apiKey,
          baseURL: videoOptions.baseURL ?? baseURL,
          headers: {
            ...options.headers,
            ...videoOptions.headers,
          },
          fetch: videoOptions.fetch ?? options.fetch,
        });
      },
      getVideoTask(
        taskId: string,
        taskOptions: GetOrvadoVideoTaskOptions = {}
      ): Promise<OrvadoVideoTask> {
        return getOrvadoVideoTask(taskId, {
          ...taskOptions,
          apiKey: taskOptions.apiKey ?? apiKey,
          baseURL: taskOptions.baseURL ?? baseURL,
          headers: {
            ...options.headers,
            ...taskOptions.headers,
          },
          fetch: taskOptions.fetch ?? options.fetch,
        });
      },
    }
  );

  return provider;
}

/**
 * Default Orvado provider instance configured with `https://orvado.dev/v1`
 * and `process.env.ORVADO_API_KEY`.
 */
export const orvado: OrvadoProvider = createOrvado();
