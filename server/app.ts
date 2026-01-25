import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { serveStatic } from '@hono/node-server/serve-static'
import { keysRouter } from './routes/keys.js'
import { llmRouter } from './routes/llm.js'
import { tokensRouter } from './routes/tokens.js'
import { anthropicOAuthRouter } from './routes/anthropicOAuth.js'
import { antigravityOAuthRouter } from './routes/antigravityOAuth.js'
import { codexOAuthRouter } from './routes/codexOAuth.js'

export const app = new Hono()

// --- Middleware ---
app.use('*', logger())

app.use(
  '/api/*',
  cors({
    origin: process.env.CORS_ORIGIN || '*',
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'X-API-Key', 'X-Provider', 'X-Model'],
    maxAge: 86400,
  })
)

// --- Global Error Handler ---
app.onError((err, c) => {
  console.error('[server error]', err.message)
  const status = 'status' in err ? (err.status as number) : 500
  return c.json(
    { error: err.message || 'Internal Server Error' },
    status as 500
  )
})

// --- Health Check ---
app.get('/api/health', (c) => {
  return c.json({ status: 'ok', timestamp: Date.now() })
})

// --- API Routes ---
app.route('/api/keys', keysRouter)
app.route('/api/llm', llmRouter)
app.route('/api/count-tokens', tokensRouter)
app.route('/api/anthropic-oauth', anthropicOAuthRouter)
app.route('/api/antigravity', antigravityOAuthRouter)
app.route('/api/codex', codexOAuthRouter)

// --- Production: Static File Serving ---
if (process.env.NODE_ENV === 'production') {
  // Serve static assets from dist/
  app.use('/assets/*', serveStatic({ root: './dist' }))
  app.use('/vite.svg', serveStatic({ root: './dist' }))

  // SPA fallback: all non-API routes serve index.html
  app.get('*', serveStatic({ root: './dist', path: 'index.html' }))
}
