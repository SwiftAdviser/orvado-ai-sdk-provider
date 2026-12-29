import type { FetchFunction, Resolvable } from '@ai-sdk/provider-utils';
import type { OrvadoVideoModelId } from './models';

export const DEFAULT_ORVADO_BASE_URL = 'https://orvado.dev/v1';
export const ORVADO_API_KEY_ENV = 'ORVADO_API_KEY';

export type OrvadoVideoTaskStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'submission_unknown'
  | 'reconciliation_required'
  | (string & {});

export type OrvadoVideoBillingStatus =
  | 'held'
  | 'settled'
  | 'refunded'
  | (string & {});

export interface OrvadoVideoOutput {
  url: string;
}

export interface OrvadoVideoTaskResult {
  videos: OrvadoVideoOutput[];
}

export interface OrvadoVideoTaskError {
  code?: string;
  message?: string;
  type?: string;
}

export interface OrvadoVideoTask {
  id: string;
  object: 'video.task' | (string & {});
  model: string;
  status: OrvadoVideoTaskStatus;
  created_at: number;
  billing_status?: OrvadoVideoBillingStatus;
  result: OrvadoVideoTaskResult | null;
  error: OrvadoVideoTaskError | null;
}

export interface OrvadoVideoRequestConfig {
  /**
   * Orvado API key. Defaults to `process.env.ORVADO_API_KEY`.
   */
  apiKey?: Resolvable<string>;
  /**
   * Base URL for Orvado API. Defaults to `https://orvado.dev/v1`.
   */
  baseURL?: string;
  /**
   * Additional HTTP headers to include on requests.
   */
  headers?: Record<string, string>;
  /**
   * Custom fetch implementation for testing or edge runtimes.
   */
  fetch?: FetchFunction;
  /**
   * Optional AbortSignal to cancel submission or polling.
   */
  abortSignal?: AbortSignal;
}

export interface GenerateOrvadoVideoOptions extends OrvadoVideoRequestConfig {
  /**
   * Video model ID (e.g. `seedance-2.6`, `kling-4.5-preview`, `runway-gen-4.5`).
   */
  model: OrvadoVideoModelId;
  /**
   * Text prompt describing the video to generate.
   */
  prompt: string;
  /**
   * Desired video duration in seconds.
   */
  duration?: number;
  /**
   * Target aspect ratio (e.g. `16:9`, `9:16`, `1:1`).
   */
  aspectRatio?: string;
  /**
   * Target resolution (e.g. `480p`, `720p`, `1080p`, `4k`).
   */
  resolution?: string;
  /**
   * Optional reference image URL for image-to-video generation.
   */
  imageUrl?: string;
  /**
   * Additional model-specific fields merged into the POST /v1/async/videos JSON body.
   */
  extraBody?: Record<string, unknown>;
  /**
   * Stable idempotency key (<= 256 bytes) to safely retry or reattach without double-charging.
   */
  idempotencyKey?: string;
  /**
   * When true (default), polls GET /v1/async/videos/{id} until a terminal state is reached.
   * Set to false to return the initial HTTP 202 queued task immediately.
   */
  wait?: boolean;
  /**
   * Polling interval in milliseconds when `wait` is true. Defaults to 3000ms.
   */
  pollIntervalMs?: number;
  /**
   * Maximum time in milliseconds to wait for completion before throwing. Defaults to 300000ms (5 minutes).
   */
  timeoutMs?: number;
  /**
   * Optional callback invoked after each poll response.
   */
  onPoll?: (task: OrvadoVideoTask) => void;
}

export type GetOrvadoVideoTaskOptions = OrvadoVideoRequestConfig;

export class OrvadoVideoError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly taskId?: string;

  constructor(
    message: string,
    options?: { status?: number; code?: string; taskId?: string; cause?: unknown }
  ) {
    super(message, { cause: options?.cause });
    this.name = 'OrvadoVideoError';
    this.status = options?.status;
    this.code = options?.code;
    this.taskId = options?.taskId;
  }
}

const TERMINAL_STATUSES = new Set<string>([
  'completed',
  'failed',
  'cancelled',
  'submission_unknown',
  'reconciliation_required',
]);

/**
 * Resolves the Orvado API key from explicit options or `process.env.ORVADO_API_KEY`.
 */
export async function resolveOrvadoApiKey(
  apiKey?: Resolvable<string>
): Promise<string> {
  const candidate =
    typeof apiKey === 'function' ? await apiKey() : await apiKey;
  const resolved = candidate ?? readEnvApiKey();

  if (!resolved || resolved.trim() === '') {
    throw new OrvadoVideoError(
      `Orvado API key is missing. Pass \`apiKey\` or set the ${ORVADO_API_KEY_ENV} environment variable.`
    );
  }
  return resolved.trim();
}

