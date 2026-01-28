import { memo, useState, useCallback, useRef, useEffect } from 'react'
import { Handle, Position, NodeResizer, type NodeProps } from '@xyflow/react'
import type { MindmapNodeType } from '@/types'
import { cn } from '@/lib/utils'

// ============================================================
// MindmapNode — 마인드맵 커스텀 노드 (Glass Morphism)
// ============================================================

export interface MindmapNodeData {
  label: string
  type: MindmapNodeType
  noteCount?: number
  isEditing?: boolean
  [key: string]: unknown
}

interface MindmapNodeComponentProps extends NodeProps {
  data: MindmapNodeData
}

/**
 * 노드 타입별 스타일 정의 — 글래스모피즘 + 컬러 악센트
 */
const nodeTypeConfig: Record<MindmapNodeType, {
  bg: string
  border: string
  glow: string
  accent: string
  icon: string
}> = {
  root: {
    bg: 'bg-gradient-to-br from-slate-900/90 to-slate-800/90 dark:from-slate-100/90 dark:to-slate-200/90',
    border: 'border-slate-600/50 dark:border-slate-300/50',
    glow: 'shadow-[0_0_20px_rgba(100,116,139,0.4)]',
    accent: 'text-white dark:text-slate-900',
    icon: '◉',
  },
  default: {
    bg: 'bg-white/80 dark:bg-slate-800/80',
    border: 'border-slate-200/60 dark:border-slate-600/60',
    glow: 'shadow-[0_0_16px_rgba(148,163,184,0.3)]',
    accent: 'text-slate-700 dark:text-slate-200',
    icon: '○',
  },
  idea: {
    bg: 'bg-gradient-to-br from-sky-50/90 to-blue-100/90 dark:from-sky-900/80 dark:to-blue-900/80',
    border: 'border-sky-300/60 dark:border-sky-600/60',
    glow: 'shadow-[0_0_18px_rgba(56,189,248,0.35)]',
    accent: 'text-sky-800 dark:text-sky-100',
    icon: '💡',
  },
  scamper: {
    bg: 'bg-gradient-to-br from-violet-50/90 to-purple-100/90 dark:from-violet-900/80 dark:to-purple-900/80',
    border: 'border-violet-300/60 dark:border-violet-600/60',
    glow: 'shadow-[0_0_18px_rgba(139,92,246,0.35)]',
    accent: 'text-violet-800 dark:text-violet-100',
    icon: '🔀',
  },
  fiveWhys: {
    bg: 'bg-gradient-to-br from-amber-50/90 to-orange-100/90 dark:from-amber-900/80 dark:to-orange-900/80',
    border: 'border-amber-300/60 dark:border-amber-600/60',
    glow: 'shadow-[0_0_18px_rgba(245,158,11,0.35)]',
    accent: 'text-amber-800 dark:text-amber-100',
    icon: '❓',
  },
  freewriting: {
    bg: 'bg-gradient-to-br from-emerald-50/90 to-green-100/90 dark:from-emerald-900/80 dark:to-green-900/80',
    border: 'border-emerald-300/60 dark:border-emerald-600/60',
    glow: 'shadow-[0_0_18px_rgba(16,185,129,0.35)]',
    accent: 'text-emerald-800 dark:text-emerald-100',
    icon: '✍',
  },
  group: {
    // 그룹 노드는 별도 컴포넌트로 렌더링되므로 여기선 사용되지 않음
    bg: 'bg-slate-100/50 dark:bg-slate-800/50',
    border: 'border-slate-300/50 dark:border-slate-600/50',
    glow: 'shadow-none',
    accent: 'text-slate-600 dark:text-slate-300',
    icon: '□',
  },
}

