import { Hono } from 'hono'

// ============================================================
// Antigravity OAuth Routes
// Implements Google OAuth + Antigravity API proxy for accessing
// premium AI models (Claude, Gemini) via Google's Antigravity gateway.
// ============================================================

// --- Antigravity Constants (from opencode-antigravity-auth) ---
const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v1/userinfo?alt=json'

const ANTIGRAVITY_CLIENT_ID = '1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com'
const ANTIGRAVITY_CLIENT_SECRET = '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'

const ANTIGRAVITY_SCOPES = [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/cclog',
  'https://www.googleapis.com/auth/experimentsandconfigs',
]

// Endpoint fallback order (daily → autopush → prod)
const ANTIGRAVITY_ENDPOINTS = [
  'https://daily-cloudcode-pa.sandbox.googleapis.com',
  'https://autopush-cloudcode-pa.sandbox.googleapis.com',
  'https://cloudcode-pa.googleapis.com',
] as const

const ANTIGRAVITY_HEADERS = {
  'User-Agent': 'antigravity/1.11.5 windows/amd64',
  'X-Goog-Api-Client': 'google-cloud-sdk vscode_cloudshelleditor/0.1',
  'Client-Metadata': '{"ideType":"IDE_UNSPECIFIED","platform":"PLATFORM_UNSPECIFIED","pluginType":"GEMINI"}',
} as const

const DEFAULT_PROJECT_ID = 'rising-fact-p41fc'

// --- Token Cache (in-memory per-process) ---
interface TokenCache {
  accessToken: string
  expiresAt: number  // timestamp
}
const tokenCacheMap = new Map<string, TokenCache>()

function getRedirectUri(): string {
  return process.env.ANTIGRAVITY_REDIRECT_URI || 'http://localhost:5173/auth/callback/antigravity'
}

export const antigravityOAuthRouter = new Hono()

// ─────────────────────────────────────────────────────────────
// GET /config — Returns whether Antigravity OAuth is available
// ─────────────────────────────────────────────────────────────
antigravityOAuthRouter.get('/config', (c) => {
  return c.json({
    enabled: true,
    authorizeUrl: GOOGLE_AUTHORIZE_URL,
    clientId: ANTIGRAVITY_CLIENT_ID,
    redirectUri: getRedirectUri(),
  })
})

// ─────────────────────────────────────────────────────────────
// POST /start — Initiates Google OAuth flow
// Body: { code_challenge: string, state?: string }
// Returns: { url: string }
// ─────────────────────────────────────────────────────────────
antigravityOAuthRouter.post('/start', async (c) => {
  const body = await c.req.json<{
    code_challenge?: string
    state?: string
  }>()

  const { code_challenge, state } = body

  if (!code_challenge || typeof code_challenge !== 'string' || code_challenge.trim().length === 0) {
    return c.json({ error: 'code_challenge is required' }, 400)
  }

  const params = new URLSearchParams({
    client_id: ANTIGRAVITY_CLIENT_ID,
    response_type: 'code',
    redirect_uri: getRedirectUri(),
    scope: ANTIGRAVITY_SCOPES.join(' '),
    code_challenge: code_challenge.trim(),
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
    state: state?.trim() || '',
  })

  const url = `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`
  return c.json({ url })
})

