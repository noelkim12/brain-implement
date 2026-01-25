import { Hono } from 'hono'
import { createServer, type Server } from 'http'

// ============================================================
// OpenAI Codex OAuth Routes
// Implements OpenAI OAuth + Codex API proxy for accessing
// GPT-5.x Codex models via ChatGPT Plus/Pro subscription.
// Based on: https://github.com/numman-ali/opencode-openai-codex-auth
// ============================================================

// --- OpenAI OAuth Constants ---
const OPENAI_AUTHORIZE_URL = 'https://auth.openai.com/oauth/authorize'
const OPENAI_TOKEN_URL = 'https://auth.openai.com/oauth/token'
const OPENAI_CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann'

// CRITICAL: OpenAI only accepts this exact redirect_uri for this client_id
const OAUTH_CALLBACK_PORT = 1455
const OAUTH_REDIRECT_URI = `http://localhost:${OAUTH_CALLBACK_PORT}/auth/callback`

// Scopes for OpenAI OAuth
const OPENAI_SCOPES = 'openid profile email offline_access'

// Codex API endpoint
const CODEX_BASE_URL = 'https://chatgpt.com/backend-api'
const CODEX_ENDPOINT = '/codex/responses'

// JWT claim path for account ID
const JWT_CLAIM_PATH = 'https://api.openai.com/auth'

// --- In-memory state for OAuth flow ---
interface PendingAuth {
  verifier: string
  state: string
  createdAt: number
}
const pendingAuthMap = new Map<string, PendingAuth>()

// --- Token Cache (in-memory per-process) ---
interface TokenCache {
  accessToken: string
  expiresAt: number
}
const tokenCacheMap = new Map<string, TokenCache>()

// --- Callback server state ---
let callbackServer: Server | null = null

function getFrontendUrl(): string {
  return process.env.FRONTEND_URL || 'http://localhost:5173'
}

export const codexOAuthRouter = new Hono()

// ─────────────────────────────────────────────────────────────
// GET /config — Returns whether Codex OAuth is available
// ─────────────────────────────────────────────────────────────
codexOAuthRouter.get('/config', (c) => {
  return c.json({
    enabled: true,
    authorizeUrl: OPENAI_AUTHORIZE_URL,
    clientId: OPENAI_CLIENT_ID,
    redirectUri: OAUTH_REDIRECT_URI,
    callbackPort: OAUTH_CALLBACK_PORT,
  })
})

// ─────────────────────────────────────────────────────────────
// POST /start — Initiates OpenAI OAuth flow with PKCE
// Body: { code_challenge: string, code_verifier: string, state: string }
// Returns: { url: string }
// 
// NOTE: verifier is stored server-side because the callback goes
// to port 1455, not the frontend. Frontend must send verifier here.
// ─────────────────────────────────────────────────────────────
codexOAuthRouter.post('/start', async (c) => {
  const body = await c.req.json<{
    code_challenge?: string
    code_verifier?: string
    state?: string
  }>()

  const { code_challenge, code_verifier, state } = body

  if (!code_challenge || typeof code_challenge !== 'string' || code_challenge.trim().length === 0) {
    return c.json({ error: 'code_challenge is required' }, 400)
  }

  if (!code_verifier || typeof code_verifier !== 'string' || code_verifier.trim().length === 0) {
    return c.json({ error: 'code_verifier is required' }, 400)
  }

  if (!state || typeof state !== 'string' || state.trim().length === 0) {
    return c.json({ error: 'state is required' }, 400)
  }

  // Store verifier server-side (keyed by state)
  pendingAuthMap.set(state.trim(), {
    verifier: code_verifier.trim(),
    state: state.trim(),
    createdAt: Date.now(),
  })

  // Clean up old pending auths (older than 10 minutes)
  const now = Date.now()
  for (const [key, value] of pendingAuthMap.entries()) {
    if (now - value.createdAt > 10 * 60 * 1000) {
      pendingAuthMap.delete(key)
    }
  }

  // Start callback server on port 1455
  try {
    await startCallbackServer()
  } catch (err) {
    console.error('[codex-oauth] Failed to start callback server:', err)
    return c.json({ error: 'Failed to start OAuth callback server. Port 1455 may be in use.' }, 500)
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: OPENAI_CLIENT_ID,
    redirect_uri: OAUTH_REDIRECT_URI,
    scope: OPENAI_SCOPES,
    code_challenge: code_challenge.trim(),
    code_challenge_method: 'S256',
    state: state.trim(),
    // Codex-specific parameters
    id_token_add_organizations: 'true',
    codex_cli_simplified_flow: 'true',
    originator: 'codex_cli_rs',
  })

  const url = `${OPENAI_AUTHORIZE_URL}?${params.toString()}`
  return c.json({ url })
})

