import { describe, expect, it } from 'bun:test';
import type { FetchFunction } from '@ai-sdk/provider-utils';

function asFetch(
  fn: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
): FetchFunction {
  return fn as unknown as FetchFunction;
}
import {
  DEFAULT_ORVADO_BASE_URL,
  ORVADO_CHAT_MODELS,
  ORVADO_IMAGE_MODELS,
  ORVADO_VIDEO_MODELS,
  OrvadoVideoError,
  createOrvado,
  generateOrvadoVideo,
  orvado,
} from './index';

describe('orvado-ai-sdk-provider', () => {
  it('exports default provider and model catalogs', () => {
    expect(DEFAULT_ORVADO_BASE_URL).toBe('https://orvado.dev/v1');
    expect(ORVADO_CHAT_MODELS).toContain('gpt-6-astra');
    expect(ORVADO_CHAT_MODELS).toContain('gpt-6.1-sol');
    expect(ORVADO_CHAT_MODELS).toContain('claude-opus-5-5');
    expect(ORVADO_CHAT_MODELS).toContain('claude-sonnet-5-5');
    expect(ORVADO_CHAT_MODELS).toContain('gemini-4-hydrogen');
    expect(ORVADO_IMAGE_MODELS).toContain('gpt-image-2.6-flare');
    expect(ORVADO_IMAGE_MODELS).toContain('nano-banana-3');
    expect(ORVADO_VIDEO_MODELS).toContain('seedance-2.6');

    const chatModel = orvado('gpt-6-astra');
    expect(chatModel.modelId).toBe('gpt-6-astra');
    expect(chatModel.provider).toBe('orvado.chat');

    const imageModel = orvado.imageModel('gpt-image-2.6-flare');
    expect(imageModel.modelId).toBe('gpt-image-2.6-flare');
    expect(imageModel.provider).toBe('orvado.image');
  });

  it('submits async video task and returns immediately when wait=false', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const mockFetch = asFetch(async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          id: 'at_test_123',
          object: 'video.task',
          model: 'seedance-2.6',
          status: 'queued',
          created_at: 1790956800,
          billing_status: 'held',
          result: null,
          error: null,
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const task = await generateOrvadoVideo({
      apiKey: 'sk-test-key',
      model: 'seedance-2.6',
      prompt: 'A mountain lake at sunrise',
      duration: 5,
      aspectRatio: '16:9',
      resolution: '720p',
      idempotencyKey: 'vid-idem-001',
      wait: false,
      fetch: mockFetch,
    });

    expect(task.id).toBe('at_test_123');
    expect(task.status).toBe('queued');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://orvado.dev/v1/async/videos');

    const headers = calls[0]?.init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer sk-test-key');
    expect(headers['Idempotency-Key']).toBe('vid-idem-001');

    const sentBody = JSON.parse(String(calls[0]?.init?.body));
    expect(sentBody).toEqual({
      model: 'seedance-2.6',
      prompt: 'A mountain lake at sunrise',
      duration: 5,
      aspect_ratio: '16:9',
      resolution: '720p',
    });
  });

  it('sends imageUrl as a first_frame content item', async () => {
    let sent: Record<string, unknown> = {};
    const mockFetch = (async (_url: unknown, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: 'at_i2v', status: 'queued' }), { status: 200 });
    }) as typeof fetch;

    await generateOrvadoVideo({
      apiKey: 'sk-test-key',
      model: 'seedance-2.6',
      prompt: 'Slow push-in',
      imageUrl: 'https://example.com/first.png',
      wait: false,
      fetch: mockFetch,
    });

    expect(sent.content).toEqual([
      { type: 'image_url', image_url: { url: 'https://example.com/first.png' }, role: 'first_frame' },
    ]);
    expect(sent).not.toHaveProperty('image_url');
  });

  it('polls until completion through provider.generateVideo()', async () => {
    let pollCount = 0;
    const mockFetch = asFetch(async (input, init) => {
      const url = String(input);
      if (init?.method === 'POST' && url.endsWith('/async/videos')) {
        return new Response(
          JSON.stringify({
            id: 'at_poll_456',
            object: 'video.task',
            model: 'kling-4.5-preview',
            status: 'queued',
            created_at: 1790956800,
            billing_status: 'held',
            result: null,
            error: null,
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } }
        );
      }

      pollCount += 1;
      const done = pollCount >= 2;
      return new Response(
        JSON.stringify({
          id: 'at_poll_456',
          object: 'video.task',
          model: 'kling-4.5-preview',
          status: done ? 'completed' : 'running',
          created_at: 1790956800,
          billing_status: done ? 'settled' : 'held',
          result: done
            ? { videos: [{ url: 'https://cdn.orvado.dev/vid.mp4' }] }
            : null,
          error: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const client = createOrvado({
      apiKey: 'sk-provider-key',
      fetch: mockFetch,
    });

    const statuses: string[] = [];
    const result = await client.generateVideo({
      model: 'kling-4.5-preview',
      prompt: 'Slow drone shot over Tokyo',
      pollIntervalMs: 5,
      onPoll: (t) => statuses.push(t.status),
    });

    expect(statuses).toEqual(['running', 'completed']);
    expect(result.status).toBe('completed');
    expect(result.result?.videos[0]?.url).toBe('https://cdn.orvado.dev/vid.mp4');
  });

  it('throws OrvadoVideoError when task fails without leaking apiKey', async () => {
    const secretKey = 'sk-super-secret-value';
    const mockFetch = asFetch(async () => {
      return new Response(
        JSON.stringify({
          error: { message: 'Model quota exceeded', code: 'quota_exceeded' },
        }),
        { status: 402, headers: { 'Content-Type': 'application/json' } }
      );
    });

    let caught: unknown;
    try {
      await generateOrvadoVideo({
        apiKey: secretKey,
        model: 'runway-gen-4.5',
        prompt: 'Ocean waves',
        fetch: mockFetch,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(OrvadoVideoError);
    const videoErr = caught as OrvadoVideoError;
    expect(videoErr.status).toBe(402);
    expect(videoErr.code).toBe('quota_exceeded');
    expect(videoErr.message).toBe('Model quota exceeded');
    expect(videoErr.message).not.toContain(secretKey);
  });
});
