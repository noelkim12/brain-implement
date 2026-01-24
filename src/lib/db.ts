import Dexie, { type EntityTable } from 'dexie'
import type {
  Session,
  MindmapNode,
  MindmapEdge,
  Note,
  LLMResponse,
} from '@/types'

// ============================================================
// Brain Implement - Dexie Database
// ============================================================

class BrainDB extends Dexie {
  sessions!: EntityTable<Session, 'id'>
  nodes!: EntityTable<MindmapNode, 'id'>
  edges!: EntityTable<MindmapEdge, 'id'>
  notes!: EntityTable<Note, 'id'>
  llmResponses!: EntityTable<LLMResponse, 'id'>

  constructor() {
    super('BrainImplementDB')

    this.version(1).stores({
      sessions: '++id, sessionId, name, createdAt, updatedAt',
      nodes: '++id, nodeId, sessionId, parentNodeId, type, createdAt',
      edges: '++id, edgeId, sessionId, sourceNodeId, targetNodeId',
      notes: '++id, noteId, nodeId, sessionId, createdAt',
      llmResponses: '++id, responseId, sessionId, provider, status, createdAt',
    })
  }
}

export const db = new BrainDB()

// ============================================================
// Zustand Persist용 IndexedDB Storage Adapter
// ============================================================

// 별도의 Dexie 인스턴스: Zustand 상태 영속화 전용
class ZustandStorageDB extends Dexie {
  kvStore!: EntityTable<{ key: string; value: string }, 'key'>

  constructor() {
    super('BrainImplementStoreDB')

    this.version(1).stores({
      kvStore: 'key',
    })
  }
}

const storageDb = new ZustandStorageDB()

/**
 * Zustand persist middleware에서 사용할 IndexedDB 기반 StateStorage
 * localStorage 대신 IndexedDB에 상태를 영속 저장합니다.
 */
export const indexedDBStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const entry = await storageDb.kvStore.get(name)
    return entry?.value ?? null
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await storageDb.kvStore.put({ key: name, value })
  },
  removeItem: async (name: string): Promise<void> => {
    await storageDb.kvStore.delete(name)
  },
}
