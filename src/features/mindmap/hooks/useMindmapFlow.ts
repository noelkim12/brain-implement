import { useCallback, useMemo, useEffect, useState } from 'react'
import {
  applyNodeChanges,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
} from '@xyflow/react'
import { useMindmapStore } from '@/stores/mindmapStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useNoteStore } from '@/stores/noteStore'
import type { MindmapNodeData } from '../components/MindmapNode'
import type { GroupBoxNodeData } from '../components/GroupBoxNode'
import type { MindmapNode, MindmapEdge } from '@/types'

// ============================================================
// useMindmapFlow — React Flow ↔ Zustand 스토어 브릿지
// ============================================================

type FlowNode = Node<MindmapNodeData | GroupBoxNodeData>
type FlowEdge = Edge

/**
 * MindmapNode (Dexie/Zustand) → React Flow Node 변환
 */
function toFlowNode(node: MindmapNode, noteCount: number, groupNodes: MindmapNode[]): FlowNode {
  const isGroup = node.type === 'group'
  
  // 그룹 노드인 경우
  if (isGroup) {
    return {
      id: node.nodeId,
      type: 'groupBoxNode',
      position: { x: node.positionX, y: node.positionY },
      style: { 
        width: node.width || 300, 
        height: node.height || 200,
      },
      data: {
        label: node.label,
        color: node.color,
      } as GroupBoxNodeData,
      // 그룹 노드는 다른 노드보다 아래에 렌더링 (zIndex 낮게)
      zIndex: -1,
    }
  }

  // 일반 노드인 경우 - 그룹 내부에 있는지 확인
  const parentGroup = groupNodes.find(g => g.nodeId === node.parentNodeId && g.type === 'group')
  
  return {
    id: node.nodeId,
    type: 'mindmapNode',
    position: { x: node.positionX, y: node.positionY },
    ...(node.width && node.height ? { style: { width: node.width, height: node.height } } : {}),
    data: {
      label: node.label,
      type: node.type || 'default',
      noteCount,
    } as MindmapNodeData,
    // 그룹 내부 노드인 경우 parentId와 extent 설정
    ...(parentGroup ? {
      parentId: parentGroup.nodeId,
      extent: 'parent' as const,
      expandParent: true,
    } : {}),
  }
}

/**
 * MindmapEdge (Dexie/Zustand) → React Flow Edge 변환
 */
function toFlowEdge(edge: MindmapEdge, sourceNode?: MindmapNode, targetNode?: MindmapNode): FlowEdge {
  const dx = sourceNode && targetNode ? targetNode.positionX - sourceNode.positionX : 0
  const dy = sourceNode && targetNode ? targetNode.positionY - sourceNode.positionY : 0
  const isHorizontal = Math.abs(dx) > Math.abs(dy)

  const handleIds = sourceNode && targetNode
    ? isHorizontal
      ? (dx >= 0
        ? { sourceHandle: 'source-right', targetHandle: 'target-left' }
        : { sourceHandle: 'source-left', targetHandle: 'target-right' })
      : (dy >= 0
        ? { sourceHandle: 'source-bottom', targetHandle: 'target-top' }
        : { sourceHandle: 'source-top', targetHandle: 'target-bottom' })
    : {}

  return {
    id: edge.edgeId,
    source: edge.sourceNodeId,
    target: edge.targetNodeId,
    type: 'mindmapEdge',
    data: { label: edge.label },
    ...handleIds,
  }
}

