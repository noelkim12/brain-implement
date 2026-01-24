import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { db, indexedDBStorage } from '@/lib/db'
import type { MindmapNode, MindmapEdge, NodeId, SessionId, MindmapNodeType, MindmapEdgeType } from '@/types'

// ============================================================
// Mindmap Store — 노드/엣지 상태, React Flow 연동 준비
// ============================================================

interface MindmapState {
  nodes: MindmapNode[]
  edges: MindmapEdge[]
  selectedNodeId: NodeId | null
  isLoaded: boolean
}

interface AddNodeParams {
  sessionId: SessionId
  label: string
  positionX: number
  positionY: number
  width?: number
  height?: number
  type?: MindmapNodeType
  parentNodeId?: NodeId | null
}

interface AddEdgeParams {
  sessionId: SessionId
  sourceNodeId: NodeId
  targetNodeId: NodeId
  label?: string
  type?: MindmapEdgeType
}

interface MindmapActions {
  // Hydration
  loadNodes: (sessionId: SessionId) => Promise<void>
  clearState: () => void

  // Node CRUD
  addNode: (params: AddNodeParams) => Promise<MindmapNode>
  updateNode: (nodeId: NodeId, updates: Partial<Pick<MindmapNode, 'label' | 'positionX' | 'positionY' | 'width' | 'height' | 'type'>>) => Promise<void>
  deleteNode: (nodeId: NodeId) => Promise<void>
  updateNodePosition: (nodeId: NodeId, positionX: number, positionY: number) => Promise<void>
  updateNodeDimensions: (nodeId: NodeId, width: number, height: number) => Promise<void>

  // Edge CRUD
  addEdge: (params: AddEdgeParams) => Promise<MindmapEdge>
  deleteEdge: (edgeId: string) => Promise<void>

  // Selection
  selectNode: (nodeId: NodeId | null) => void

  // Bulk operations (for import)
  bulkAddNodes: (nodes: MindmapNode[]) => Promise<void>
  bulkAddEdges: (edges: MindmapEdge[]) => Promise<void>
}

export type MindmapStore = MindmapState & MindmapActions

export const useMindmapStore = create<MindmapStore>()(
  persist(
    (set, get) => ({
      // --- State ---
      nodes: [],
      edges: [],
      selectedNodeId: null,
      isLoaded: false,

      // --- Hydration ---
      loadNodes: async (sessionId: SessionId) => {
        const [nodes, edges] = await Promise.all([
          db.nodes.where('sessionId').equals(sessionId).toArray(),
          db.edges.where('sessionId').equals(sessionId).toArray(),
        ])
        set({ nodes, edges, isLoaded: true, selectedNodeId: null })
      },

      clearState: () => {
        set({ nodes: [], edges: [], selectedNodeId: null, isLoaded: false })
      },

      // --- Node CRUD ---
      addNode: async (params: AddNodeParams) => {
        const now = Date.now()
        const node: MindmapNode = {
          nodeId: crypto.randomUUID(),
          sessionId: params.sessionId,
          label: params.label,
          positionX: params.positionX,
          positionY: params.positionY,
          width: params.width,
          height: params.height,
          type: params.type ?? 'default',
          parentNodeId: params.parentNodeId ?? null,
          createdAt: now,
          updatedAt: now,
        }

        await db.nodes.add(node)
        set({ nodes: [...get().nodes, node] })
        return node
      },

      updateNode: async (nodeId: NodeId, updates) => {
        const existing = await db.nodes.where('nodeId').equals(nodeId).first()
        if (!existing) return

        const updatedData = { ...updates, updatedAt: Date.now() }
        await db.nodes.update(existing.id!, updatedData)

        set({
          nodes: get().nodes.map(n =>
            n.nodeId === nodeId ? { ...n, ...updatedData } : n
          ),
        })
      },

      deleteNode: async (nodeId: NodeId) => {
        // 노드 삭제 + 관련 엣지 + 노트도 삭제
        await db.transaction('rw', [db.nodes, db.edges, db.notes], async () => {
          await db.nodes.where('nodeId').equals(nodeId).delete()
          await db.edges.where('sourceNodeId').equals(nodeId).delete()
          await db.edges.where('targetNodeId').equals(nodeId).delete()
          await db.notes.where('nodeId').equals(nodeId).delete()
        })

        set({
          nodes: get().nodes.filter(n => n.nodeId !== nodeId),
          edges: get().edges.filter(e =>
            e.sourceNodeId !== nodeId && e.targetNodeId !== nodeId
          ),
          selectedNodeId: get().selectedNodeId === nodeId ? null : get().selectedNodeId,
        })
      },

      updateNodePosition: async (nodeId: NodeId, positionX: number, positionY: number) => {
        const existing = await db.nodes.where('nodeId').equals(nodeId).first()
        if (!existing) return

        await db.nodes.update(existing.id!, { positionX, positionY, updatedAt: Date.now() })

        set({
          nodes: get().nodes.map(n =>
            n.nodeId === nodeId ? { ...n, positionX, positionY, updatedAt: Date.now() } : n
          ),
        })
      },

      updateNodeDimensions: async (nodeId: NodeId, width: number, height: number) => {
        const existing = await db.nodes.where('nodeId').equals(nodeId).first()
        if (!existing) return

        await db.nodes.update(existing.id!, { width, height, updatedAt: Date.now() })

        set({
          nodes: get().nodes.map(n =>
            n.nodeId === nodeId ? { ...n, width, height, updatedAt: Date.now() } : n
          ),
        })
      },

      // --- Edge CRUD ---
      addEdge: async (params: AddEdgeParams) => {
        const edge: MindmapEdge = {
          edgeId: crypto.randomUUID(),
          sessionId: params.sessionId,
          sourceNodeId: params.sourceNodeId,
          targetNodeId: params.targetNodeId,
          label: params.label,
          type: params.type ?? 'default',
          createdAt: Date.now(),
        }

        await db.edges.add(edge)
        set({ edges: [...get().edges, edge] })
        return edge
      },

      deleteEdge: async (edgeId: string) => {
        await db.edges.where('edgeId').equals(edgeId).delete()
        set({ edges: get().edges.filter(e => e.edgeId !== edgeId) })
      },

      // --- Selection ---
      selectNode: (nodeId: NodeId | null) => {
        set({ selectedNodeId: nodeId })
      },

      // --- Bulk ---
      bulkAddNodes: async (nodes: MindmapNode[]) => {
        await db.nodes.bulkAdd(nodes)
        const { nodes: current } = get()
        set({ nodes: [...current, ...nodes] })
      },

      bulkAddEdges: async (edges: MindmapEdge[]) => {
        await db.edges.bulkAdd(edges)
        const { edges: current } = get()
        set({ edges: [...current, ...edges] })
      },
    }),
    {
      name: 'brain-mindmap-store',
      storage: createJSONStorage(() => indexedDBStorage),
      partialize: (state) => ({
        selectedNodeId: state.selectedNodeId,
      }),
    }
  )
)
