import { useCallback, useEffect, useRef } from 'react'
import {
  ReactFlow,
  ReactFlowProvider,
  MiniMap,
  Controls,
  Background,
  Panel,
  useReactFlow,
  type NodeMouseHandler,
  type OnConnectStartParams,
  type FinalConnectionState,
  type OnConnectStart,
  type OnConnectEnd,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { MindmapNodeComponent } from './MindmapNode'
import { MindmapEdgeComponent } from './MindmapEdge'
import { useMindmapFlow } from '../hooks/useMindmapFlow'

// ============================================================
// MindmapCanvas — React Flow 기반 마인드맵 캔버스
// ============================================================

const nodeTypes = {
  mindmapNode: MindmapNodeComponent,
}

const edgeTypes = {
  mindmapEdge: MindmapEdgeComponent,
}

function MindmapCanvasInner() {
  const {
    flowNodes,
    flowEdges,
    selectedNodeId,
    isLoaded,
    currentSessionId,
    onNodesChange,
    onEdgesChange,
    onConnect,
    handleAddNode,
    handleAddChild,
    handleLabelChange,
    handleDeleteNode,
    handleDeleteEdge,
    selectNode,
  } = useMindmapFlow()

  const { screenToFlowPosition } = useReactFlow()
  const connectStartRef = useRef<OnConnectStartParams | null>(null)

  // 빈 캔버스 더블클릭 감지용 타이머
  const lastPaneClickTime = useRef(0)
  const lastPaneClickPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  // 커스텀 이벤트 리스너 (노드 라벨 변경, 엣지 삭제, 자식 노드 추가)
  useEffect(() => {
    const handleLabelEvent = (e: Event) => {
      const { nodeId, label } = (e as CustomEvent).detail
      handleLabelChange(nodeId, label)
    }
    const handleEdgeDeleteEvent = (e: Event) => {
      const { edgeId } = (e as CustomEvent).detail
      handleDeleteEdge(edgeId)
    }
    const handleAddChildEvent = async (e: Event) => {
      const { parentNodeId } = (e as CustomEvent).detail
      const newNode = await handleAddChild(parentNodeId)
      if (newNode) {
        // 새 노드가 렌더링될 시간을 확보한 후 편집 모드 진입
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('mindmap:start-editing', {
            detail: { nodeId: newNode.nodeId },
          }))
        }, 50)
      }
    }

    window.addEventListener('mindmap:node-label-change', handleLabelEvent)
    window.addEventListener('mindmap:edge-delete', handleEdgeDeleteEvent)
    window.addEventListener('mindmap:add-child', handleAddChildEvent)

    return () => {
      window.removeEventListener('mindmap:node-label-change', handleLabelEvent)
      window.removeEventListener('mindmap:edge-delete', handleEdgeDeleteEvent)
      window.removeEventListener('mindmap:add-child', handleAddChildEvent)
    }
  }, [handleLabelChange, handleDeleteEdge, handleAddChild])

  /**
   * 빈 캔버스 클릭 → 더블클릭 감지 (300ms 이내 같은 위치 2회 클릭)
   * React Flow가 내부적으로 dblclick을 소비하므로 onPaneClick으로 직접 구현
   */
  const handlePaneClickWithDoubleDetect = useCallback((event: React.MouseEvent<Element, globalThis.MouseEvent>) => {
    selectNode(null)

    const now = Date.now()
    const timeDiff = now - lastPaneClickTime.current
    const dx = Math.abs(event.clientX - lastPaneClickPos.current.x)
    const dy = Math.abs(event.clientY - lastPaneClickPos.current.y)

    if (timeDiff < 300 && dx < 5 && dy < 5) {
      // 더블클릭 감지 → 새 노드 추가
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      })
      handleAddNode(position.x, position.y)
      lastPaneClickTime.current = 0 // 리셋
    } else {
      lastPaneClickTime.current = now
      lastPaneClickPos.current = { x: event.clientX, y: event.clientY }
    }
  }, [screenToFlowPosition, handleAddNode, selectNode])

  /**
   * 노드 클릭 → 선택
   */
  const handleNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    selectNode(node.id)
    const openNoteEvent = new CustomEvent('mindmap:open-note', {
      detail: { nodeId: node.id },
    })
    window.dispatchEvent(openNoteEvent)
  }, [selectNode])

  /**
   * 노드 더블클릭 → 인라인 편집 (MindmapNode 내부의 onDoubleClick에서 처리)
   * 여기서는 이벤트 전파를 가로채서 캔버스 handleDoubleClick이 실행되지 않도록 함
   */
  const handleNodeDoubleClick: NodeMouseHandler = useCallback((_event, _node) => {
    // 노드 내부의 onDoubleClick에서 편집 모드 전환이 이미 처리됨
  }, [])

  const handleConnectStart: OnConnectStart = useCallback((_event, params: OnConnectStartParams) => {
    connectStartRef.current = params
  }, [])

  const handleConnectEnd: OnConnectEnd = useCallback(async (event, connectionState: FinalConnectionState) => {
    if (connectionState.isValid) {
      connectStartRef.current = null
      return
    }

    const startParams = connectStartRef.current
    if (!startParams || startParams.handleType !== 'source' || !startParams.nodeId) {
      connectStartRef.current = null
      return
    }

    const { clientX, clientY } = 'changedTouches' in event
      ? event.changedTouches[0]
      : event

    const position = screenToFlowPosition({
      x: clientX,
      y: clientY,
    })

    const newNode = await handleAddNode(position.x, position.y, '새 아이디어', startParams.nodeId)
    connectStartRef.current = null
    if (newNode) {
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('mindmap:start-editing', {
          detail: { nodeId: newNode.nodeId },
        }))
      }, 50)
    }
  }, [handleAddNode, screenToFlowPosition])



  /**
   * Delete 키로 선택된 노드 삭제
   */
  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === 'Delete' && selectedNodeId) {
      handleDeleteNode(selectedNodeId)
    }
  }, [selectedNodeId, handleDeleteNode])

  if (!currentSessionId) {
    return (
      <div className="flex flex-1 items-center justify-center text-muted-foreground">
        <p>세션을 선택하거나 새로 만들어주세요.</p>
      </div>
    )
  }

  if (!isLoaded) {
    return (
      <div className="flex flex-1 items-center justify-center text-muted-foreground">
        <p>로딩 중...</p>
      </div>
    )
  }

   return (
    <div className="flex-1 h-full" onKeyDown={handleKeyDown} tabIndex={0}>
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onNodeClick={handleNodeClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        onPaneClick={handlePaneClickWithDoubleDetect}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        connectionLineStyle={{
          stroke: 'color-mix(in srgb, var(--muted-foreground) 40%, transparent)',
          strokeWidth: 1.5,
        }}
        defaultEdgeOptions={{ type: 'mindmapEdge' }}
        deleteKeyCode={null} // 커스텀 delete 처리
        proOptions={{ hideAttribution: true }}
      >
        <Background
          gap={24}
          size={1.5}
          color="color-mix(in srgb, var(--muted-foreground) 15%, transparent)"
        />
        <Controls position="bottom-left" />
        <MiniMap
          position="bottom-right"
          zoomable
          pannable
          className="!bg-muted/50"
        />
        {flowNodes.length === 0 && (
          <Panel position="top-center">
            <div className="rounded-lg bg-muted/80 px-4 py-2 text-sm text-muted-foreground backdrop-blur-sm">
              캔버스를 더블클릭하여 첫 번째 노드를 추가하세요
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  )
}

export function MindmapCanvas() {
  return (
    <ReactFlowProvider>
      <MindmapCanvasInner />
    </ReactFlowProvider>
  )
}
