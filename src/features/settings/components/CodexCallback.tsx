import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useSettingsStore } from '@/stores/settingsStore'
import { Loader2 } from 'lucide-react'

export function CodexCallback() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { addCodexAccount } = useSettingsStore()
  const processedRef = useRef(false)

  useEffect(() => {
    const processCallback = async () => {
      if (processedRef.current) return
      processedRef.current = true

      const code = searchParams.get('code')
      const error = searchParams.get('error')
      const errorDescription = searchParams.get('error_description')

      if (error) {
        toast.error(`OpenAI 인증 실패: ${errorDescription || error}`)
        navigate('/settings')
        return
      }

      if (!code) {
        toast.error('인증 코드가 없습니다.')
        navigate('/settings')
        return
      }

      const codeVerifier = sessionStorage.getItem('codex_code_verifier')
      const storedState = sessionStorage.getItem('codex_oauth_state')

      if (!codeVerifier) {
        toast.error('인증 세션이 유효하지 않습니다.')
        navigate('/settings')
        return
      }

      try {
        // Exchange code for tokens via backend
        const exchangeRes = await fetch('/api/codex/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            verifier: codeVerifier,
            state: storedState || '',
          }),
        })

        if (!exchangeRes.ok) {
          const errData = await exchangeRes.json().catch(() => ({}))
          throw new Error(errData.error || '토큰 교환에 실패했습니다.')
        }

        const { accessToken, refreshToken, expiresAt, accountId } = await exchangeRes.json()

        if (!refreshToken) {
          throw new Error('Refresh token을 받지 못했습니다.')
        }

        if (!accountId) {
          throw new Error('Account ID를 받지 못했습니다.')
        }

        // Store account
        addCodexAccount({
          accountId,
          accessToken,
          refreshToken,
          expiresAt,
          addedAt: Date.now(),
          lastUsed: Date.now(),
        })

        toast.success('OpenAI Codex 연결 성공!')
      } catch (err) {
        console.error('[codex-callback]', err)
        toast.error(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      } finally {
        sessionStorage.removeItem('codex_code_verifier')
        sessionStorage.removeItem('codex_oauth_state')
        navigate('/settings')
      }
    }

    processCallback()
  }, [searchParams, navigate, addCodexAccount])

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">OpenAI Codex 연결 중...</p>
      </div>
    </div>
  )
}
