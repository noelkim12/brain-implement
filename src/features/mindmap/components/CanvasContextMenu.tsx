import { memo, useCallback } from 'react'
import { Plus, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'

// ============================================================
// CanvasContextMenu — 빈 캔버스 우클릭 시 표시되는 컨텍스트 메뉴
// ============================================================

export interface CanvasContextMenuProps {
  position: { x: number; y: number }
  flowPosition: { x: number; y: number } // React Flow 좌표계 위치
  onAddNode: (x: number, y: number) => void
  onAddGroup: (x: number, y: number) => void
  onClose: () => void
}

export const CanvasContextMenu = memo(function CanvasContextMenu({
  position,
  flowPosition,
  onAddNode,
  onAddGroup,
  onClose,
}: CanvasContextMenuProps) {
  const handleAction = useCallback((action: () => void) => {
    action()
    onClose()
  }, [onClose])

  return (
    <div
      className="fixed z-50 min-w-[160px] rounded-lg border bg-popover p-1 shadow-lg animate-in fade-in-0 zoom-in-95"
      style={{ left: position.x, top: position.y }}
      onMouseLeave={onClose}
    >
      <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
        캔버스
      </div>
      <div className="my-1 h-px bg-border" />

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm"
        onClick={() => handleAction(() => onAddNode(flowPosition.x, flowPosition.y))}
      >
        <Plus className="h-3.5 w-3.5" />
        노드 추가
      </Button>

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm"
        onClick={() => handleAction(() => onAddGroup(flowPosition.x, flowPosition.y))}
      >
        <Square className="h-3.5 w-3.5" />
        그룹 박스 추가
      </Button>
    </div>
  )
})
