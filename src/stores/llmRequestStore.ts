import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { db, indexedDBStorage } from '@/lib/db'
import type { LLMRequestItem, LLMResponse, LLMProvider, LLMRequestStatus, SessionId } from '@/types'

// ============================================================
// LLM Request Store — 요청 큐 (pending/streaming/done/error)
// ============================================================

interface LLMRequestState {
  requests: LLMRequestItem[]
  isLoaded: boolean
}

interface EnqueueParams {
  sessionId: SessionId
  provider: LLMProvider
  model: string
  prompt: string
}

interface LLMRequestActions {
  // Queue
  enqueue: (params: EnqueueParams) => LLMRequestItem
  updateStatus: (requestId: string, status: LLMRequestStatus, extra?: Partial<LLMRequestItem>) => void
  appendStream: (requestId: string, chunk: string) => void
  completeRequest: (requestId: string, response: string) => Promise<void>
  failRequest: (requestId: string, error: string) => void

  // Persistence
  persistResponse: (requestId: string) => Promise<void>
  loadResponses: (sessionId: SessionId) => Promise<LLMResponse[]>

  // Cleanup
  removeRequest: (requestId: string) => void
  clearCompleted: () => void

  // Getters
  getPendingRequests: () => LLMRequestItem[]
  getActiveRequests: () => LLMRequestItem[]
}

export type LLMRequestStore = LLMRequestState & LLMRequestActions

export const useLLMRequestStore = create<LLMRequestStore>()(
  persist(
    (set, get) => ({
      // --- State ---
      requests: [],
      isLoaded: false,

      // --- Queue Operations ---
      enqueue: (params: EnqueueParams) => {
        const item: LLMRequestItem = {
          requestId: crypto.randomUUID(),
          sessionId: params.sessionId,
          provider: params.provider,
          model: params.model,
          prompt: params.prompt,
          status: 'pending',
          streamedContent: '',
          createdAt: Date.now(),
        }

        set({ requests: [...get().requests, item] })
        return item
      },

      updateStatus: (requestId: string, status: LLMRequestStatus, extra?: Partial<LLMRequestItem>) => {
        set({
          requests: get().requests.map(r =>
            r.requestId === requestId
              ? { ...r, status, ...extra }
              : r
          ),
        })
      },

      appendStream: (requestId: string, chunk: string) => {
        set({
          requests: get().requests.map(r =>
            r.requestId === requestId
              ? { ...r, streamedContent: r.streamedContent + chunk, status: 'streaming' }
              : r
          ),
        })
      },

      completeRequest: async (requestId: string, response: string) => {
        const now = Date.now()
        set({
          requests: get().requests.map(r =>
            r.requestId === requestId
              ? { ...r, status: 'done', streamedContent: response, completedAt: now }
              : r
          ),
        })

        // Dexie에 영속 저장
        const request = get().requests.find(r => r.requestId === requestId)
        if (request) {
          const llmResponse: LLMResponse = {
            responseId: requestId,
            sessionId: request.sessionId,
            provider: request.provider,
            model: request.model,
            prompt: request.prompt,
            response,
            status: 'done',
            createdAt: request.createdAt,
            completedAt: now,
          }
          await db.llmResponses.add(llmResponse)
        }
      },

      failRequest: (requestId: string, error: string) => {
        set({
          requests: get().requests.map(r =>
            r.requestId === requestId
              ? { ...r, status: 'error', error, completedAt: Date.now() }
              : r
          ),
        })
      },

      // --- Persistence ---
      persistResponse: async (requestId: string) => {
        const request = get().requests.find(r => r.requestId === requestId)
        if (!request || request.status !== 'done') return

        const llmResponse: LLMResponse = {
          responseId: requestId,
          sessionId: request.sessionId,
          provider: request.provider,
          model: request.model,
          prompt: request.prompt,
          response: request.streamedContent,
          status: 'done',
          createdAt: request.createdAt,
          completedAt: request.completedAt,
        }

        await db.llmResponses.add(llmResponse)
      },

      loadResponses: async (sessionId: SessionId) => {
        return db.llmResponses
          .where('sessionId')
          .equals(sessionId)
          .reverse()
          .sortBy('createdAt')
      },

      // --- Cleanup ---
      removeRequest: (requestId: string) => {
        set({ requests: get().requests.filter(r => r.requestId !== requestId) })
      },

      clearCompleted: () => {
        set({ requests: get().requests.filter(r => r.status !== 'done') })
      },

      // --- Getters ---
      getPendingRequests: () => {
        return get().requests.filter(r => r.status === 'pending')
      },

      getActiveRequests: () => {
        return get().requests.filter(r => r.status === 'pending' || r.status === 'streaming')
      },
    }),
    {
      name: 'brain-llm-request-store',
      storage: createJSONStorage(() => indexedDBStorage),
      partialize: (state) => ({
        // 진행 중이던 요청 복원용 (pending/streaming만)
        requests: state.requests.filter(r => r.status !== 'done'),
      }),
    }
  )
)
