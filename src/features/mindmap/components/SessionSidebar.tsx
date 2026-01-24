import { useState, useCallback, useEffect, useRef } from 'react'
import { Plus, Trash2, Pencil, Check, X, Brain } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSessionStore } from '@/stores/sessionStore'
import { useMindmapStore } from '@/stores/mindmapStore'
import { useNoteStore } from '@/stores/noteStore'
import type { Session } from '@/types'

// ============================================================
// SessionSidebar — 세션 목록 사이드바 (좌측)
// ============================================================

export function SessionSidebar() {
  const {
    sessions,
    currentSessionId,
    isLoaded,
    loadSessions,
    createSession,
    updateSession,
    deleteSession,
    selectSession,
  } = useSessionStore()

  const { loadNodes, clearState: clearMindmap } = useMindmapStore()
  const { loadNotes, clearState: clearNotes } = useNoteStore()

  const [isCreating, setIsCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const editRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  useEffect(() => {
    if (isCreating && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isCreating])

  useEffect(() => {
    if (editingId && editRef.current) {
      editRef.current.focus()
      editRef.current.select()
    }
  }, [editingId])

  const handleSelectSession = useCallback(async (sessionId: string) => {
    selectSession(sessionId)
    await loadNodes(sessionId)
    await loadNotes(sessionId)
  }, [selectSession, loadNodes, loadNotes])

  const handleCreateSession = useCallback(async () => {
    if (!newName.trim()) return
    const session = await createSession(newName.trim())
    setNewName('')
    setIsCreating(false)
    clearMindmap()
    clearNotes()
    await loadNodes(session.sessionId)
    await loadNotes(session.sessionId)
  }, [newName, createSession, clearMindmap, clearNotes, loadNodes, loadNotes])

  const handleDeleteSession = useCallback(async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('이 세션과 모든 관련 데이터를 삭제하시겠습니까?')) return
    await deleteSession(sessionId)
    clearMindmap()
    clearNotes()
  }, [deleteSession, clearMindmap, clearNotes])

  const handleStartEdit = useCallback((session: Session, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingId(session.sessionId)
    setEditName(session.name)
  }, [])

  const handleSaveEdit = useCallback(async () => {
    if (!editingId || !editName.trim()) return
    await updateSession(editingId, { name: editName.trim() })
    setEditingId(null)
    setEditName('')
  }, [editingId, editName, updateSession])

  const handleCancelEdit = useCallback(() => {
    setEditingId(null)
    setEditName('')
  }, [])

  const handleCreateKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleCreateSession()
    else if (e.key === 'Escape') {
      setIsCreating(false)
      setNewName('')
    }
  }, [handleCreateSession])

  const handleEditKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSaveEdit()
    else if (e.key === 'Escape') handleCancelEdit()
  }, [handleSaveEdit, handleCancelEdit])

  return (
    <div className="w-56 border-r bg-muted/30 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-3 border-b">
        <span className="text-sm font-semibold">세션</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0"
          onClick={() => setIsCreating(true)}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {/* New Session Input */}
      {isCreating && (
        <div className="px-3 py-2 border-b">
          <input
            ref={inputRef}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={handleCreateKeyDown}
            onBlur={() => { if (!newName.trim()) setIsCreating(false) }}
            placeholder="세션 이름..."
            className="w-full rounded border bg-background px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      )}

      {/* Session List */}
      <div className="flex-1 overflow-y-auto py-1">
        {!isLoaded ? (
          <p className="px-3 py-4 text-xs text-muted-foreground text-center">로딩 중...</p>
        ) : sessions.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <Brain className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
            <p className="text-xs text-muted-foreground">
              새 세션을 만들어<br />아이디어를 정리하세요
            </p>
          </div>
        ) : (
          sessions.map((session) => (
            <div
              key={session.sessionId}
              className={`group flex items-center gap-1 px-3 py-2 cursor-pointer hover:bg-muted/60 transition-colors ${
                currentSessionId === session.sessionId ? 'bg-muted font-medium' : ''
              }`}
              onClick={() => handleSelectSession(session.sessionId)}
            >
              {editingId === session.sessionId ? (
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <input
                    ref={editRef}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 rounded border bg-background px-1.5 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={(e) => { e.stopPropagation(); handleSaveEdit() }}>
                    <Check className="h-3 w-3" />
                  </Button>
                  <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={(e) => { e.stopPropagation(); handleCancelEdit() }}>
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ) : (
                <>
                  <span className="flex-1 text-sm truncate min-w-0">
                    {session.name}
                  </span>
                  <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 w-5 p-0"
                      onClick={(e) => handleStartEdit(session, e)}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 w-5 p-0 text-destructive hover:text-destructive"
                      onClick={(e) => handleDeleteSession(session.sessionId, e)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
