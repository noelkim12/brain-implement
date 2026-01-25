import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useSettingsStore } from '@/stores/settingsStore'
import { PROVIDER_INFO } from '../constants'
import { Loader2 } from 'lucide-react'

export function AnthropicCallback() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { settings, addProvider, addApiKey } = useSettingsStore()
  const processedRef = useRef(false)

  useEffect(() => {
    const processCallback = async () => {
      if (processedRef.current) return
      processedRef.current = true

      const code = searchParams.get('code')
      const state = searchParams.get('state')
      const error = searchParams.get('error')

      if (error) {
        toast.error(`Anthropic 연결 실패: ${error}`)
        navigate('/settings')
        return
      }

      if (!code || !state) {
        toast.error('인증 정보가 부족합니다.')
        navigate('/settings')
        return
      }

      const codeVerifier = sessionStorage.getItem('anthropic_code_verifier')
      const storedState = sessionStorage.getItem('anthropic_oauth_state')

      if (!codeVerifier || !storedState || state !== storedState) {
        toast.error('인증 세션이 유효하지 않습니다.')
        navigate('/settings')
        return
      }

      try {
        // 1. Exchange code
        const exchangeRes = await fetch('/api/anthropic-oauth/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, state, verifier: codeVerifier }),
        })

        if (!exchangeRes.ok) {
          const errData = await exchangeRes.json().catch(() => ({}))
          throw new Error(errData.error || '토큰 교환에 실패했습니다.')
        }

        const exchangeData = await exchangeRes.json()

        // 2. Create API Key
        const createKeyRes = await fetch('/api/anthropic-oauth/create-api-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken: exchangeData.access_token }),
        })

        if (!createKeyRes.ok) {
           const errData = await createKeyRes.json().catch(() => ({}))
           throw new Error(errData.error || 'API Key 생성에 실패했습니다.')
        }

        const { api_key } = await createKeyRes.json()

        if (!api_key) {
          throw new Error('API Key를 받지 못했습니다.')
        }

        // 3. Store API Key
        const provider = 'anthropic'
        const config = settings.providers.find(p => p.provider === provider)
        
        if (!config) {
          addProvider({
            provider,
            apiKeys: [api_key],
            availableModels: PROVIDER_INFO[provider].models,
          })
        } else {
          addApiKey(provider, api_key)
        }
        
        toast.success('Anthropic 연결 성공!')
      } catch (err) {
        console.error(err)
        toast.error(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.')
      } finally {
        sessionStorage.removeItem('anthropic_code_verifier')
        sessionStorage.removeItem('anthropic_oauth_state')
        navigate('/settings')
      }
    }

    processCallback()
  }, [searchParams, navigate, addProvider, addApiKey, settings.providers])

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Anthropic 연결 중...</p>
      </div>
    </div>
  )
}
