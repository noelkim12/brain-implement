import { useState, useEffect, useMemo } from 'react'
import { X, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSettingsStore } from '@/stores/settingsStore'
import { useMindmapStore } from '@/stores/mindmapStore'
import { useNoteStore } from '@/stores/noteStore'
import { cn } from '@/lib/utils'

export interface LLMExpandParams {
  presetId: string | null
  template: string
  userRequest: string
  includeNotes: boolean
  includeSiblings: boolean
  parentDepth: number
  nodeCount: number
}

interface LLMExpandPopupProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (params: LLMExpandParams) => void
  nodeId: string
  nodeLabel: string
  hasNotes: boolean
}

function resolveTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return variables[key] ?? ''
  })
}

function truncateText(text: string, limit: number): string {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}…`
}

export function LLMExpandPopup({ isOpen, onClose, onSubmit, nodeId, nodeLabel, hasNotes }: LLMExpandPopupProps) {
  const presets = useSettingsStore((s) => s.settings.presets)
  const getMindmapPrompt = useSettingsStore((s) => s.getMindmapPrompt)
  const getMindmapOperationPreset = useSettingsStore((s) => s.getMindmapOperationPreset)
  const nodes = useMindmapStore((s) => s.nodes)
  const edges = useMindmapStore((s) => s.edges)
  const getNodeNotes = useNoteStore((s) => s.getNodeNotes)

  const [presetId, setPresetId] = useState<string>('default')
  const [template, setTemplate] = useState('')
  const [userRequest, setUserRequest] = useState('')
  const [includeNotes, setIncludeNotes] = useState(true)
  const [includeSiblings, setIncludeSiblings] = useState(true)
  const [parentDepth, setParentDepth] = useState(2)
  const [nodeCount, setNodeCount] = useState(5)

  // Initialize state when popup opens
  useEffect(() => {
    if (isOpen) {
      // Load default preset for expand operation
      const defaultPreset = getMindmapOperationPreset('expand')
      setPresetId(defaultPreset ? defaultPreset.id : 'default')

      // Load default template
      setTemplate(getMindmapPrompt('expand'))
      
      // Reset other fields
      setUserRequest('')
      setIncludeNotes(true)
      setIncludeSiblings(true)
      setParentDepth(2)
      setNodeCount(5)
    }
  }, [isOpen, getMindmapPrompt, getMindmapOperationPreset])

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.nodeId, node])), [nodes])
  const targetNode = useMemo(() => nodeMap.get(nodeId), [nodeMap, nodeId])

  const parentLabels = useMemo(() => {
    if (!targetNode || parentDepth <= 0) return []
    const labels: string[] = []
    let currentId = targetNode.parentNodeId
    let remaining = parentDepth
    while (currentId && remaining > 0) {
      const parent = nodeMap.get(currentId)
      if (!parent) break
      labels.push(parent.label)
      currentId = parent.parentNodeId ?? null
      remaining -= 1
    }
    return labels.reverse()
  }, [targetNode, parentDepth, nodeMap])

  const siblingNodes = useMemo(() => {
    if (!targetNode || !includeSiblings) return []
    return nodes.filter((node) =>
      edges.some((edge) => edge.sourceNodeId === targetNode.parentNodeId && edge.targetNodeId === node.nodeId)
    )
  }, [nodes, edges, targetNode, includeSiblings])

  const childNodes = useMemo(() => {
    if (!targetNode) return []
    return nodes.filter((node) =>
      edges.some((edge) => edge.sourceNodeId === nodeId && edge.targetNodeId === node.nodeId)
    )
  }, [nodes, edges, nodeId, targetNode])

  const nodeNotes = useMemo(() => (includeNotes ? getNodeNotes(nodeId) : []), [includeNotes, getNodeNotes, nodeId])

  const parentPreview = parentDepth === 0
    ? '미포함'
    : parentLabels.length > 0
      ? parentLabels.join(' - ')
      : '없음'

  const siblingPreview = !includeSiblings
    ? '미포함'
    : siblingNodes.length > 0
      ? siblingNodes.map((node) => `"${node.label}"`).join(', ')
      : '없음'

  const childrenPreview = childNodes.length > 0
    ? childNodes.map((node) => `"${node.label}"`).join(', ')
    : '없음'

  const notesText = includeNotes && nodeNotes.length > 0
    ? `노드 노트:\n${nodeNotes.map((note) => `- ${note.content}`).join('\n')}`
    : ''

  const notesPreview = includeNotes
    ? (nodeNotes.length > 0
      ? nodeNotes
        .slice(0, 2)
        .map((note) => truncateText(note.content, 80))
        .join(' / ') + (nodeNotes.length > 2 ? ` 외 ${nodeNotes.length - 2}개` : '')
      : '없음')
    : '미포함'

  const pathPreview = parentLabels.length > 0
    ? `${parentLabels.join(' > ')} > ${nodeLabel}`
    : nodeLabel

  const contextPreview = `[부모 노드]\n${parentPreview}\n[형제 노드]\n${siblingPreview}\n[기존 자식]\n${childrenPreview}\n[노트 요약]\n${notesPreview}`

  const resolvedPrompt = resolveTemplate(template, {
    nodeLabel,
    parents: parentPreview,
    siblings: siblingPreview,
    children: childrenPreview,
    notes: notesText,
    nodeCount: String(nodeCount),
    userRequest: userRequest || '',
  })

  const handleNodeCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10)
    if (!isNaN(value) && value >= 1 && value <= 10) {
      setNodeCount(value)
    }
  }

  const handleParentDepthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10)
    if (!isNaN(value) && value >= 0 && value <= 10) {
      setParentDepth(value)
    }
  }

  const handleSubmit = () => {
    onSubmit({
      presetId: presetId === 'default' ? null : presetId,
      template,
      userRequest,
      includeNotes,
      includeSiblings,
      parentDepth,
      nodeCount,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in-0">
      <Card className="w-[920px] max-w-[95vw] max-h-[90vh] overflow-y-auto shadow-xl">
        <CardHeader className="relative pb-4">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-4 top-4 h-8 w-8"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Sparkles className="h-5 w-5 text-primary" />
            LLM으로 노드 확장
          </CardTitle>
          <CardDescription>
            선택된 노드: <span className="font-medium text-foreground">"{nodeLabel}"</span>
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-4 lg:grid-cols-2">
          {/* LLM 프리셋 선택 */}
          <div className="space-y-2 lg:col-span-2">
            <Label>LLM 프리셋</Label>
            <Select value={presetId} onValueChange={setPresetId}>
              <SelectTrigger>
                <SelectValue placeholder="프리셋 선택" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">미지정 (기본값 사용)</SelectItem>
                {presets.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {preset.name} ({preset.provider}/{preset.model})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 생성/컨텍스트 옵션 */}
          <div className="space-y-2">
            <Label>생성/컨텍스트 옵션</Label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="nodeCount" className="whitespace-nowrap text-sm text-muted-foreground">
                  생성 갯수
                </Label>
                <Input
                  id="nodeCount"
                  type="number"
                  min={1}
                  max={10}
                  value={nodeCount}
                  onChange={handleNodeCountChange}
                  className="w-24"
                />
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="parentDepth" className="whitespace-nowrap text-sm text-muted-foreground">
                  부모 계층
                </Label>
                <Input
                  id="parentDepth"
                  type="number"
                  min={0}
                  max={10}
                  value={parentDepth}
                  onChange={handleParentDepthChange}
                  className="w-24"
                />
                <span className="text-xs text-muted-foreground">0=미포함</span>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="includeSiblings"
                  checked={includeSiblings}
                  onCheckedChange={setIncludeSiblings}
                />
                <Label htmlFor="includeSiblings" className="text-sm">
                  형제 노드 포함
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="includeNotes"
                  checked={includeNotes}
                  onCheckedChange={setIncludeNotes}
                  disabled={!hasNotes}
                />
                <Label
                  htmlFor="includeNotes"
                  className={cn('text-sm', !hasNotes && 'text-muted-foreground')}
                >
                  노트 포함
                  {!hasNotes && <span className="text-xs ml-1">(노트 없음)</span>}
                </Label>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              부모 depth가 클수록 토큰과 응답 시간이 증가할 수 있어요.
            </p>
          </div>

          {/* 컨텍스트 미리보기 */}
          <div className="space-y-2 lg:col-span-2">
            <Label>컨텍스트 미리보기</Label>
            <div className="rounded-md border bg-muted/40 p-3 text-xs leading-relaxed">
              <div className="text-muted-foreground">경로</div>
              <div className="font-medium mb-2">{pathPreview}</div>
              <div className="text-muted-foreground">요약</div>
              <div className="mb-2">
                자식 {childNodes.length}개 · 형제 {includeSiblings ? siblingNodes.length : '미포함'} · 노트 {includeNotes ? nodeNotes.length : '미포함'}
              </div>
              <div className="font-mono whitespace-pre-wrap">{contextPreview}</div>
            </div>
          </div>

          {/* 프롬프트 템플릿 */}
          <div className="space-y-2">
            <Label>프롬프트 템플릿</Label>
            <Textarea
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="min-h-[160px] font-mono text-xs leading-relaxed"
              placeholder="프롬프트 템플릿을 입력하세요..."
            />
            <p className="text-xs text-muted-foreground">
              사용 가능 변수: {'{{nodeLabel}}'}, {'{{parents}}'}, {'{{siblings}}'}, {'{{children}}'}, {'{{notes}}'}, {'{{nodeCount}}'}, {'{{userRequest}}'}
            </p>
          </div>

          {/* 프롬프트 미리보기 */}
          <div className="space-y-2">
            <Label>프롬프트 미리보기</Label>
            <div className="rounded-md border bg-muted/30 p-3 text-xs font-mono leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">
              {resolvedPrompt}
            </div>
            <div className="text-xs text-muted-foreground">
              응답은 JSON만 출력하도록 안내됩니다.
            </div>
          </div>

          {/* 추가 요청 사항 */}
          <div className="space-y-2 lg:col-span-2">
            <Label>추가 요청 사항 (선택)</Label>
            <Textarea
              value={userRequest}
              onChange={(e) => setUserRequest(e.target.value)}
              placeholder="예: 창의적인 아이디어 위주로 제안해줘..."
              className="min-h-[80px]"
            />
          </div>
        </CardContent>

        <CardFooter className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button onClick={handleSubmit}>
            확장하기
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
