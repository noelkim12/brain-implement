import type { MindmapNode, MindmapEdge, Note } from '@/types'

// ============================================================
// exportMarkdown — 마인드맵을 마크다운 문자열로 변환
// DFS 순회 → 계층적 마크다운 생성
// ============================================================

interface ExportOptions {
  nodes: MindmapNode[]
  edges: MindmapEdge[]
  notes: Note[]
  sessionName: string
}

/**
 * 자식 노드 ID 목록을 엣지에서 추출
 */
function getChildren(nodeId: string, edges: MindmapEdge[]): string[] {
  return edges
    .filter(e => e.sourceNodeId === nodeId)
    .map(e => e.targetNodeId)
}

/**
 * 루트 노드 찾기 (부모가 없거나, 인커밍 엣지가 없는 노드)
 */
function findRootNodes(nodes: MindmapNode[], edges: MindmapEdge[]): MindmapNode[] {
  const nodesWithParent = new Set(edges.map(e => e.targetNodeId))
  return nodes.filter(n => !nodesWithParent.has(n.nodeId))
}

/**
 * DFS로 마크다운 생성
 */
function buildMarkdownDFS(
  nodeId: string,
  nodes: MindmapNode[],
  edges: MindmapEdge[],
  notes: Note[],
  depth: number,
  visited: Set<string>
): string {
  if (visited.has(nodeId)) return '' // 순환 방지
  visited.add(nodeId)

  const node = nodes.find(n => n.nodeId === nodeId)
  if (!node) return ''

  let md = ''

  // 헤딩 또는 리스트 아이템
  if (depth <= 5) {
    md += `${'#'.repeat(depth + 1)} ${node.label}\n\n`
  } else {
    md += `${'  '.repeat(depth - 5)}- **${node.label}**\n\n`
  }

  // 노트 추가
  const nodeNotes = notes.filter(n => n.nodeId === nodeId)
  if (nodeNotes.length > 0) {
    for (const note of nodeNotes) {
      md += `${note.content}\n\n`
    }
  }

  // 자식 노드 재귀
  const childIds = getChildren(nodeId, edges)
  for (const childId of childIds) {
    md += buildMarkdownDFS(childId, nodes, edges, notes, depth + 1, visited)
  }

  return md
}

/**
 * 마인드맵을 마크다운 문자열로 변환
 */
export function exportToMarkdown(options: ExportOptions): string {
  const { nodes, edges, notes, sessionName } = options

  if (nodes.length === 0) return ''

  let markdown = `# ${sessionName}\n\n`

  const rootNodes = findRootNodes(nodes, edges)
  const visited = new Set<string>()

  for (const root of rootNodes) {
    markdown += buildMarkdownDFS(root.nodeId, nodes, edges, notes, 1, visited)
  }

  // 연결되지 않은 고아 노드 처리
  const orphanNodes = nodes.filter(n => !visited.has(n.nodeId))
  if (orphanNodes.length > 0) {
    markdown += `## 기타 노드\n\n`
    for (const orphan of orphanNodes) {
      markdown += `- ${orphan.label}\n`
      const orphanNotes = notes.filter(n => n.nodeId === orphan.nodeId)
      for (const note of orphanNotes) {
        markdown += `  > ${note.content}\n`
      }
    }
    markdown += '\n'
  }

  return markdown
}

/**
 * 마크다운을 파일로 다운로드
 */
export function downloadMarkdown(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.md') ? filename : `${filename}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
