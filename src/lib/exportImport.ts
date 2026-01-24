import { db } from '@/lib/db'
import { useSettingsStore } from '@/stores/settingsStore'
import type { ExportData, SessionId } from '@/types'

const EXPORT_VERSION = '1.0.0'

// ============================================================
// JSON 내보내기 (Export)
// ============================================================

/**
 * 전체 데이터를 JSON으로 내보내기
 */
export async function exportAllData(): Promise<ExportData> {
  const [sessions, nodes, edges, notes, llmResponses] = await Promise.all([
    db.sessions.toArray(),
    db.nodes.toArray(),
    db.edges.toArray(),
    db.notes.toArray(),
    db.llmResponses.toArray(),
  ])

  const settings = useSettingsStore.getState().settings

  return {
    version: EXPORT_VERSION,
    exportedAt: Date.now(),
    sessions,
    nodes,
    edges,
    notes,
    llmResponses,
    settings,
  }
}

/**
 * 특정 세션만 내보내기
 */
export async function exportSession(sessionId: SessionId): Promise<ExportData> {
  const [sessions, nodes, edges, notes, llmResponses] = await Promise.all([
    db.sessions.where('sessionId').equals(sessionId).toArray(),
    db.nodes.where('sessionId').equals(sessionId).toArray(),
    db.edges.where('sessionId').equals(sessionId).toArray(),
    db.notes.where('sessionId').equals(sessionId).toArray(),
    db.llmResponses.where('sessionId').equals(sessionId).toArray(),
  ])

  const settings = useSettingsStore.getState().settings

  return {
    version: EXPORT_VERSION,
    exportedAt: Date.now(),
    sessions,
    nodes,
    edges,
    notes,
    llmResponses,
    settings,
  }
}

// ============================================================
// JSON 가져오기 (Import)
// ============================================================

export interface ImportOptions {
  /** 기존 데이터를 모두 지우고 가져올지 여부 (기본: false = 병합) */
  overwrite?: boolean
  /** 설정(API Key 등)도 함께 가져올지 여부 (기본: false) */
  importSettings?: boolean
}

/**
 * JSON 데이터를 가져오기
 */
export async function importData(data: ExportData, options: ImportOptions = {}): Promise<void> {
  const { overwrite = false, importSettings = false } = options

  // 버전 체크
  if (!data.version || !data.sessions) {
    throw new Error('Invalid export data format')
  }

  await db.transaction('rw', [db.sessions, db.nodes, db.edges, db.notes, db.llmResponses], async () => {
    if (overwrite) {
      // 전체 초기화
      await Promise.all([
        db.sessions.clear(),
        db.nodes.clear(),
        db.edges.clear(),
        db.notes.clear(),
        db.llmResponses.clear(),
      ])
    }

    // auto-increment id 제거 후 삽입 (충돌 방지)
    const stripId = <T extends { id?: number }>(items: T[]): Omit<T, 'id'>[] =>
      items.map(({ id: _, ...rest }) => rest as Omit<T, 'id'>)

    await Promise.all([
      db.sessions.bulkPut(overwrite ? stripId(data.sessions) as typeof data.sessions : data.sessions),
      db.nodes.bulkPut(overwrite ? stripId(data.nodes) as typeof data.nodes : data.nodes),
      db.edges.bulkPut(overwrite ? stripId(data.edges) as typeof data.edges : data.edges),
      db.notes.bulkPut(overwrite ? stripId(data.notes) as typeof data.notes : data.notes),
      db.llmResponses.bulkPut(overwrite ? stripId(data.llmResponses) as typeof data.llmResponses : data.llmResponses),
    ])
  })

  // 설정 가져오기 (선택적)
  if (importSettings && data.settings) {
    const settingsStore = useSettingsStore.getState()
    // API Key는 기존 것 유지, 나머지 덮어쓰기
    const mergedProviders = data.settings.providers.map(imported => {
      const existing = settingsStore.settings.providers.find(p => p.provider === imported.provider)
      return existing ? { ...imported, apiKeys: existing.apiKeys } : imported
    })

    useSettingsStore.setState({
      settings: {
        ...data.settings,
        providers: mergedProviders,
      },
    })
  }
}

// ============================================================
// 파일 다운로드/업로드 헬퍼
// ============================================================

/**
 * ExportData를 JSON 파일로 다운로드
 */
export function downloadAsJSON(data: ExportData, filename?: string): void {
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = filename ?? `brain-implement-export-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * JSON 파일을 읽어서 ExportData로 파싱
 */
export function readJSONFile(file: File): Promise<ExportData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string) as ExportData
        resolve(data)
      } catch (error) {
        reject(new Error('Failed to parse JSON file'))
      }
    }
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsText(file)
  })
}
