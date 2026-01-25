import { Hono } from 'hono'

// ============================================================
// Anthropic OAuth Routes
// Uses the same client ID as opencode-anthropic-auth plugin.
// Implements PKCE OAuth flow with manual code entry.
// ============================================================

// --- Anthropic OAuth Constants (from opencode-anthropic-auth) ---
const ANTHROPIC_AUTHORIZE_URL = 'https://console.anthropic.com/oauth/authorize'
const ANTHROPIC_TOKEN_URL = 'https://console.anthropic.com/v1/oauth/token'
const ANTHROPIC_API_KEY_URL = 'https://api.anthropic.com/api/oauth/claude_cli/create_api_key'

const ANTHROPIC_CLIENT_ID = '9d1c250a-e61b-44d9-88ed-5944d1962f5e'
// IMPORTANT: Redirect to Anthropic's own callback page (displays code to user)
const ANTHROPIC_REDIRECT_URI = 'https://console.anthropic.com/oauth/code/callback'
const ANTHROPIC_OAUTH_SCOPE = 'org:create_api_key user:profile user:inference'

export const anthropicOAuthRouter = new Hono()

/**
 * GET /api/anthropic-oauth/config
 * Returns OAuth configuration.
 */
anthropicOAuthRouter.get('/config', (c) => {
  return c.json({
    enabled: true,
    authorizeUrl: ANTHROPIC_AUTHORIZE_URL,
    clientId: ANTHROPIC_CLIENT_ID,
    redirectUri: ANTHROPIC_REDIRECT_URI,
  })
})

/**
 * POST /api/anthropic-oauth/start
 * Initiates the OAuth flow by returning the authorization URL.
 * User will be redirected to Anthropic's page which displays a code.
 *
 * Body: {
 *   code_challenge: string  — PKCE code challenge (S256)
 * }
 *
 * Returns: { url: string, verifier: string }
 */
anthropicOAuthRouter.post('/start', async (c) => {
  const body = await c.req.json<{
    code_challenge?: string
    verifier?: string
  }>()

  const { code_challenge, verifier } = body

  if (!code_challenge || typeof code_challenge !== 'string' || code_challenge.trim().length === 0) {
    return c.json({ error: 'code_challenge is required' }, 400)
  }

  if (!verifier || typeof verifier !== 'string' || verifier.trim().length === 0) {
    return c.json({ error: 'verifier is required' }, 400)
  }

  // opencode-anthropic-auth sets state = verifier
  const params = new URLSearchParams({
    code: 'true',  // Tells Anthropic to display the code on their page
    client_id: ANTHROPIC_CLIENT_ID,
    response_type: 'code',
    redirect_uri: ANTHROPIC_REDIRECT_URI,
    scope: ANTHROPIC_OAUTH_SCOPE,
    code_challenge: code_challenge.trim(),
    code_challenge_method: 'S256',
    state: verifier.trim(),  // opencode sets state = verifier
  })

  const url = `${ANTHROPIC_AUTHORIZE_URL}?${params.toString()}`
  return c.json({ url })
})

/**
 * POST /api/anthropic-oauth/exchange
 * Exchanges an authorization code for an access token.
 * Code format: "actual_code#state" (state = verifier)
 *
 * Body: {
 *   code: string       — authorization code (contains '#state' suffix)
 *   verifier: string   — PKCE code verifier
 * }
 *
 * Returns: { access_token, refresh_token?, expires_in? }
 */
anthropicOAuthRouter.post('/exchange', async (c) => {
  const body = await c.req.json<{
    code?: string
    verifier?: string
  }>()

  const { code, verifier } = body

  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    return c.json({ error: 'code is required' }, 400)
  }

  if (!verifier || typeof verifier !== 'string' || verifier.trim().length === 0) {
    return c.json({ error: 'verifier is required' }, 400)
  }

  // Split code#state format
  const splits = code.trim().split('#')
  const actualCode = splits[0]
  const state = splits[1] || undefined

  const tokenBody = {
    code: actualCode,
    state,
    grant_type: 'authorization_code',
    client_id: ANTHROPIC_CLIENT_ID,
    redirect_uri: ANTHROPIC_REDIRECT_URI,
    code_verifier: verifier.trim(),
  }

  const tokenResponse = await fetch(ANTHROPIC_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tokenBody),
  })

  if (!tokenResponse.ok) {
    const errorData = await tokenResponse.text()
    console.error('[anthropic-oauth] Token exchange failed:', tokenResponse.status, errorData)
    return c.json(
      { error: 'Token exchange failed', details: errorData },
      tokenResponse.status as 400
    )
  }

  const tokenData = await tokenResponse.json() as {
    access_token: string
    refresh_token?: string
    expires_in?: number
  }

  return c.json({
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token,
    expires_in: tokenData.expires_in,
  })
})

/**
 * POST /api/anthropic-oauth/refresh
 * Refreshes an access token using a refresh token.
 *
 * Body: { refreshToken: string }
 * Returns: { access_token, refresh_token?, expires_in? }
 */
