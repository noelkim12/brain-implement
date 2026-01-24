import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { db, indexedDBStorage } from '@/lib/db'
import type { Session, SessionId } from '@/types'

// ============================================================
// Session Store — 세션 CRUD, 현재 세션 선택
// ============================================================

interface SessionState {
  sessions: Session[]
  currentSessionId: SessionId | null
  isLoaded: boolean
}

interface SessionActions {
  // Hydration
  loadSessions: () => Promise<void>

  // CRUD
  createSession: (name: string) => Promise<Session>
  updateSession: (sessionId: SessionId, updates: Partial<Pick<Session, 'name'>>) => Promise<void>
  deleteSession: (sessionId: SessionId) => Promise<void>

  // Selection
  selectSession: (sessionId: SessionId | null) => void

  // Helpers
  getCurrentSession: () => Session | undefined
}

export type SessionStore = SessionState & SessionActions

export const useSessionStore = create<SessionStore>()(
  persist(
    (set, get) => ({
      // --- State ---
      sessions: [],
      currentSessionId: null,
      isLoaded: false,

      // --- Hydration ---
      loadSessions: async () => {
        const sessions = await db.sessions.orderBy('updatedAt').reverse().toArray()
        set({ sessions, isLoaded: true })
      },

      // --- CRUD ---
      createSession: async (name: string) => {
        const now = Date.now()
        const sessionId = crypto.randomUUID()
        const session: Session = {
          sessionId,
          name,
          createdAt: now,
          updatedAt: now,
        }

        await db.sessions.add(session)
        const sessions = await db.sessions.orderBy('updatedAt').reverse().toArray()
        set({ sessions, currentSessionId: sessionId })
        return session
      },

      updateSession: async (sessionId: SessionId, updates: Partial<Pick<Session, 'name'>>) => {
        const existing = await db.sessions.where('sessionId').equals(sessionId).first()
        if (!existing) return

        await db.sessions.update(existing.id!, {
          ...updates,
          updatedAt: Date.now(),
        })

        const sessions = await db.sessions.orderBy('updatedAt').reverse().toArray()
        set({ sessions })
      },

      deleteSession: async (sessionId: SessionId) => {
        // 세션과 관련된 모든 데이터 삭제
        await db.transaction('rw', [db.sessions, db.nodes, db.edges, db.notes, db.llmResponses], async () => {
          await db.sessions.where('sessionId').equals(sessionId).delete()
          await db.nodes.where('sessionId').equals(sessionId).delete()
          await db.edges.where('sessionId').equals(sessionId).delete()
          await db.notes.where('sessionId').equals(sessionId).delete()
          await db.llmResponses.where('sessionId').equals(sessionId).delete()
        })

        const { currentSessionId } = get()
        const sessions = await db.sessions.orderBy('updatedAt').reverse().toArray()

        set({
          sessions,
          currentSessionId: currentSessionId === sessionId
            ? (sessions[0]?.sessionId ?? null)
            : currentSessionId,
        })
      },

      // --- Selection ---
      selectSession: (sessionId: SessionId | null) => {
        set({ currentSessionId: sessionId })
      },

      // --- Helpers ---
      getCurrentSession: () => {
        const { sessions, currentSessionId } = get()
        return sessions.find(s => s.sessionId === currentSessionId)
      },
    }),
    {
      name: 'brain-session-store',
      storage: createJSONStorage(() => indexedDBStorage),
      partialize: (state) => ({
        currentSessionId: state.currentSessionId,
      }),
    }
  )
)
