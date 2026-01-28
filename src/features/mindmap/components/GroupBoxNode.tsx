import { memo, useState, useCallback, useRef, useEffect } from 'react'
import { NodeResizer, type NodeProps } from '@xyflow/react'
import { cn } from '@/lib/utils'

// ============================================================
// GroupBoxNode — 그룹 박스 노드 (ComfyUI 스타일)
// 내부 노드들을 그룹화하여 함께 이동 가능
// ============================================================

// 사전 정의된 그룹 색상 팔레트
export const GROUP_COLORS = [
  { name: '회색', value: 'rgba(100, 116, 139, 0.15)', border: 'rgba(100, 116, 139, 0.4)' },
  { name: '빨강', value: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.4)' },
  { name: '주황', value: 'rgba(249, 115, 22, 0.15)', border: 'rgba(249, 115, 22, 0.4)' },
  { name: '노랑', value: 'rgba(234, 179, 8, 0.15)', border: 'rgba(234, 179, 8, 0.4)' },
  { name: '초록', value: 'rgba(34, 197, 94, 0.15)', border: 'rgba(34, 197, 94, 0.4)' },
  { name: '청록', value: 'rgba(20, 184, 166, 0.15)', border: 'rgba(20, 184, 166, 0.4)' },
  { name: '파랑', value: 'rgba(59, 130, 246, 0.15)', border: 'rgba(59, 130, 246, 0.4)' },
  { name: '보라', value: 'rgba(139, 92, 246, 0.15)', border: 'rgba(139, 92, 246, 0.4)' },
  { name: '분홍', value: 'rgba(236, 72, 153, 0.15)', border: 'rgba(236, 72, 153, 0.4)' },
] as const

export interface GroupBoxNodeData {
  label: string
  color?: string // 배경색 (rgba)
  [key: string]: unknown
}

interface GroupBoxNodeProps extends NodeProps {
  data: GroupBoxNodeData
}

// 색상 값으로 border 색상 찾기
function getBorderColor(bgColor?: string): string {
  const found = GROUP_COLORS.find(c => c.value === bgColor)
  return found?.border ?? 'rgba(100, 116, 139, 0.4)'
}

export const GroupBoxNodeComponent = memo(function GroupBoxNodeComponent({
  data,
  selected,
  id,
}: GroupBoxNodeProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editLabel, setEditLabel] = useState(data.label)
  const inputRef = useRef<HTMLInputElement>(null)

  const bgColor = data.color || GROUP_COLORS[0].value
  const borderColor = getBorderColor(data.color)

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  // 외부에서 편집 모드 진입 요청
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

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    // 헤더 영역에서만 더블클릭으로 편집
    const target = e.target as HTMLElement
    if (target.closest('.group-header')) {
      setIsEditing(true)
      setEditLabel(data.label)
    }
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
        minWidth={150}
        minHeight={100}
        handleStyle={{ width: 10, height: 10, borderRadius: 5 }}
        lineStyle={{ border: `2px dashed ${borderColor}` }}
      />
      <div
        className={cn(
          'relative rounded-lg w-full h-full',
          'transition-all duration-200',
          selected && 'ring-2 ring-offset-1 ring-offset-background ring-primary/50',
        )}
        style={{
          backgroundColor: bgColor,
          border: `2px solid ${borderColor}`,
          minWidth: 150,
          minHeight: 100,
        }}
        onDoubleClick={handleDoubleClick}
      >
        {/* 그룹 헤더 - 좌측 상단에 이름 표시 */}
        <div 
          className={cn(
            'group-header absolute -top-6 left-0',
            'px-2 py-0.5 rounded-t-md',
            'text-xs font-semibold',
            'cursor-text select-none',
          )}
          style={{
            backgroundColor: borderColor,
            color: 'white',
          }}
        >
          {isEditing ? (
            <input
              ref={inputRef}
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              className={cn(
                'nodrag bg-transparent text-white outline-none',
                'text-xs font-semibold min-w-[60px]',
                'border-b border-white/30 pb-0.5',
              )}
              placeholder="그룹 이름..."
            />
          ) : (
            <span>{data.label || '그룹'}</span>
          )}
        </div>
      </div>
    </>
  )
})
