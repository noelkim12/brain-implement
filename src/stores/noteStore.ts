import { create } from 'zustand'
import { db } from '@/lib/db'
import type { Note, NodeId, SessionId, NoteId } from '@/types'

// ============================================================
// Note Store — 노드 노트 CRUD
// ============================================================

interface NoteState {
  notes: Note[]
  isLoaded: boolean
}

interface NoteActions {
  loadNotes: (sessionId: SessionId) => Promise<void>
  getNodeNotes: (nodeId: NodeId) => Note[]
  addNote: (params: { nodeId: NodeId; sessionId: SessionId; content: string }) => Promise<Note>
  updateNote: (noteId: NoteId, content: string) => Promise<void>
  deleteNote: (noteId: NoteId) => Promise<void>
  clearState: () => void
}

export type NoteStore = NoteState & NoteActions

export const useNoteStore = create<NoteStore>()(
  (set, get) => ({
    notes: [],
    isLoaded: false,

    loadNotes: async (sessionId: SessionId) => {
      const notes = await db.notes
        .where('sessionId')
        .equals(sessionId)
        .toArray()
      set({ notes, isLoaded: true })
    },

    getNodeNotes: (nodeId: NodeId) => {
      return get().notes.filter(n => n.nodeId === nodeId)
    },

    addNote: async (params) => {
      const now = Date.now()
      const note: Note = {
        noteId: crypto.randomUUID(),
        nodeId: params.nodeId,
        sessionId: params.sessionId,
        content: params.content,
        createdAt: now,
        updatedAt: now,
      }

      await db.notes.add(note)
      set({ notes: [...get().notes, note] })
      return note
    },

    updateNote: async (noteId: NoteId, content: string) => {
      const existing = await db.notes.where('noteId').equals(noteId).first()
      if (!existing) return

      const updatedAt = Date.now()
      await db.notes.update(existing.id!, { content, updatedAt })

      set({
        notes: get().notes.map(n =>
          n.noteId === noteId ? { ...n, content, updatedAt } : n
        ),
      })
    },

    deleteNote: async (noteId: NoteId) => {
      await db.notes.where('noteId').equals(noteId).delete()
      set({ notes: get().notes.filter(n => n.noteId !== noteId) })
    },

    clearState: () => {
      set({ notes: [], isLoaded: false })
    },
  })
)