// ─────────────────────────────────────────────────────────────
// GET /poll — Poll for OAuth completion (called by frontend)
// Query: ?state=xxx
// Returns: { status: 'pending' | 'success' | 'error', data?: {...} }
// ─────────────────────────────────────────────────────────────
codexOAuthRouter.get('/poll', async (c) => {
  const state = c.req.query('state')
  
  if (!state) {
    return c.json({ error: 'state is required' }, 400)
  }

  const pending = pendingAuthMap.get(state)
  if (!pending) {
    return c.json({ status: 'error', error: 'Invalid or expired state' })
  }

  // Check if we have a result
  const result = authResultMap.get(state)
  if (result) {
    authResultMap.delete(state)
    pendingAuthMap.delete(state)
    
    if (result.error) {
      return c.json({ status: 'error', error: result.error })
    }
    
    return c.json({ 
      status: 'success', 
      data: {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresAt: result.expiresAt,
        accountId: result.accountId,
      }
    })
  }

  return c.json({ status: 'pending' })
})

// --- Auth result storage ---
interface AuthResult {
  accessToken?: string
  refreshToken?: string
  expiresAt?: number
  accountId?: string
  error?: string
}
const authResultMap = new Map<string, AuthResult>()

// ─────────────────────────────────────────────────────────────
// Callback Server on Port 1455
// ─────────────────────────────────────────────────────────────
async function startCallbackServer(): Promise<void> {
  if (callbackServer) {
    return // Already running
  }

  return new Promise((resolve, reject) => {
    callbackServer = createServer(async (req, res) => {
      const url = new URL(req.url || '', `http://localhost:${OAUTH_CALLBACK_PORT}`)
      
      if (url.pathname !== '/auth/callback') {
        res.writeHead(404)
        res.end('Not Found')
        return
      }

      const code = url.searchParams.get('code')
      const state = url.searchParams.get('state')
      const error = url.searchParams.get('error')
      const errorDescription = url.searchParams.get('error_description')

      // Send HTML response immediately
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      
      if (error) {
        console.error('[codex-oauth] OAuth error:', error, errorDescription)
        if (state) {
          authResultMap.set(state, { error: errorDescription || error })
        }
        res.end(getCallbackHtml(false, errorDescription || error))
        return
      }

      if (!code || !state) {
        res.end(getCallbackHtml(false, 'Missing code or state'))
        return
      }

      const pending = pendingAuthMap.get(state)
      if (!pending) {
        res.end(getCallbackHtml(false, 'Invalid or expired state'))
        return
      }

      // Exchange code for tokens
      try {
        const tokenResponse = await fetch(OPENAI_TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: OPENAI_CLIENT_ID,
            code,
            code_verifier: pending.verifier,
            redirect_uri: OAUTH_REDIRECT_URI,
          }),
        })

        if (!tokenResponse.ok) {
          const errorData = await tokenResponse.text()
          console.error('[codex-oauth] Token exchange failed:', tokenResponse.status, errorData)
          authResultMap.set(state, { error: `Token exchange failed: ${errorData}` })
          res.end(getCallbackHtml(false, 'Token exchange failed'))
          return
        }

        const tokenData = await tokenResponse.json() as {
          access_token: string
          refresh_token?: string
          expires_in: number
        }

        if (!tokenData.refresh_token) {
          authResultMap.set(state, { error: 'No refresh token received' })
          res.end(getCallbackHtml(false, 'No refresh token received'))
          return
        }

        const accountId = extractAccountIdFromJWT(tokenData.access_token)
        const expiresAt = Date.now() + tokenData.expires_in * 1000

        // Cache access token
        tokenCacheMap.set(tokenData.refresh_token, {
          accessToken: tokenData.access_token,
          expiresAt: expiresAt - 60000,
        })

        // Store result for polling
        authResultMap.set(state, {
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token,
          expiresAt,
          accountId: accountId || '',
        })

        res.end(getCallbackHtml(true))
        
      } catch (err) {
        console.error('[codex-oauth] Token exchange error:', err)
        authResultMap.set(state, { error: err instanceof Error ? err.message : 'Unknown error' })
        res.end(getCallbackHtml(false, 'Token exchange error'))
      }
    })

    callbackServer.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        reject(new Error(`Port ${OAUTH_CALLBACK_PORT} is already in use`))
      } else {
        reject(err)
      }
    })

    callbackServer.listen(OAUTH_CALLBACK_PORT, '127.0.0.1', () => {
      console.log(`[codex-oauth] Callback server listening on port ${OAUTH_CALLBACK_PORT}`)
      resolve()
      
      // Auto-close after 10 minutes
      setTimeout(() => {
        stopCallbackServer()
      }, 10 * 60 * 1000)
    })
  })
}