// ─────────────────────────────────────────────────────────────
// POST /exchange — Exchanges auth code for tokens + resolves project
// Body: { code: string, verifier: string, state?: string }
// Returns: { refreshToken, email, projectId }
// ─────────────────────────────────────────────────────────────
antigravityOAuthRouter.post('/exchange', async (c) => {
  const body = await c.req.json<{
    code?: string
    verifier?: string
    state?: string
  }>()

  const { code, verifier } = body

  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    return c.json({ error: 'code is required' }, 400)
  }

  if (!verifier || typeof verifier !== 'string' || verifier.trim().length === 0) {
    return c.json({ error: 'verifier is required' }, 400)
  }

  // 1. Exchange code for tokens
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: ANTIGRAVITY_CLIENT_ID,
      client_secret: ANTIGRAVITY_CLIENT_SECRET,
      code: code.trim(),
      grant_type: 'authorization_code',
      redirect_uri: getRedirectUri(),
      code_verifier: verifier.trim(),
    }),
  })

  if (!tokenResponse.ok) {
    const errorData = await tokenResponse.text()
    console.error('[antigravity-oauth] Token exchange failed:', tokenResponse.status, errorData)
    return c.json(
      { error: 'Token exchange failed', details: errorData },
      tokenResponse.status as 400
    )
  }

  const tokenData = await tokenResponse.json() as {
    access_token: string
    refresh_token?: string
    expires_in: number
  }

  if (!tokenData.refresh_token) {
    return c.json({ error: 'No refresh token received. Try revoking access and re-authenticating.' }, 400)
  }

  // 2. Fetch user info (email)
  let email = ''
  try {
    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })
    if (userInfoRes.ok) {
      const userInfo = await userInfoRes.json() as { email?: string }
      email = userInfo.email || ''
    }
  } catch {
    // non-critical
  }

  // 3. Resolve Antigravity project ID
  let projectId = ''
  try {
    projectId = await fetchProjectId(tokenData.access_token)
  } catch {
    // fallback to default
  }
  if (!projectId) {
    projectId = DEFAULT_PROJECT_ID
  }

  // 4. Pack refresh token (format: refreshToken|projectId)
  const packedRefreshToken = `${tokenData.refresh_token}|${projectId}`

  // Cache access token
  tokenCacheMap.set(packedRefreshToken, {
    accessToken: tokenData.access_token,
    expiresAt: Date.now() + (tokenData.expires_in - 60) * 1000,
  })

  return c.json({
    refreshToken: packedRefreshToken,
    email,
    projectId,
  })
})

// ─────────────────────────────────────────────────────────────
// POST /refresh — Refreshes access token
// Body: { refreshToken: string }
// Returns: { accessToken: string, expiresIn: number }
// ─────────────────────────────────────────────────────────────
antigravityOAuthRouter.post('/refresh', async (c) => {
  const body = await c.req.json<{ refreshToken?: string }>()
  const { refreshToken } = body

  if (!refreshToken || typeof refreshToken !== 'string') {
    return c.json({ error: 'refreshToken is required' }, 400)
  }

  const result = await refreshAccessToken(refreshToken)
  if (!result) {
    return c.json({ error: 'Token refresh failed' }, 401)
  }

  return c.json({
    accessToken: result.accessToken,
    expiresIn: result.expiresIn,
  })
})

// ─────────────────────────────────────────────────────────────
// POST /proxy — Proxies LLM requests to Antigravity API
// Body: {
//   refreshToken: string,
//   model: string,
//   contents: Array<{ role, parts }>,
//   generationConfig?: object,
//   systemInstruction?: object,
//   tools?: Array,
//   stream?: boolean,
// }
// Returns: SSE stream or JSON response
// ─────────────────────────────────────────────────────────────
antigravityOAuthRouter.post('/proxy', async (c) => {
  const body = await c.req.json<{
    refreshToken?: string
    model?: string
    contents?: unknown[]
    generationConfig?: Record<string, unknown>
    systemInstruction?: unknown
    tools?: unknown[]
    stream?: boolean
  }>()

  const { refreshToken, model, contents, generationConfig, systemInstruction, tools } = body
  const streaming = body.stream !== false  // default: stream

  if (!refreshToken || typeof refreshToken !== 'string') {
    return c.json({ error: 'refreshToken is required' }, 400)
  }

  if (!model || typeof model !== 'string') {
    return c.json({ error: 'model is required' }, 400)
  }

  if (!contents || !Array.isArray(contents) || contents.length === 0) {
    return c.json({ error: 'contents array is required' }, 400)
  }

  // 1. Get valid access token
  const accessToken = await getValidAccessToken(refreshToken)
  if (!accessToken) {
    return c.json({ error: 'Failed to obtain access token. Re-authenticate.' }, 401)
  }

  // 2. Parse project ID from packed refresh token
  const projectId = parseProjectId(refreshToken)

  // 3. Build Antigravity request body
  const requestPayload: Record<string, unknown> = { contents }
  if (generationConfig) requestPayload.generationConfig = generationConfig
  if (systemInstruction) requestPayload.systemInstruction = systemInstruction
  if (tools) requestPayload.tools = tools

  const antigravityBody = {
    project: projectId,
    model,
    request: requestPayload,
  }

  // 4. Try endpoints with fallback
  const action = streaming ? 'streamGenerateContent' : 'generateContent'
  const urlSuffix = streaming ? '?alt=sse' : ''

  let lastError: string | null = null

  for (const endpoint of ANTIGRAVITY_ENDPOINTS) {
    const url = `${endpoint}/v1internal:${action}${urlSuffix}`

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          ...ANTIGRAVITY_HEADERS,
        },
        body: JSON.stringify(antigravityBody),
      })

      if (response.status === 429) {
        // Rate limited — let client handle retry logic
        const errorBody = await response.text()
        return c.json({ error: 'Rate limited', details: errorBody, status: 429 }, 429)
      }

      if (!response.ok) {
        lastError = await response.text()
        // Try next endpoint on 5xx
        if (response.status >= 500) continue
        return c.json(
          { error: 'Antigravity API error', details: lastError, status: response.status },
          response.status as 400
        )
      }

      // 5. Stream or return response
      if (streaming && response.body) {
        // Pass through SSE stream
        return new Response(response.body, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
          },
        })
      }

      // Non-streaming: return JSON
      const result = await response.json()
      return c.json(result)

    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
      continue  // try next endpoint
    }
  }

  return c.json({ error: 'All Antigravity endpoints failed', details: lastError }, 502)
})

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function parseProjectId(packedRefreshToken: string): string {
  const parts = packedRefreshToken.split('|')
  return parts[1] || DEFAULT_PROJECT_ID
}

