import { useCallback } from 'react'
import { toast } from 'sonner'
import type { LLMRequestItem } from '@/types'

// ============================================================
// useNotification — LLM 요청 알림 시스템
// - 앱 포커스 시: sonner 토스트 ([결과 보기] 액션 포함)
// - 앱 비포커스 시: OS 네이티브 Notification API
// ============================================================

/** 알림에 표시할 provider 라벨 */
const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Claude',
  google: 'Gemini',
}

/** 전역 콜백 레지스트리: 토스트 [결과 보기] 클릭 시 실행할 핸들러 */
type ResultViewHandler = (requestItem: LLMRequestItem) => void
let globalResultViewHandler: ResultViewHandler | null = null

/**
 * 전역 결과 보기 핸들러 등록
 * 주로 상단 바 알림 드롭다운 컴포넌트에서 사용
 */
export function setResultViewHandler(handler: ResultViewHandler) {
  globalResultViewHandler = handler
}

export function useNotification() {
  /**
   * Notification API 권한 요청 (한 번만)
   */
  const requestPermission = useCallback(async () => {
    if (!('Notification' in window)) return false
    if (Notification.permission === 'granted') return true
    if (Notification.permission === 'denied') return false

    const result = await Notification.requestPermission()
    return result === 'granted'
  }, [])

  /**
   * LLM 요청 완료 알림
   */
  const notifyLLMComplete = useCallback((requestItem: LLMRequestItem) => {
    const providerLabel = PROVIDER_LABELS[requestItem.provider] || requestItem.provider
    const title = `${providerLabel} 응답 완료`
    const description = requestItem.prompt.length > 50
      ? requestItem.prompt.slice(0, 50) + '...'
      : requestItem.prompt

    if (document.hasFocus()) {
      // 앱 포커스 상태: sonner 토스트
      toast.success(title, {
        description,
        action: {
          label: '결과 보기',
          onClick: () => {
            globalResultViewHandler?.(requestItem)
          },
        },
        duration: 5000,
      })
    } else {
      // 앱 비포커스 상태: OS 네이티브 알림
      showNativeNotification(title, description)
    }
  }, [])

  /**
   * LLM 요청 에러 알림
   */
  const notifyLLMError = useCallback((requestItem: LLMRequestItem, errorMessage: string) => {
    const providerLabel = PROVIDER_LABELS[requestItem.provider] || requestItem.provider
    const title = `${providerLabel} 요청 실패`

    if (document.hasFocus()) {
      toast.error(title, {
        description: errorMessage.length > 80 ? errorMessage.slice(0, 80) + '...' : errorMessage,
        duration: 7000,
      })
    } else {
      showNativeNotification(title, errorMessage)
    }
  }, [])

  return {
    requestPermission,
    notifyLLMComplete,
    notifyLLMError,
  }
}

/**
 * OS 네이티브 알림 표시 (Notification API)
 */
function showNativeNotification(title: string, body: string) {
  if (!('Notification' in window)) return
  if (Notification.permission !== 'granted') return

  try {
    const notification = new Notification(title, {
      body,
      icon: '/favicon.ico',
      tag: 'brain-implement-llm', // 중복 알림 방지
    })

    // 알림 클릭 시 탭 포커스
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    // 알림 API 미지원 환경에서 무시
  }
}