export const MindmapNodeComponent = memo(function MindmapNodeComponent({
  data,
  selected,
  id,
}: MindmapNodeComponentProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editLabel, setEditLabel] = useState(data.label)
  const inputRef = useRef<HTMLInputElement>(null)

  const config = nodeTypeConfig[data.type || 'default']
  const isRoot = data.type === 'root'

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  // 외부에서 편집 모드 진입 요청 (자식 노드 추가 후 자동 편집)
  useEffect(() => {
    const handleStartEditing = (e: Event) => {
      const { nodeId } = (e as CustomEvent).detail
      if (nodeId === id) {
        setIsEditing(true)
        setEditLabel(data.label)
      }
    }
    window.addEventListener('mindmap:start-editing', handleStartEditing)
    return () => {
      window.removeEventListener('mindmap:start-editing', handleStartEditing)
    }
  }, [id, data.label])

  useEffect(() => {
    if (!isEditing) {
      setEditLabel(data.label)
    }
  }, [data.label, isEditing])

  const handleDoubleClick = useCallback(() => {
    setIsEditing(true)
    setEditLabel(data.label)
  }, [data.label])

  const handleBlur = useCallback(() => {
    setIsEditing(false)
    if (editLabel.trim() && editLabel !== data.label) {
      const event = new CustomEvent('mindmap:node-label-change', {
        detail: { nodeId: id, label: editLabel.trim() },
      })
      window.dispatchEvent(event)
    }
  }, [editLabel, data.label, id])

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    // 텍스트 입력 중에는 Delete/Backspace 키 이벤트가 상위로 전파되지 않도록 방지
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.stopPropagation()
      return
    }
    if (e.key === 'Enter') {
      e.currentTarget.blur()
    } else if (e.key === 'Escape') {
      setEditLabel(data.label)
      setIsEditing(false)
    }
  }, [data.label])

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={100}
        minHeight={50}
        handleStyle={{ width: 10, height: 10, borderRadius: 5 }}
        lineStyle={{ border: '1px solid var(--primary)' }}
      />
      <div
        className={cn(
          // 기본 구조
          'relative rounded-xl border px-5 py-3',
          'min-w-[100px] h-full',
          // 글래스모피즘
        'backdrop-blur-md',
        config.bg,
        config.border,
        config.accent,
        // 기본 그림자
        'shadow-lg shadow-black/5 dark:shadow-black/20',
        // 트랜지션
        'transition-all duration-200 ease-out',
        // 선택 상태 — 확대 + 글로우 + 밝은 보더
        selected && [
          'scale-[1.06]',
          config.glow,
          'border-2',
          'ring-2 ring-offset-1 ring-offset-background',
          isRoot
            ? 'ring-slate-400/70 border-slate-400 dark:ring-slate-300/70 dark:border-slate-300'
            : data.type === 'idea'
              ? 'ring-sky-400/70 border-sky-400 dark:ring-sky-400/70 dark:border-sky-400'
              : data.type === 'scamper'
                ? 'ring-violet-400/70 border-violet-400 dark:ring-violet-400/70 dark:border-violet-400'
                : data.type === 'fiveWhys'
                  ? 'ring-amber-400/70 border-amber-400 dark:ring-amber-400/70 dark:border-amber-400'
                  : data.type === 'freewriting'
                    ? 'ring-emerald-400/70 border-emerald-400 dark:ring-emerald-400/70 dark:border-emerald-400'
                    : 'ring-slate-300/70 border-slate-300 dark:ring-slate-500/70 dark:border-slate-500',
        ],
        // 비선택 호버
        !selected && 'hover:scale-[1.02] hover:shadow-xl hover:shadow-black/10',
      )}
      onDoubleClick={handleDoubleClick}
    >
      <Handle
        id="target-top"
        type="target"
        position={Position.Top}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-top-[6px]',
        )}
      />
      <Handle
        id="target-right"
        type="target"
        position={Position.Right}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-right-[6px]',
        )}
      />
      <Handle
        id="target-bottom"
        type="target"
        position={Position.Bottom}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-bottom-[6px]',
        )}
      />
      <Handle
        id="target-left"
        type="target"
        position={Position.Left}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-left-[6px]',
        )}
      />

      <Handle
        id="source-top"
        type="source"
        position={Position.Top}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-top-[6px]',
          'transition-transform hover:!scale-125',
        )}
      />
      <Handle
        id="source-right"
        type="source"
        position={Position.Right}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-right-[6px]',
          'transition-transform hover:!scale-125',
        )}
      />
      <Handle
        id="source-bottom"
        type="source"
        position={Position.Bottom}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-bottom-[6px]',
          'transition-transform hover:!scale-125',
        )}
      />
      <Handle
        id="source-left"
        type="source"
        position={Position.Left}
        className={cn(
          '!w-2.5 !h-2.5 !rounded-full !border-2 !border-background',
          '!bg-slate-400 dark:!bg-slate-500',
          '!-left-[6px]',
          'transition-transform hover:!scale-125',
        )}
      />

      {/* 노드 컨텐츠 */}
      <div className="flex items-center gap-2">
        {/* 타입 아이콘 (root만 표시) */}
        {isRoot && (
          <span className="text-xs opacity-70 shrink-0">{config.icon}</span>
        )}

        {isEditing ? (
          <input
            ref={inputRef}
            value={editLabel}
            onChange={(e) => setEditLabel(e.target.value)}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className={cn(
              'nodrag w-full bg-transparent text-center outline-none',
              'text-sm font-semibold',
              'border-b border-current/30 pb-0.5',
              'placeholder:text-current/40',
            )}
            placeholder="노드 이름..."
          />
        ) : (
          <div className={cn(
            'text-center text-sm font-semibold break-words select-none w-full',
            'leading-snug tracking-tight',
          )}>
            {data.label}
          </div>
        )}
      </div>

      {/* 노트 카운트 배지 */}
      {(data.noteCount ?? 0) > 0 && (
        <div className={cn(
          'absolute -top-2 -right-2',
          'flex h-5 w-5 items-center justify-center',
          'rounded-full text-[10px] font-bold',
          'bg-orange-500 text-white',
          'shadow-md shadow-orange-500/30',
          'ring-2 ring-background',
        )}>
          {data.noteCount}
        </div>
      )}

    </div>
    </>
  )
})