function parseRefreshToken(packedRefreshToken: string): string {
  return packedRefreshToken.split('|')[0] || ''
}

async function getValidAccessToken(packedRefreshToken: string): Promise<string | null> {
  // Check cache
  const cached = tokenCacheMap.get(packedRefreshToken)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.accessToken
  }

  // Refresh
  const result = await refreshAccessToken(packedRefreshToken)
  return result?.accessToken || null
}

async function refreshAccessToken(packedRefreshToken: string): Promise<{ accessToken: string; expiresIn: number } | null> {
  const rawToken = parseRefreshToken(packedRefreshToken)
  if (!rawToken) return null

  try {
    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: rawToken,
        client_id: ANTIGRAVITY_CLIENT_ID,
        client_secret: ANTIGRAVITY_CLIENT_SECRET,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('[antigravity] Token refresh failed:', response.status, errorText)
      return null
    }

    const data = await response.json() as {
      access_token: string
      expires_in: number
    }

    // Update cache
    tokenCacheMap.set(packedRefreshToken, {
      accessToken: data.access_token,
      expiresAt: Date.now() + (data.expires_in - 60) * 1000,
    })

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in,
    }
  } catch (err) {
    console.error('[antigravity] Token refresh error:', err)
    return null
  }
}

async function fetchProjectId(accessToken: string): Promise<string> {
  const loadEndpoints = [
    'https://cloudcode-pa.googleapis.com',
    'https://daily-cloudcode-pa.sandbox.googleapis.com',
    'https://autopush-cloudcode-pa.sandbox.googleapis.com',
  ]

  for (const endpoint of loadEndpoints) {
    try {
      const url = `${endpoint}/v1internal:loadCodeAssist`
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'google-api-nodejs-client/9.15.1',
          'X-Goog-Api-Client': 'google-cloud-sdk vscode_cloudshelleditor/0.1',
          'Client-Metadata': ANTIGRAVITY_HEADERS['Client-Metadata'],
        },
        body: JSON.stringify({
          metadata: {
            ideType: 'IDE_UNSPECIFIED',
            platform: 'PLATFORM_UNSPECIFIED',
            pluginType: 'GEMINI',
          },
        }),
        signal: AbortSignal.timeout(10000),
      })

      if (!response.ok) continue

      const data = await response.json() as Record<string, unknown>
      if (typeof data.cloudaicompanionProject === 'string' && data.cloudaicompanionProject) {
        return data.cloudaicompanionProject
      }
      const nested = data.cloudaicompanionProject as Record<string, unknown> | undefined
      if (nested && typeof nested.id === 'string' && nested.id) {
        return nested.id
      }
    } catch {
      continue
    }
  }

  return ''
}