/**
 * Reads `ORVADO_API_KEY` from `process.env` when available in the runtime.
 */
export function readEnvApiKey(): string | undefined {
  if (typeof process !== 'undefined' && process.env) {
    return process.env[ORVADO_API_KEY_ENV];
  }
  return undefined;
}

function normalizeBaseURL(baseURL?: string): string {
  return (baseURL ?? DEFAULT_ORVADO_BASE_URL).replace(/\/+$/, '');
}

async function parseErrorResponse(response: Response): Promise<{
  message: string;
  code?: string;
}> {
  try {
    const data = (await response.json()) as {
      error?: { message?: string; code?: string };
      message?: string;
    };
    const message =
      data.error?.message ??
      data.message ??
      `Orvado API request failed with HTTP ${response.status}`;
    return { message, code: data.error?.code };
  } catch {
    return {
      message: `Orvado API request failed with HTTP ${response.status}`,
    };
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('Aborted'));
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error('Aborted'));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Retrieves the current state of an Orvado async video task (`GET /v1/async/videos/{id}`).
 */
export async function getOrvadoVideoTask(
  taskId: string,
  options: GetOrvadoVideoTaskOptions = {}
): Promise<OrvadoVideoTask> {
  if (!taskId || taskId.trim() === '') {
    throw new OrvadoVideoError('taskId is required');
  }

  const apiKey = await resolveOrvadoApiKey(options.apiKey);
  const baseURL = normalizeBaseURL(options.baseURL);
  const fetchImpl: FetchFunction = options.fetch ?? globalThis.fetch;

  const response = await fetchImpl(
    `${baseURL}/async/videos/${encodeURIComponent(taskId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        ...options.headers,
      },
      signal: options.abortSignal,
    }
  );

  if (!response.ok) {
    const err = await parseErrorResponse(response);
    throw new OrvadoVideoError(err.message, {
      status: response.status,
      code: err.code,
      taskId,
    });
  }

  return (await response.json()) as OrvadoVideoTask;
}

/**
 * Submits a durable asynchronous video generation task to Orvado (`POST /v1/async/videos`)
 * and optionally polls `GET /v1/async/videos/{id}` until completion.
 */
export async function generateOrvadoVideo(
  options: GenerateOrvadoVideoOptions
): Promise<OrvadoVideoTask> {
  const apiKey = await resolveOrvadoApiKey(options.apiKey);
  const baseURL = normalizeBaseURL(options.baseURL);
  const fetchImpl: FetchFunction = options.fetch ?? globalThis.fetch;

  const body: Record<string, unknown> = {
    ...options.extraBody,
    model: options.model,
    prompt: options.prompt,
  };

  if (options.duration !== undefined) {
    body.duration = options.duration;
  }
  if (options.aspectRatio !== undefined) {
    body.aspect_ratio = options.aspectRatio;
  }
  if (options.resolution !== undefined) {
    body.resolution = options.resolution;
  }
  if (options.imageUrl !== undefined) {
    const extra = Array.isArray(body.content) ? body.content : [];
    body.content = [
      ...extra,
      { type: 'image_url', image_url: { url: options.imageUrl }, role: 'first_frame' },
    ];
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...options.headers,
  };

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const submitResponse = await fetchImpl(`${baseURL}/async/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: options.abortSignal,
  });

  if (!submitResponse.ok) {
    const err = await parseErrorResponse(submitResponse);
    throw new OrvadoVideoError(err.message, {
      status: submitResponse.status,
      code: err.code,
    });
  }

  let task = (await submitResponse.json()) as OrvadoVideoTask;

  if (options.wait === false || TERMINAL_STATUSES.has(task.status)) {
    return task;
  }

  const pollIntervalMs = options.pollIntervalMs ?? 3_000;
  const timeoutMs = options.timeoutMs ?? 300_000;
  const deadline = Date.now() + timeoutMs;

  while (!TERMINAL_STATUSES.has(task.status)) {
    if (Date.now() >= deadline) {
      throw new OrvadoVideoError(
        `Timed out waiting for Orvado video task ${task.id} after ${timeoutMs}ms (last status: ${task.status})`,
        { code: 'timeout', taskId: task.id }
      );
    }

    await sleep(pollIntervalMs, options.abortSignal);

    task = await getOrvadoVideoTask(task.id, {
      apiKey,
      baseURL,
      headers: options.headers,
      fetch: fetchImpl,
      abortSignal: options.abortSignal,
    });

    options.onPoll?.(task);
  }

  if (task.status !== 'completed') {
    throw new OrvadoVideoError(
      task.error?.message ??
        `Orvado video task ${task.id} ended with status "${task.status}"`,
      {
        code: task.error?.code ?? task.status,
        taskId: task.id,
      }
    );
  }

  return task;
}