export function useMindmapFlow() {
  const {
    nodes: storeNodes,
    edges: storeEdges,
    selectedNodeId,
    isLoaded,
    loadNodes,
    addNode,
    updateNode,
    deleteNode,
    updateNodePosition,
    updateNodeDimensions,
    addEdge: storeAddEdge,
    deleteEdge: storeDeleteEdge,
    selectNode,
  } = useMindmapStore()

  const { currentSessionId } = useSessionStore()
  const { notes, loadNotes } = useNoteStore()

  // 노트 수 카운트 (noteStore에서 직접 계산)
  const noteCountMap = useMemo(() => {
    const map: Record<string, number> = {}
    notes.forEach(n => {
      map[n.nodeId] = (map[n.nodeId] || 0) + 1
    })
    return map
  }, [notes])

  // 그룹 노드 목록 (parentId 체크용)
  const groupNodes = useMemo(
    () => storeNodes.filter(n => n.type === 'group'),
    [storeNodes]
  )

  // 스토어 → React Flow 노드/엣지 변환 (소스 오브 트루스)
  // 그룹 노드가 먼저 오도록 정렬 (React Flow에서 parent가 먼저 렌더링되어야 함)
  const storeFlowNodes: FlowNode[] = useMemo(() => {
    const sorted = [...storeNodes].sort((a, b) => {
      // 그룹 노드를 앞으로
      if (a.type === 'group' && b.type !== 'group') return -1
      if (a.type !== 'group' && b.type === 'group') return 1
      return 0
    })
    return sorted.map(n => toFlowNode(n, noteCountMap[n.nodeId] || 0, groupNodes))
  }, [storeNodes, noteCountMap, groupNodes])

  const nodeById = useMemo(() => {
    return new Map(storeNodes.map(node => [node.nodeId, node]))
  }, [storeNodes])

  const storeFlowEdges: FlowEdge[] = useMemo(
    () => storeEdges.map(edge => toFlowEdge(edge, nodeById.get(edge.sourceNodeId), nodeById.get(edge.targetNodeId))),
    [storeEdges, nodeById]
  )

  // React Flow가 관리하는 로컬 노드 상태 (드래그 중간상태 반영용)
  const [flowNodes, setFlowNodes] = useState<FlowNode[]>(storeFlowNodes)

  // 스토어 노드가 변경되면 로컬 상태에 동기화
  useEffect(() => {
    setFlowNodes(storeFlowNodes)
  }, [storeFlowNodes])

  // Edge는 드래그 중간상태가 없으므로 store에서 직접 사용
  const flowEdges = storeFlowEdges

  // 세션 변경 시 노드/노트 로딩
  useEffect(() => {
    if (currentSessionId) {
      loadNodes(currentSessionId)
      loadNotes(currentSessionId)
    }
  }, [currentSessionId, loadNodes, loadNotes])

  /**
   * React Flow onNodesChange — 드래그/선택 등 즉시 반영
   * 드래그 끝날 때만 DB에 영속화
   */
  const onNodesChange = useCallback((changes: NodeChange<FlowNode>[]) => {
    // React Flow 로컬 상태 즉시 업데이트 (드래그 중간상태 반영)
    setFlowNodes(nds => applyNodeChanges(changes, nds))

    // DB 영속화: position 변경이 끝난 경우 (dragStop)
    for (const change of changes) {
      if (change.type === 'position' && change.dragging === false && change.position) {
        updateNodePosition(change.id, change.position.x, change.position.y)
      } else if (change.type === 'dimensions' && change.dimensions && change.resizing === false) {
        updateNodeDimensions(change.id, change.dimensions.width, change.dimensions.height)
      }
    }
    // select 변경 처리
    for (const change of changes) {
      if (change.type === 'select' && change.selected) {
        selectNode(change.id)
      }
    }
  }, [updateNodePosition, updateNodeDimensions, selectNode])

  /**
   * React Flow onEdgesChange — 삭제 처리
   * Edge는 store에서 직접 관리하므로 remove 타입만 처리
   */
  const onEdgesChange = useCallback((changes: EdgeChange<FlowEdge>[]) => {
    for (const change of changes) {
      if (change.type === 'remove') {
        storeDeleteEdge(change.id)
      }
    }
  }, [storeDeleteEdge])

  /**
   * React Flow onConnect — 새 엣지 연결
   */
  const onConnect = useCallback((connection: Connection) => {
    if (!currentSessionId || !connection.source || !connection.target) return
    storeAddEdge({
      sessionId: currentSessionId,
      sourceNodeId: connection.source,
      targetNodeId: connection.target,
    })
  }, [currentSessionId, storeAddEdge])

  /**
   * 새 노드 추가 (캔버스 더블클릭 시)
   */
  const handleAddNode = useCallback(async (
    positionX: number,
    positionY: number,
    label: string = '새 아이디어',
    parentNodeId?: string,
  ) => {
    if (!currentSessionId) return null
    const node = await addNode({
      sessionId: currentSessionId,
      label,
      positionX,
      positionY,
      type: parentNodeId ? 'idea' : 'root',
      parentNodeId: parentNodeId || null,
    })

    // 부모 노드가 있으면 엣지도 자동 생성
    if (parentNodeId) {
      await storeAddEdge({
        sessionId: currentSessionId,
        sourceNodeId: parentNodeId,
        targetNodeId: node.nodeId,
      })
    }

    return node
  }, [currentSessionId, addNode, storeAddEdge])

  /**
   * 노드 라벨 변경
   */
  const handleLabelChange = useCallback((nodeId: string, label: string) => {
    updateNode(nodeId, { label })
  }, [updateNode])

  /**
   * 노드 삭제
   */
  const handleDeleteNode = useCallback((nodeId: string) => {
    deleteNode(nodeId)
  }, [deleteNode])

  /**
   * 엣지 삭제
   */
  const handleDeleteEdge = useCallback((edgeId: string) => {
    storeDeleteEdge(edgeId)
  }, [storeDeleteEdge])

  /**
   * 자식 노드 추가 (컨텍스트 메뉴에서 호출)
   * 부모 노드 기준 위치 계산 + 엣지 자동 생성
   */
  const handleAddChild = useCallback(async (parentNodeId: string) => {
    if (!currentSessionId) return null
    const parent = storeNodes.find(n => n.nodeId === parentNodeId)
    if (!parent) return null

    const node = await handleAddNode(
      parent.positionX + 150,
      parent.positionY + 120,
      '새 아이디어',
      parentNodeId,
    )
    return node
  }, [currentSessionId, storeNodes, handleAddNode])

  /**
   * 그룹 박스 추가
   */
  const handleAddGroup = useCallback(async (
    positionX: number,
    positionY: number,
    label: string = '새 그룹',
    color?: string,
  ) => {
    if (!currentSessionId) return null
    const node = await addNode({
      sessionId: currentSessionId,
      label,
      positionX,
      positionY,
      width: 300,
      height: 200,
      type: 'group',
      parentNodeId: null,
    })
    
    // 색상이 지정되면 업데이트
    if (color) {
      await updateNode(node.nodeId, { type: 'group' })
      // color는 별도로 저장해야 함 - store의 updateNode 확장 필요
    }
    
    // 편집 모드 진입
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('mindmap:start-editing', {
        detail: { nodeId: node.nodeId },
      }))
    }, 50)
    
    return node
  }, [currentSessionId, addNode, updateNode])

  return {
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
    handleAddGroup,
    handleLabelChange,
    handleDeleteNode,
    handleDeleteEdge,
    selectNode,
  }
}