anthropicOAuthRouter.post('/refresh', async (c) => {
  const body = await c.req.json<{
    refreshToken?: string
  }>()

  const { refreshToken } = body

  if (!refreshToken || typeof refreshToken !== 'string' || refreshToken.trim().length === 0) {
    return c.json({ error: 'refreshToken is required' }, 400)
  }

  const refreshBody = {
    grant_type: 'refresh_token',
    refresh_token: refreshToken.trim(),
    client_id: ANTHROPIC_CLIENT_ID,
  }

  const refreshResponse = await fetch(ANTHROPIC_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(refreshBody),
  })

  if (!refreshResponse.ok) {
    const errorData = await refreshResponse.text()
    console.error('[anthropic-oauth] Token refresh failed:', refreshResponse.status, errorData)
    return c.json(
      { error: 'Token refresh failed', details: errorData },
      refreshResponse.status as 400
    )
  }

  const refreshData = await refreshResponse.json() as {
    access_token: string
    refresh_token?: string
    expires_in?: number
  }

  return c.json({
    access_token: refreshData.access_token,
    refresh_token: refreshData.refresh_token,
    expires_in: refreshData.expires_in,
  })
})

/**
 * POST /api/anthropic-oauth/create-api-key
 * Creates an Anthropic API key using an OAuth access token.
 *
 * Body: {
 *   accessToken: string  — OAuth access token from exchange step
 * }
 *
 * Returns: { api_key: string }
 */
