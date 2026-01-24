import { useState, useCallback, useEffect } from 'react'
import { X, Plus, Trash2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNoteStore } from '@/stores/noteStore'
import { useMindmapStore } from '@/stores/mindmapStore'
import { useSessionStore } from '@/stores/sessionStore'
import type { Note } from '@/types'

// ============================================================
// NotePanel — 선택된 노드의 노트 패널 (우측 슬라이드)
// ============================================================

interface NotePanelProps {
  nodeId: string | null
  onClose: () => void
}

export function NotePanel({ nodeId, onClose }: NotePanelProps) {
  const { notes, loadNotes, addNote, updateNote, deleteNote } = useNoteStore()
  const { nodes } = useMindmapStore()
  const { currentSessionId } = useSessionStore()

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [newNoteContent, setNewNoteContent] = useState('')

  const nodeNotes = nodeId
    ? notes.filter(n => n.nodeId === nodeId).sort((a, b) => b.createdAt - a.createdAt)
    : []
  const selectedNode = nodes.find(n => n.nodeId === nodeId)

  useEffect(() => {
    if (currentSessionId) {
      loadNotes(currentSessionId)
    }
  }, [currentSessionId, loadNotes])

  const handleAddNote = useCallback(async () => {
    if (!nodeId || !currentSessionId || !newNoteContent.trim()) return
    await addNote({
      nodeId,
      sessionId: currentSessionId,
      content: newNoteContent.trim(),
    })
    setNewNoteContent('')
  }, [nodeId, currentSessionId, newNoteContent, addNote])

  const handleStartEdit = useCallback((note: Note) => {
    setEditingNoteId(note.noteId)
    setEditContent(note.content)
  }, [])

  const handleSaveEdit = useCallback(async () => {
    if (!editingNoteId || !editContent.trim()) return
    await updateNote(editingNoteId, editContent.trim())
    setEditingNoteId(null)
    setEditContent('')
  }, [editingNoteId, editContent, updateNote])

  const handleCancelEdit = useCallback(() => {
    setEditingNoteId(null)
    setEditContent('')
  }, [])

  const handleDeleteNote = useCallback(async (noteId: string) => {
    await deleteNote(noteId)
  }, [deleteNote])

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>, action: 'add' | 'save') => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      if (action === 'add') handleAddNote()
      else handleSaveEdit()
    }
  }, [handleAddNote, handleSaveEdit])

  if (!nodeId) return null

  return (
    <div className="w-80 border-l bg-background flex flex-col h-full animate-in slide-in-from-right-5 duration-200">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold truncate">
            {selectedNode?.label || '노드'}
          </h3>
          <p className="text-xs text-muted-foreground">
            노트 {nodeNotes.length}개
          </p>
        </div>
        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* New Note Input */}
      <div className="border-b p-3">
        <textarea
          value={newNoteContent}
          onChange={(e) => setNewNoteContent(e.target.value)}
          onKeyDown={(e) => handleKeyDown(e, 'add')}
          placeholder="새 노트를 입력하세요... (Ctrl+Enter로 추가)"
          className="w-full resize-none rounded-md border bg-muted/50 px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring min-h-[60px]"
          rows={3}
        />
        <Button
          size="sm"
          className="mt-2 w-full gap-1"
          onClick={handleAddNote}
          disabled={!newNoteContent.trim()}
        >
          <Plus className="h-3.5 w-3.5" />
          노트 추가
        </Button>
      </div>

      {/* Notes List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {nodeNotes.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-8">
            아직 노트가 없습니다.
          </p>
        ) : (
          nodeNotes.map((note) => (
            <div
              key={note.noteId}
              className="rounded-lg border bg-card p-3 shadow-sm"
            >
              {editingNoteId === note.noteId ? (
                <div className="space-y-2">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, 'save')}
                    className="w-full resize-none rounded border bg-muted/50 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring min-h-[60px]"
                    rows={3}
                    autoFocus
                  />
                  <div className="flex gap-1">
                    <Button size="sm" variant="default" className="gap-1 h-7 text-xs" onClick={handleSaveEdit}>
                      <Save className="h-3 w-3" />
                      저장
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={handleCancelEdit}>
                      취소
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className="cursor-pointer group"
                  onClick={() => handleStartEdit(note)}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">
                    {note.content}
                  </p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(note.updatedAt).toLocaleString('ko-KR', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteNote(note.noteId)
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
