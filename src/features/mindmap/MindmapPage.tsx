import { useState, useCallback, useEffect } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

import { MindmapCanvas } from './components/MindmapCanvas'
import { SessionSidebar } from './components/SessionSidebar'
import { NotePanel } from './components/NotePanel'
import { NodeContextMenu } from './components/NodeContextMenu'
import { CanvasContextMenu } from './components/CanvasContextMenu'
import { LLMExpandPopup, type LLMExpandParams } from './components/LLMExpandPopup'
import { useMindmapStore } from '@/stores/mindmapStore'
import { useNoteStore } from '@/stores/noteStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useMindmapLLM } from './hooks/useMindmapLLM'
import { exportToMarkdown, downloadMarkdown } from './utils/exportMarkdown'

// ============================================================
// MindmapPage — 마인드맵 기능 메인 페이지
// ============================================================

export function MindmapPage() {
  const { nodes, edges, selectedNodeId } = useMindmapStore()
  const { notes } = useNoteStore()
  const { currentSessionId, getCurrentSession } = useSessionStore()
  const { expandNodeWithParams, generateNote } = useMindmapLLM()

  const [notePanelOpen, setNotePanelOpen] = useState(false)
  const [notePanelNodeId, setNotePanelNodeId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    nodeId: string
    nodeLabel: string
    position: { x: number; y: number }
  } | null>(null)
  const [expandPopup, setExpandPopup] = useState<{
    nodeId: string
    nodeLabel: string
  } | null>(null)
  const [canvasContextMenu, setCanvasContextMenu] = useState<{
    position: { x: number; y: number }
    flowPosition: { x: number; y: number }
  } | null>(null)

  // 노트 패널 열기
  const handleOpenNote = useCallback((nodeId: string) => {
    setNotePanelNodeId(nodeId)
    setNotePanelOpen(true)
  }, [])

  // 노트 패널 닫기
  const handleCloseNote = useCallback(() => {
    setNotePanelOpen(false)
    setNotePanelNodeId(null)
  }, [])

  useEffect(() => {
    const handleOpenNoteEvent = (event: Event) => {
      const { nodeId } = (event as CustomEvent).detail
      handleOpenNote(nodeId)
    }

    // 캔버스 컨텍스트 메뉴 이벤트 리스너
    const handleCanvasContextMenu = (event: Event) => {
      const { clientPosition, flowPosition } = (event as CustomEvent).detail
      setCanvasContextMenu({
        position: clientPosition,
        flowPosition,
      })
      // 노드 컨텍스트 메뉴 닫기
      setContextMenu(null)
    }

    window.addEventListener('mindmap:open-note', handleOpenNoteEvent)
    window.addEventListener('mindmap:canvas-context-menu', handleCanvasContextMenu)
    return () => {
      window.removeEventListener('mindmap:open-note', handleOpenNoteEvent)
      window.removeEventListener('mindmap:canvas-context-menu', handleCanvasContextMenu)
    }
  }, [handleOpenNote])

  // 선택된 노드 변경 시 노트 패널 업데이트
  // selectedNodeId가 바뀌면 자동으로 노트 패널도 해당 노드로 전환
  const effectiveNoteNodeId = notePanelOpen ? (notePanelNodeId || selectedNodeId) : null

  // 노드 우클릭 컨텍스트 메뉴
  const handleContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault()
    const target = (event.target as HTMLElement).closest('[data-id]')
    if (!target) {
      setContextMenu(null)
      // 빈 캔버스 우클릭은 MindmapCanvas에서 처리
      return
    }
    const nodeId = target.getAttribute('data-id')
    if (!nodeId) return
    const node = nodes.find(n => n.nodeId === nodeId)
    if (!node) return

    // 캔버스 컨텍스트 메뉴 닫기
    setCanvasContextMenu(null)
    setContextMenu({
      nodeId,
      nodeLabel: node.label,
      position: { x: event.clientX, y: event.clientY },
    })
  }, [nodes])

  // 캔버스에 노드 추가 (캔버스 컨텍스트 메뉴에서)
  const handleAddNodeAtPosition = useCallback((x: number, y: number) => {
    window.dispatchEvent(new CustomEvent('mindmap:add-node-at', {
      detail: { x, y },
    }))
  }, [])

  // 캔버스에 그룹 추가 (캔버스 컨텍스트 메뉴에서)
  const handleAddGroupAtPosition = useCallback((x: number, y: number) => {
    window.dispatchEvent(new CustomEvent('mindmap:add-group-at', {
      detail: { x, y },
    }))
  }, [])

  // LLM 확장 팝업 열기
  const handleOpenExpandPopup = useCallback((nodeId: string) => {
    const node = nodes.find(n => n.nodeId === nodeId)
    if (node) {
      setExpandPopup({ nodeId, nodeLabel: node.label })
    }
  }, [nodes])

  // LLM 확장 실행
  const handleExpandSubmit = useCallback((params: LLMExpandParams) => {
    if (expandPopup) {
      expandNodeWithParams(expandPopup.nodeId, params)
      setExpandPopup(null)
    }
  }, [expandPopup, expandNodeWithParams])

  // 자식 노드 추가 (컨텍스트 메뉴에서 — Canvas 내부의 useMindmapFlow로 위임)
  const handleAddChild = useCallback((parentNodeId: string) => {
    const event = new CustomEvent('mindmap:add-child', {
      detail: { parentNodeId },
    })
    window.dispatchEvent(event)
  }, [])

  // 노드 삭제 (컨텍스트 메뉴에서)
  const handleDeleteNode = useCallback((nodeId: string) => {
    useMindmapStore.getState().deleteNode(nodeId)
  }, [])

  // 마크다운 내보내기
  const handleExportMarkdown = useCallback(() => {
    const session = getCurrentSession()
    if (!session) {
      toast.error('세션을 선택해주세요.')
      return
    }
    if (nodes.length === 0) {
      toast.error('내보낼 노드가 없습니다.')
      return
    }

    const markdown = exportToMarkdown({
      nodes,
      edges,
      notes,
      sessionName: session.name,
    })
    downloadMarkdown(markdown, session.name)
    toast.success('마크다운 파일이 다운로드되었습니다.')
  }, [nodes, edges, notes, getCurrentSession])

  return (
    <div className="flex flex-1 h-full overflow-hidden" onContextMenu={handleContextMenu}>
      {/* 세션 사이드바 (좌측) */}
      <SessionSidebar />

      {/* 마인드맵 캔버스 (중앙) */}
      <div className="flex flex-1 flex-col relative">
        {/* 툴바 */}
        {currentSessionId && nodes.length > 0 && (
          <div className="absolute top-3 right-3 z-10">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 bg-background/80 backdrop-blur-sm shadow-sm"
              onClick={handleExportMarkdown}
            >
              <Download className="h-3.5 w-3.5" />
              MD 내보내기
            </Button>
          </div>
        )}
        <MindmapCanvas />
      </div>

      {/* 노트 패널 (우측) */}
      {notePanelOpen && effectiveNoteNodeId && (
        <NotePanel
          nodeId={effectiveNoteNodeId}
          onClose={handleCloseNote}
        />
      )}

      {/* 노드 컨텍스트 메뉴 */}
      {contextMenu && (
        <NodeContextMenu
          nodeId={contextMenu.nodeId}
          nodeLabel={contextMenu.nodeLabel}
          position={contextMenu.position}
          onAddChild={handleAddChild}
          onDelete={handleDeleteNode}
          onOpenNote={handleOpenNote}
          onExpandWithLLM={handleOpenExpandPopup}
          onGenerateNote={generateNote}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* 캔버스 컨텍스트 메뉴 */}
      {canvasContextMenu && (
        <CanvasContextMenu
          position={canvasContextMenu.position}
          flowPosition={canvasContextMenu.flowPosition}
          onAddNode={handleAddNodeAtPosition}
          onAddGroup={handleAddGroupAtPosition}
          onClose={() => setCanvasContextMenu(null)}
        />
      )}

      {/* LLM 확장 팝업 */}
      {expandPopup && (
        <LLMExpandPopup
          isOpen={true}
          onClose={() => setExpandPopup(null)}
          onSubmit={handleExpandSubmit}
          nodeId={expandPopup.nodeId}
          nodeLabel={expandPopup.nodeLabel}
          hasNotes={notes.some(n => n.nodeId === expandPopup.nodeId)}
        />
      )}
    </div>
  )
}