anthropicOAuthRouter.post('/create-api-key', async (c) => {
  const body = await c.req.json<{
    accessToken?: string
  }>()

  const { accessToken } = body

  if (!accessToken || typeof accessToken !== 'string' || accessToken.trim().length === 0) {
    return c.json({ error: 'accessToken is required' }, 400)
  }

  const apiKeyResponse = await fetch(ANTHROPIC_API_KEY_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken.trim()}`,
      'Content-Type': 'application/json',
    },
  })

  if (!apiKeyResponse.ok) {
    const errorData = await apiKeyResponse.text()
    console.error('[anthropic-oauth] API key creation failed:', apiKeyResponse.status, errorData)
    return c.json(
      { error: 'API key creation failed', details: errorData },
      apiKeyResponse.status as 400
    )
  }

  const keyData = await apiKeyResponse.json() as {
    raw_key?: string
    api_key?: string
  }

  return c.json({
    api_key: keyData.raw_key || keyData.api_key,
  })
})

// ============================================================
// Proxy endpoint for Claude Pro/Max OAuth users
// Uses OAuth token directly instead of API key
// ============================================================

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages'
const TOOL_PREFIX = 'mcp_'

/**
 * POST /api/anthropic-oauth/proxy
 * Proxies requests to Anthropic API using OAuth Bearer token.
 * For Claude Pro/Max subscribers who can't create API keys.
 *
 * Body: {
 *   accessToken: string,
 *   refreshToken: string,
 *   messages: array,
 *   system?: string,
 *   model?: string,
 *   max_tokens?: number,
 *   temperature?: number,
 *   tools?: array,
 *   stream?: boolean,
 * }
 */
anthropicOAuthRouter.post('/proxy', async (c) => {
  const body = await c.req.json<{
    accessToken?: string
    refreshToken?: string
    messages?: unknown[]
    system?: string | unknown[]
    model?: string
    max_tokens?: number
    temperature?: number
    tools?: unknown[]
    stream?: boolean
  }>()

  let { accessToken } = body
  const { refreshToken, messages, system, model, max_tokens, temperature, tools, stream } = body

  if (!accessToken || typeof accessToken !== 'string') {
    return c.json({ error: 'accessToken is required' }, 400)
  }

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return c.json({ error: 'messages array is required' }, 400)
  }

  // Token refresh if needed (caller should check expiry, but we handle refresh here too)
  let tokenRefreshed = false
  let newTokens: { access_token?: string; refresh_token?: string; expires_in?: number } | null = null

  // Build request body
  const anthropicBody: Record<string, unknown> = {
    model: model || 'claude-sonnet-4-20250514',
    messages: processMessages(messages),
    max_tokens: max_tokens || 8192,
  }

  if (temperature !== undefined) {
    anthropicBody.temperature = temperature
  }

  // Sanitize system prompt (replace "OpenCode" with "Claude Code")
  if (system) {
    anthropicBody.system = sanitizeSystem(system)
  }

  // Add tool prefix
  if (tools && Array.isArray(tools) && tools.length > 0) {
    anthropicBody.tools = tools.map((tool: unknown) => {
      if (typeof tool !== 'object' || tool === null) return tool
      const t = tool as Record<string, unknown>
      return {
        ...t,
        name: t.name ? `${TOOL_PREFIX}${t.name}` : t.name,
      }
    })
  }

  if (stream) {
    anthropicBody.stream = true
  }

  // Make request with Bearer token
  const makeRequest = async (token: string) => {
    return fetch(`${ANTHROPIC_API_URL}?beta=true`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'anthropic-beta': 'oauth-2025-04-20,interleaved-thinking-2025-05-14',
        'anthropic-version': '2023-06-01',
        'User-Agent': 'claude-cli/2.1.2 (external, cli)',
      },
      body: JSON.stringify(anthropicBody),
    })
  }

  let response = await makeRequest(accessToken)

  // If 401, try to refresh token
  if (response.status === 401 && refreshToken) {
    console.log('[anthropic-oauth-proxy] Token expired, refreshing...')
    const refreshResult = await refreshAccessToken(refreshToken)
    if (refreshResult) {
      accessToken = refreshResult.access_token
      newTokens = refreshResult
      tokenRefreshed = true
      response = await makeRequest(accessToken)
    }
  }

  if (!response.ok) {
    const errorBody = await response.text()
    console.error('[anthropic-oauth-proxy] API error:', response.status, errorBody)
    return c.json(
      { error: 'Anthropic API error', status: response.status, details: errorBody },
      response.status as 400
    )
  }

  // Handle streaming response
  if (stream && response.body) {
    const reader = response.body.getReader()
    const encoder = new TextEncoder()
    const decoder = new TextDecoder()

    const transformedStream = new ReadableStream({
      async pull(controller) {
        const { done, value } = await reader.read()
        if (done) {
          // If token was refreshed, send new tokens at the end
          if (tokenRefreshed && newTokens) {
            const tokenEvent = `event: token_refresh\ndata: ${JSON.stringify(newTokens)}\n\n`
            controller.enqueue(encoder.encode(tokenEvent))
          }
          controller.close()
          return
        }

        // Remove mcp_ prefix from tool names in response
        let text = decoder.decode(value, { stream: true })
        text = text.replace(/"name"\s*:\s*"mcp_([^"]+)"/g, '"name": "$1"')
        controller.enqueue(encoder.encode(text))
      },
    })

    return new Response(transformedStream, {
      status: response.status,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        ...(tokenRefreshed && newTokens ? {
          'X-Token-Refreshed': 'true',
          'X-New-Access-Token': newTokens.access_token || '',
          'X-New-Refresh-Token': newTokens.refresh_token || '',
          'X-New-Expires-In': String(newTokens.expires_in || 0),
        } : {}),
      },
    })
  }

  // Non-streaming response
  const data = await response.json() as Record<string, unknown>
  
  // Remove mcp_ prefix from tool names
  const processedData = removeToolPrefix(data) as Record<string, unknown>

  return c.json({
    ...processedData,
    ...(tokenRefreshed && newTokens ? { _tokenRefresh: newTokens } : {}),
  })
})

// Helper: Refresh access token
async function refreshAccessToken(refreshToken: string): Promise<{
  access_token: string
  refresh_token?: string
  expires_in?: number
} | null> {
  try {
    const response = await fetch(ANTHROPIC_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: ANTHROPIC_CLIENT_ID,
      }),
    })

    if (!response.ok) {
      console.error('[anthropic-oauth] Token refresh failed:', response.status)
      return null
    }

    return await response.json() as {
      access_token: string
      refresh_token?: string
      expires_in?: number
    }
  } catch (err) {
    console.error('[anthropic-oauth] Token refresh error:', err)
    return null
  }
}

// Helper: Sanitize system prompt (replace "OpenCode" with "Claude Code")
function sanitizeSystem(system: string | unknown[]): string | unknown[] {
  if (typeof system === 'string') {
    return system
      .replace(/OpenCode/g, 'Claude Code')
      .replace(/opencode/gi, 'Claude')
  }

  if (Array.isArray(system)) {
    return system.map((item: unknown) => {
      if (typeof item === 'object' && item !== null) {
        const obj = item as Record<string, unknown>
        if (obj.type === 'text' && typeof obj.text === 'string') {
          return {
            ...obj,
            text: (obj.text as string)
              .replace(/OpenCode/g, 'Claude Code')
              .replace(/opencode/gi, 'Claude'),
          }
        }
      }
      return item
    })
  }

  return system
}

// Helper: Process messages (add tool prefix to tool_use blocks)
function processMessages(messages: unknown[]): unknown[] {
  return messages.map((msg: unknown) => {
    if (typeof msg !== 'object' || msg === null) return msg
    const message = msg as Record<string, unknown>
    
    if (message.content && Array.isArray(message.content)) {
      message.content = (message.content as unknown[]).map((block: unknown) => {
        if (typeof block !== 'object' || block === null) return block
        const b = block as Record<string, unknown>
        if (b.type === 'tool_use' && b.name) {
          return { ...b, name: `${TOOL_PREFIX}${b.name}` }
        }
        return block
      })
    }
    return message
  })
}

// Helper: Remove tool prefix from response
function removeToolPrefix(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data
  
  const obj = data as Record<string, unknown>
  if (obj.content && Array.isArray(obj.content)) {
    obj.content = (obj.content as unknown[]).map((block: unknown) => {
      if (typeof block !== 'object' || block === null) return block
      const b = block as Record<string, unknown>
      if (b.type === 'tool_use' && typeof b.name === 'string' && b.name.startsWith(TOOL_PREFIX)) {
        return { ...b, name: b.name.slice(TOOL_PREFIX.length) }
      }
      return block
    })
  }
  
  return obj
}
