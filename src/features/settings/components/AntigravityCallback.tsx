import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useSettingsStore } from '@/stores/settingsStore'
import { Loader2 } from 'lucide-react'

export function AntigravityCallback() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { addAntigravityAccount } = useSettingsStore()
  const processedRef = useRef(false)

  useEffect(() => {
    const processCallback = async () => {
      if (processedRef.current) return
      processedRef.current = true

      const code = searchParams.get('code')
      const error = searchParams.get('error')

      if (error) {
        toast.error(`Google 인증 실패: ${error}`)
        navigate('/settings')
        return
      }

      if (!code) {
        toast.error('인증 코드가 없습니다.')
        navigate('/settings')
        return
      }

      const codeVerifier = sessionStorage.getItem('antigravity_code_verifier')
      const storedState = sessionStorage.getItem('antigravity_oauth_state')

      if (!codeVerifier) {
        toast.error('인증 세션이 유효하지 않습니다.')
        navigate('/settings')
        return
      }

      try {
        // Exchange code for tokens via backend
        const exchangeRes = await fetch('/api/antigravity/exchange', {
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

        const { refreshToken, email, projectId } = await exchangeRes.json()

        if (!refreshToken) {
          throw new Error('Refresh token을 받지 못했습니다.')
        }

        // Store account
        addAntigravityAccount({
          email: email || '(unknown)',
          refreshToken,
          projectId: projectId || '',
          addedAt: Date.now(),
          lastUsed: Date.now(),
        })

        toast.success(`Antigravity 연결 성공! (${email || 'Google 계정'})`)
      } catch (err) {
        console.error('[antigravity-callback]', err)
        toast.error(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      } finally {
        sessionStorage.removeItem('antigravity_code_verifier')
        sessionStorage.removeItem('antigravity_oauth_state')
        navigate('/settings')
      }
    }

    processCallback()
  }, [searchParams, navigate, addAntigravityAccount])

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Antigravity 연결 중...</p>
      </div>
    </div>
  )
}
