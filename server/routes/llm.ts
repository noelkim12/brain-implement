import { Hono } from 'hono'
import { streamText, generateObject } from 'ai'
import type { ModelMessage } from 'ai'
import { z } from 'zod'
import { createModel, validateProviderParams } from '../lib/provider.js'
import type { LLMProvider } from '../lib/provider.js'
import { getStoredApiKey } from './keys.js'

// ============================================================
// LLM Proxy Routes
// Handles streaming chat and structured object generation.
// BYOK: API key can come from request body OR server-stored keys.
// ============================================================

export const llmRouter = new Hono()

/**
 * Resolves API key: prefer request body, fallback to server-stored key.
 */
function resolveApiKey(bodyApiKey: string | undefined, provider: string): string {
  if (bodyApiKey && bodyApiKey.trim().length > 0) {
    return bodyApiKey.trim()
  }

  const storedKey = getStoredApiKey(provider as LLMProvider)
  if (storedKey) {
    return storedKey
  }

  throw new Error(`No API key provided for ${provider}. Pass it in the request body or register it via POST /api/keys.`)
}

/**
 * POST /api/llm/chat — Streaming chat completion.
 *
 * Body: {
 *   provider: 'openai' | 'anthropic' | 'google' | 'vertex',
 *   model?: string,
 *   apiKey?: string,
 *   messages: ModelMessage[],
 *   system?: string,
 *   temperature?: number,
 *   maxOutputTokens?: number,
 * }
 *
 * Returns: Text stream response (UTF-8 chunks)
 */
llmRouter.post('/chat', async (c) => {
  const body = await c.req.json<{
    provider?: string
    model?: string
    apiKey?: string
    messages?: ModelMessage[]
    system?: string
    temperature?: number
    maxOutputTokens?: number
  }>()

  // Validate messages
  if (!body.messages || !Array.isArray(body.messages) || body.messages.length === 0) {
    return c.json({ error: 'messages array is required and must not be empty' }, 400)
  }

  // Resolve API key (body or stored)
  const params = validateProviderParams({
    ...body,
    apiKey: resolveApiKey(body.apiKey, body.provider || ''),
  })

  const model = createModel(params)

  const result = streamText({
    model,
    messages: body.messages,
    system: body.system,
    temperature: body.temperature,
    maxOutputTokens: body.maxOutputTokens,
  })

  return result.toTextStreamResponse()
})

/**
 * POST /api/llm/generate-object — Structured JSON generation with Zod schema.
 *
 * Body: {
 *   provider: 'openai' | 'anthropic' | 'google' | 'vertex',
 *   model?: string,
 *   apiKey?: string,
 *   prompt: string,
 *   system?: string,
 *   schemaName: string,
 *   schemaDescription?: string,
 *   schema: ZodSchemaDefinition,
 *   temperature?: number,
 *   maxTokens?: number,
 * }
 *
 * The `schema` field accepts a JSON-compatible Zod schema definition.
 * Predefined schemas are available via `schemaName`.
 *
 * Returns: { object: T, usage: TokenUsage }
 */
llmRouter.post('/generate-object', async (c) => {
  const body = await c.req.json<{
    provider?: string
    model?: string
    apiKey?: string
    prompt?: string
    messages?: ModelMessage[]
    system?: string
    schemaName?: string
    temperature?: number
    maxOutputTokens?: number
  }>()

  if (!body.prompt && (!body.messages || body.messages.length === 0)) {
    return c.json({ error: 'Either prompt or messages is required' }, 400)
  }

  if (!body.schemaName) {
    return c.json({ error: 'schemaName is required' }, 400)
  }

  const schema = getSchema(body.schemaName)
  if (!schema) {
    return c.json({ error: `Unknown schema: ${body.schemaName}. Available: ${Object.keys(SCHEMAS).join(', ')}` }, 400)
  }

  const params = validateProviderParams({
    ...body,
    apiKey: resolveApiKey(body.apiKey, body.provider || ''),
  })

  const model = createModel(params)

  // generateObject requires either prompt or messages (not both optional)
  const baseOptions = {
    model,
    schema,
    system: body.system,
    temperature: body.temperature,
    maxOutputTokens: body.maxOutputTokens,
  }

  const result = body.messages && body.messages.length > 0
    ? await generateObject({ ...baseOptions, messages: body.messages })
    : await generateObject({ ...baseOptions, prompt: body.prompt || '' })

  return c.json({
    object: result.object,
    usage: result.usage,
  })
})

// ============================================================
// Predefined Schemas
// Clients reference these by name to avoid sending schema over wire.
// ============================================================

const mindmapNodeSchema = z.object({
  nodes: z.array(
    z.object({
      id: z.string().describe('Unique node identifier'),
      label: z.string().describe('Display text for the node'),
      children: z
        .array(z.string())
        .optional()
        .describe('IDs of child nodes'),
    })
  ).describe('List of mindmap nodes to create'),
})

const noteGenerationSchema = z.object({
  note: z.string().describe('Generated note content in markdown format'),
  keywords: z.array(z.string()).describe('Key concepts extracted'),
})

const scamperSchema = z.object({
  substitute: z.string().describe('What can be substituted?'),
  combine: z.string().describe('What can be combined?'),
  adapt: z.string().describe('What can be adapted?'),
  modify: z.string().describe('What can be modified/magnified?'),
  putToOtherUse: z.string().describe('What other uses are possible?'),
  eliminate: z.string().describe('What can be eliminated?'),
  reverse: z.string().describe('What can be reversed/rearranged?'),
})

const summarySchema = z.object({
  summary: z.string().describe('Concise summary of the content'),
  keyPoints: z.array(z.string()).describe('Main points extracted'),
  hierarchy: z.array(
    z.object({
      topic: z.string(),
      subtopics: z.array(z.string()),
    })
  ).describe('Hierarchical structure of concepts'),
})

const SCHEMAS: Record<string, z.ZodSchema> = {
  'mindmap-nodes': mindmapNodeSchema,
  'note-generation': noteGenerationSchema,
  'scamper': scamperSchema,
  'summary': summarySchema,
}

function getSchema(name: string): z.ZodSchema | undefined {
  return SCHEMAS[name]
}
