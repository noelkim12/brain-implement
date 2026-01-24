import { memo, useCallback } from 'react'
import { Plus, Trash2, FileText, Sparkles, NotebookPen } from 'lucide-react'
import { Button } from '@/components/ui/button'

// ============================================================
// NodeContextMenu — 노드 우클릭 시 표시되는 컨텍스트 메뉴
// ============================================================

export interface NodeContextMenuProps {
  nodeId: string
  nodeLabel: string
  position: { x: number; y: number }
  onAddChild: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onOpenNote: (nodeId: string) => void
  onExpandWithLLM: (nodeId: string) => void
  onGenerateNote: (nodeId: string) => void
  onClose: () => void
}

export const NodeContextMenu = memo(function NodeContextMenu({
  nodeId,
  nodeLabel,
  position,
  onAddChild,
  onDelete,
  onOpenNote,
  onExpandWithLLM,
  onGenerateNote,
  onClose,
}: NodeContextMenuProps) {
  const handleAction = useCallback((action: () => void) => {
    action()
    onClose()
  }, [onClose])

  return (
    <div
      className="fixed z-50 min-w-[180px] rounded-lg border bg-popover p-1 shadow-lg animate-in fade-in-0 zoom-in-95"
      style={{ left: position.x, top: position.y }}
      onMouseLeave={onClose}
    >
      <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground truncate max-w-[170px]">
        {nodeLabel}
      </div>
      <div className="my-1 h-px bg-border" />

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm"
        onClick={() => handleAction(() => onAddChild(nodeId))}
      >
        <Plus className="h-3.5 w-3.5" />
        자식 노드 추가
      </Button>

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm"
        onClick={() => handleAction(() => onOpenNote(nodeId))}
      >
        <NotebookPen className="h-3.5 w-3.5" />
        노트 열기
      </Button>

      <div className="my-1 h-px bg-border" />

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm"
        onClick={() => handleAction(() => onExpandWithLLM(nodeId))}
      >
        <Sparkles className="h-3.5 w-3.5" />
        LLM으로 확장
      </Button>

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm"
        onClick={() => handleAction(() => onGenerateNote(nodeId))}
      >
        <FileText className="h-3.5 w-3.5" />
        노트 자동 생성
      </Button>

      <div className="my-1 h-px bg-border" />

      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start gap-2 h-8 text-sm text-destructive hover:text-destructive"
        onClick={() => handleAction(() => onDelete(nodeId))}
      >
        <Trash2 className="h-3.5 w-3.5" />
        노드 삭제
      </Button>
    </div>
  )
})
