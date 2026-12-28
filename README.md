# orvado-ai-sdk-provider

Lightweight [Vercel AI SDK](https://ai-sdk.dev) community provider for **[Orvado](https://orvado.dev)** — unified OpenAI-compatible access to frontier text, image, and asynchronous video models with one API key.

- Preconfigured base URL: `https://orvado.dev/v1`
- Environment variable: `ORVADO_API_KEY`
- Live model catalog & pricing: [`https://orvado.dev/v1/pricing`](https://orvado.dev/v1/pricing)
- Typed model IDs for GPT-6 Astra/Sol, Claude Opus/Sonnet 5.5, Gemini 4, GPT Image 2.6, Nano Banana 3, Seedance 2.6, Kling 4.5, and Runway Gen 4.5
- Built-in `generateOrvadoVideo()` helper for durable async video generation via `/v1/async/videos`

## Installation

```bash
bun add orvado-ai-sdk-provider ai
# or
npm install orvado-ai-sdk-provider ai
```

Set your API key:

```bash
export ORVADO_API_KEY="sk-..."
```

## Quick Start

### Text Generation

```ts
import { generateText } from 'ai';
import { orvado } from 'orvado-ai-sdk-provider';

const { text } = await generateText({
  model: orvado('gpt-6-astra'),
  prompt: 'Explain durable idempotency keys in two sentences.',
});

console.log(text);
```

### Custom Provider Configuration

```ts
import { createOrvado } from 'orvado-ai-sdk-provider';

const customOrvado = createOrvado({
  apiKey: process.env.ORVADO_API_KEY,
  baseURL: 'https://orvado.dev/v1',
});

const model = customOrvado.chatModel('claude-sonnet-5-5');
```

### Image Generation

```ts
import { experimental_generateImage as generateImage } from 'ai';
import { orvado } from 'orvado-ai-sdk-provider';

const { image } = await generateImage({
  model: orvado.imageModel('gpt-image-2.6-flare'), // or 'nano-banana-3'
  prompt: 'Minimalist studio product shot of a ceramic espresso cup',
});
```

### Async Video Generation (`/v1/async/videos`)

```ts
import { generateOrvadoVideo } from 'orvado-ai-sdk-provider';

const task = await generateOrvadoVideo({
  model: 'seedance-2.6',
  prompt: 'Slow aerial shot over a misty alpine valley at sunrise',
  duration: 5,
  aspectRatio: '16:9',
  resolution: '720p',
  idempotencyKey: 'alpine-sunrise-001',
});

console.log(task.result?.videos[0]?.url);
```

Set `wait: false` to return immediately on HTTP `202` and poll later with `getOrvadoVideoTask(task.id)`.

## Supported Models

| Category | Example Model IDs |
| --- | --- |
| **Chat / Reasoning** | `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.3-astra`, `claude-opus-5-5`, `claude-sonnet-5-5`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-3.8-flash` |
| **Image** | `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`, `nano-banana-3`, `nano-banana-2.1`, `gemini-3-pro-image` |
| **Video (`/v1/async/videos`)** | `seedance-2.6`, `seedance-2.6-flash`, `kling-4.5-preview`, `runway-gen-4.5`, `magi-2` |

Any new model ID published on [`https://orvado.dev/v1/pricing`](https://orvado.dev/v1/pricing) can also be passed directly as a string.

## Development

```bash
bun install
bun run typecheck
bun test
bun run build
```

## License

MIT
