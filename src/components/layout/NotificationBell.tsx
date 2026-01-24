import { useState, useEffect } from 'react'
import { BellIcon, CheckCircleIcon, Loader2Icon, XCircleIcon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { useLLMRequestStore } from '@/stores/llmRequestStore'
import { setResultViewHandler } from '@/hooks/useNotification'
import type { LLMRequestItem, LLMRequestStatus } from '@/types'

// ============================================================
// NotificationBell — 상단 바 알림 아이콘 + 요청 목록 드롭다운
// ============================================================

const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Claude',
  google: 'Gemini',
}

function StatusIcon({ status }: { status: LLMRequestStatus }) {
  switch (status) {
    case 'pending':
      return <Loader2Icon className="size-3.5 text-muted-foreground" />
    case 'streaming':
      return <Loader2Icon className="size-3.5 animate-spin text-primary" />
    case 'done':
      return <CheckCircleIcon className="size-3.5 text-green-500" />
    case 'error':
      return <XCircleIcon className="size-3.5 text-destructive" />
  }
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function RequestItem({
  request,
  onViewResult,
}: {
  request: LLMRequestItem
  onViewResult?: (request: LLMRequestItem) => void
}) {
  const promptPreview = request.prompt.length > 40
    ? request.prompt.slice(0, 40) + '...'
    : request.prompt

  return (
    <div className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-accent/50 transition-colors">
      <StatusIcon status={request.status} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {PROVIDER_LABELS[request.provider] || request.provider}
          </span>
          <span className="text-xs text-muted-foreground/60">
            {formatTime(request.createdAt)}
          </span>
        </div>
        <p className="text-sm truncate">{promptPreview}</p>
        {request.status === 'streaming' && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {request.streamedContent.length}자 생성됨...
          </p>
        )}
        {request.status === 'error' && request.error && (
          <p className="text-xs text-destructive mt-0.5 truncate">
            {request.error}
          </p>
        )}
      </div>
      {request.status === 'done' && onViewResult && (
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-xs"
          onClick={() => onViewResult(request)}
        >
          보기
        </Button>
      )}
    </div>
  )
}

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const requests = useLLMRequestStore(s => s.requests)
  const clearCompleted = useLLMRequestStore(s => s.clearCompleted)

  // 활성 요청 수 (pending + streaming)
  const activeCount = requests.filter(
    r => r.status === 'pending' || r.status === 'streaming'
  ).length

  // 최근 요청 (최신 순, 최대 20개)
  const recentRequests = [...requests]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20)

  // 결과 보기 핸들러 등록
  useEffect(() => {
    setResultViewHandler((_request) => {
      setOpen(true)
    })
  }, [])

  const hasCompletedRequests = requests.some(r => r.status === 'done' || r.status === 'error')

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative h-8 w-8 p-0">
          <BellIcon className="size-4" />
          {activeCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              {activeCount > 9 ? '9+' : activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h4 className="text-sm font-semibold">LLM 요청</h4>
          {hasCompletedRequests && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-muted-foreground"
              onClick={clearCompleted}
            >
              완료 항목 지우기
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {recentRequests.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              요청 내역이 없습니다
            </div>
          ) : (
            <div className="flex flex-col gap-0.5 p-1">
              {recentRequests.map((request) => (
                <RequestItem
                  key={request.requestId}
                  request={request}
                  onViewResult={() => {
                    // TODO: Phase 5에서 마인드맵 또는 결과 페이지로 네비게이션
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