function stopCallbackServer(): void {
  if (callbackServer) {
    callbackServer.close()
    callbackServer = null
    console.log('[codex-oauth] Callback server stopped')
  }
}

function getCallbackHtml(success: boolean, error?: string): string {
  const frontendUrl = getFrontendUrl()
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>OpenAI Codex ${success ? '연결 성공' : '연결 실패'}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      background: #0a0a0a;
      color: #fafafa;
    }
    .container {
      text-align: center;
      padding: 2rem;
    }
    .icon {
      font-size: 4rem;
      margin-bottom: 1rem;
    }
    h1 {
      font-size: 1.5rem;
      margin-bottom: 0.5rem;
    }
    p {
      color: #a1a1aa;
      margin-bottom: 1.5rem;
    }
    .error {
      color: #f87171;
      font-size: 0.875rem;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="icon">${success ? '✓' : '✗'}</div>
    <h1>${success ? 'OpenAI Codex 연결 성공!' : 'OpenAI Codex 연결 실패'}</h1>
    <p>${success ? '이 창을 닫고 설정 페이지로 돌아가세요.' : ''}</p>
    ${error ? `<p class="error">${error}</p>` : ''}
    <p>잠시 후 자동으로 이동합니다...</p>
  </div>
  <script>
    setTimeout(() => {
      window.location.href = '${frontendUrl}/settings';
    }, 2000);
  </script>
</body>
</html>`
}

// ─────────────────────────────────────────────────────────────
// POST /refresh — Refreshes access token
// Body: { refreshToken: string }
// Returns: { accessToken: string, expiresIn: number, expiresAt: number }
// ─────────────────────────────────────────────────────────────
codexOAuthRouter.post('/refresh', async (c) => {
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
    expiresAt: result.expiresAt,
    accountId: result.accountId,
  })
})

// ─────────────────────────────────────────────────────────────
// POST /proxy — Proxies LLM requests to Codex API
// ─────────────────────────────────────────────────────────────
codexOAuthRouter.post('/proxy', async (c) => {
  const body = await c.req.json<{
    refreshToken?: string
    accountId?: string
    model?: string
    input?: unknown[]
    instructions?: string
    stream?: boolean
    temperature?: number
    max_output_tokens?: number
    reasoning?: {
      effort?: 'low' | 'medium' | 'high'
    }
  }>()

  const { refreshToken, accountId, model, input, instructions, reasoning } = body
  const streaming = body.stream !== false

  if (!refreshToken || typeof refreshToken !== 'string') {
    return c.json({ error: 'refreshToken is required' }, 400)
  }

  if (!accountId || typeof accountId !== 'string') {
    return c.json({ error: 'accountId is required' }, 400)
  }

  if (!model || typeof model !== 'string') {
    return c.json({ error: 'model is required' }, 400)
  }

  if (!input || !Array.isArray(input) || input.length === 0) {
    return c.json({ error: 'input array is required' }, 400)
  }

  const accessToken = await getValidAccessToken(refreshToken)
  if (!accessToken) {
    return c.json({ error: 'Failed to obtain access token. Re-authenticate.' }, 401)
  }

  const codexBody: Record<string, unknown> = {
    model: normalizeModelName(model),
    input,
    store: false,
  }

  if (instructions) codexBody.instructions = instructions
  if (body.temperature !== undefined) codexBody.temperature = body.temperature
  if (body.max_output_tokens !== undefined) codexBody.max_output_tokens = body.max_output_tokens
  if (reasoning) {
    codexBody.reasoning = {
      effort: reasoning.effort || 'medium',
      summary: 'auto',
    }
  }
  if (streaming) codexBody.stream = true

  const url = `${CODEX_BASE_URL}${CODEX_ENDPOINT}`

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'ChatGPT-Account-Id': accountId,
        'OpenAI-Beta': 'responses=experimental',
        'originator': 'codex_cli_rs',
        'accept': streaming ? 'text/event-stream' : 'application/json',
      },
      body: JSON.stringify(codexBody),
    })

    if (response.status === 429) {
      const errorBody = await response.text()
      return c.json({ error: 'Rate limited', details: errorBody, status: 429 }, 429)
    }

    if (!response.ok) {
      const errorBody = await response.text()
      console.error('[codex-proxy] API error:', response.status, errorBody)
      return c.json(
        { error: 'Codex API error', details: errorBody, status: response.status },
        response.status as 400
      )
    }

    if (streaming && response.body) {
      return new Response(response.body, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      })
    }

    const result = await response.json()
    return c.json(result)

  } catch (err) {
    console.error('[codex-proxy] Request error:', err)
    return c.json({ error: 'Request failed', details: err instanceof Error ? err.message : String(err) }, 500)
  }
})

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function extractAccountIdFromJWT(accessToken: string): string | null {
  try {
    const parts = accessToken.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'))
    const authClaim = payload[JWT_CLAIM_PATH]
    if (authClaim && typeof authClaim.chatgpt_account_id === 'string') {
      return authClaim.chatgpt_account_id
    }
    return null
  } catch {
    return null
  }
}

async function getValidAccessToken(refreshToken: string): Promise<string | null> {
  const cached = tokenCacheMap.get(refreshToken)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.accessToken
  }
  const result = await refreshAccessToken(refreshToken)
  return result?.accessToken || null
}

async function refreshAccessToken(refreshToken: string): Promise<{
  accessToken: string
  expiresIn: number
  expiresAt: number
  accountId: string
} | null> {
  try {
    const response = await fetch(OPENAI_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: OPENAI_CLIENT_ID,
      }),
    })

    if (!response.ok) {
      console.error('[codex-oauth] Token refresh failed:', response.status)
      return null
    }

    const data = await response.json() as {
      access_token: string
      expires_in: number
    }

    const expiresAt = Date.now() + data.expires_in * 1000
    const accountId = extractAccountIdFromJWT(data.access_token) || ''

    tokenCacheMap.set(refreshToken, {
      accessToken: data.access_token,
      expiresAt: expiresAt - 60000,
    })

    return { accessToken: data.access_token, expiresIn: data.expires_in, expiresAt, accountId }
  } catch (err) {
    console.error('[codex-oauth] Token refresh error:', err)
    return null
  }
}

function normalizeModelName(model: string): string {
  const modelMap: Record<string, string> = {
    'gpt-5': 'gpt-5.2',
    'gpt-5-codex': 'gpt-5.2-codex',
    'gpt-5.1': 'gpt-5.1',
    'gpt-5.1-codex': 'gpt-5.1-codex',
    'gpt-5.1-codex-mini': 'gpt-5.1-codex-mini',
    'gpt-5.1-codex-max': 'gpt-5.1-codex-max',
    'gpt-5.2': 'gpt-5.2',
    'gpt-5.2-codex': 'gpt-5.2-codex',
  }
  return modelMap[model] || model
}
