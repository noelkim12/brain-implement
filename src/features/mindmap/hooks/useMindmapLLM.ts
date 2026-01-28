import { useCallback } from 'react'
import { useLLMRequest } from '@/hooks/useLLMRequest'
import { useMindmapStore } from '@/stores/mindmapStore'
import { useNoteStore } from '@/stores/noteStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { toast } from 'sonner'

// ============================================================
// useMindmapLLM — 마인드맵 노드 LLM 확장, 브레인스토밍, MD→MindMap
// ============================================================

interface ExpandResult {
  nodes: Array<{ label: string }>
}

interface BrainstormResult {
  root: { label: string }
  branches: Array<{
    label: string
    children?: Array<{ label: string }>
  }>
}

/** 템플릿 변수 치환: {{varName}} → 실제 값 */
function resolveTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return variables[key] ?? ''
  })
}

export function useMindmapLLM() {
  const { sendChat } = useLLMRequest()
  const { nodes, edges, addNode, addEdge } = useMindmapStore()
  const { addNote } = useNoteStore()
  const { currentSessionId } = useSessionStore()
  const getMindmapPrompt = useSettingsStore(s => s.getMindmapPrompt)
  const mindmapOperationPresets = useSettingsStore(s => s.settings.mindmapOperationPresets)

  /**
   * 주제를 기반으로 전체 마인드맵을 LLM으로 생성 (브레인스토밍)
   */
  const brainstormMindmap = useCallback(async (topic: string) => {
    if (!currentSessionId) return

    const template = getMindmapPrompt('brainstorm')
    const prompt = resolveTemplate(template, { topic })

    toast.info('LLM 브레인스토밍 요청 중...')

    await sendChat({
      sessionId: currentSessionId,
      prompt,
      presetId: mindmapOperationPresets?.brainstorm || undefined,
      feature: 'mindmap',
      onComplete: async (response) => {
        try {
          const cleaned = response
            .replace(/```json\s*/g, '')
            .replace(/```\s*/g, '')
            .trim()
          const result: BrainstormResult = JSON.parse(cleaned)

          if (!result.root || !result.branches) {
            throw new Error('유효하지 않은 응답 형식')
          }

          // Root 노드 생성
          const rootNode = await addNode({
            sessionId: currentSessionId,
            label: result.root.label,
            positionX: 400,
            positionY: 300,
            type: 'root',
            parentNodeId: null,
          })

          // 가지 노드들을 방사형으로 배치
          const branchAngleStep = (2 * Math.PI) / result.branches.length
          const branchRadius = 250

          for (let i = 0; i < result.branches.length; i++) {
            const branch = result.branches[i]
            const angle = branchAngleStep * i - Math.PI / 2
            const bx = 400 + branchRadius * Math.cos(angle)
            const by = 300 + branchRadius * Math.sin(angle)

            const branchNode = await addNode({
              sessionId: currentSessionId,
              label: branch.label,
              positionX: bx,
              positionY: by,
              type: 'idea',
              parentNodeId: rootNode.nodeId,
            })

            await addEdge({
              sessionId: currentSessionId,
              sourceNodeId: rootNode.nodeId,
              targetNodeId: branchNode.nodeId,
            })

            // 하위 노드 배치
            if (branch.children && branch.children.length > 0) {
              const childAngleStep = (Math.PI * 0.8) / Math.max(branch.children.length - 1, 1)
              const childRadius = 150
              const baseAngle = angle - (Math.PI * 0.4)

              for (let j = 0; j < branch.children.length; j++) {
                const child = branch.children[j]
                const cAngle = baseAngle + childAngleStep * j
                const cx = bx + childRadius * Math.cos(cAngle)
                const cy = by + childRadius * Math.sin(cAngle)

                const childNode = await addNode({
                  sessionId: currentSessionId,
                  label: child.label,
                  positionX: cx,
                  positionY: cy,
                  type: 'idea',
                  parentNodeId: branchNode.nodeId,
                })

                await addEdge({
                  sessionId: currentSessionId,
                  sourceNodeId: branchNode.nodeId,
                  targetNodeId: childNode.nodeId,
                })
              }
            }
          }

          const totalNodes = 1 + result.branches.length +
            result.branches.reduce((sum, b) => sum + (b.children?.length ?? 0), 0)
          toast.success(`브레인스토밍 완료: ${totalNodes}개 노드가 생성되었습니다.`)
        } catch (error) {
          toast.error('LLM 응답을 파싱할 수 없습니다.')
          console.error('LLM brainstorm parse error:', error, response)
        }
      },
      onError: (error) => {
        toast.error(`브레인스토밍 실패: ${error}`)
      },
    })
  }, [currentSessionId, addNode, addEdge, sendChat, getMindmapPrompt, mindmapOperationPresets])

  /**
   * 선택된 노드를 기반으로 하위 아이디어 노드를 확장 (기본 설정 사용)
   */
  const expandNode = useCallback(async (nodeId: string) => {
    if (!currentSessionId) return

    const targetNode = nodes.find(n => n.nodeId === nodeId)
    if (!targetNode) return

    // 현재 노드의 부모-자식 맥락 수집
    const siblings = nodes.filter(n =>
      edges.some(e => e.sourceNodeId === targetNode.parentNodeId && e.targetNodeId === n.nodeId)
    )
    const children = nodes.filter(n =>
      edges.some(e => e.sourceNodeId === nodeId && e.targetNodeId === n.nodeId)
    )

    const template = getMindmapPrompt('expand')
    const prompt = resolveTemplate(template, {
      nodeLabel: targetNode.label,
      siblings: siblings.length > 0 ? siblings.map(s => `"${s.label}"`).join(', ') : '없음',
      children: children.length > 0 ? children.map(c => `"${c.label}"`).join(', ') : '없음',
    })

    toast.info('LLM 노드 확장 요청 중...')

    await sendChat({
      sessionId: currentSessionId,
      prompt,
      presetId: mindmapOperationPresets?.expand || undefined,
      feature: 'mindmap',
      onComplete: async (response) => {
        try {
          const cleaned = response
            .replace(/```json\s*/g, '')
            .replace(/```\s*/g, '')
            .trim()
          const result: ExpandResult = JSON.parse(cleaned)

          if (!result.nodes || !Array.isArray(result.nodes)) {
            throw new Error('유효하지 않은 응답 형식')
          }

          // 새 노드들을 방사형으로 배치
          const angleStep = (2 * Math.PI) / result.nodes.length
          const radius = 180

          for (let i = 0; i < result.nodes.length; i++) {
            const angle = angleStep * i - Math.PI / 2
            const posX = targetNode.positionX + radius * Math.cos(angle)
            const posY = targetNode.positionY + radius + radius * Math.sin(angle)

            const newNode = await addNode({
              sessionId: currentSessionId,
              label: result.nodes[i].label,
              positionX: posX,
              positionY: posY,
              type: 'idea',
              parentNodeId: nodeId,
            })

            await addEdge({
              sessionId: currentSessionId,
              sourceNodeId: nodeId,
              targetNodeId: newNode.nodeId,
            })
          }

          toast.success(`${result.nodes.length}개의 아이디어가 추가되었습니다.`)
        } catch (error) {
          toast.error('LLM 응답을 파싱할 수 없습니다.')
          console.error('LLM expand parse error:', error, response)
        }
      },
      onError: (error) => {
        toast.error(`LLM 요청 실패: ${error}`)
      },
    })
  }, [currentSessionId, nodes, edges, addNode, addEdge, sendChat, getMindmapPrompt, mindmapOperationPresets])

  /**
   * 사용자 지정 파라미터로 노드 확장 (팝업에서 호출)
   */
  const expandNodeWithParams = useCallback(async (
    nodeId: string,
    params: {
      presetId: string | null
      template: string
      userRequest: string
      includeNotes: boolean
      includeSiblings: boolean
      parentDepth: number
      nodeCount: number
    }
  ) => {
    if (!currentSessionId) return

    const targetNode = nodes.find(n => n.nodeId === nodeId)
    if (!targetNode) return

    // 현재 노드의 부모-자식 맥락 수집
    const siblings = params.includeSiblings
      ? nodes.filter(n =>
        edges.some(e => e.sourceNodeId === targetNode.parentNodeId && e.targetNodeId === n.nodeId)
      )
      : []
    const children = nodes.filter(n =>
      edges.some(e => e.sourceNodeId === nodeId && e.targetNodeId === n.nodeId)
    )

    // 부모 체인 수집 (최대 parentDepth)
    let parentsText = ''
    if (params.parentDepth > 0) {
      const nodeMap = new Map(nodes.map((node) => [node.nodeId, node]))
      const labels: string[] = []
      let currentId = targetNode.parentNodeId
      let remaining = params.parentDepth
      while (currentId && remaining > 0) {
        const parent = nodeMap.get(currentId)
        if (!parent) break
        labels.push(parent.label)
        currentId = parent.parentNodeId ?? null
        remaining -= 1
      }
      parentsText = labels.length > 0 ? labels.reverse().map(l => `"${l}"`).join(' - ') : '없음'
    } else {
      parentsText = '미포함'
    }

    // 노트 수집 (includeNotes가 true인 경우)
    let notesText = ''
    if (params.includeNotes) {
      const nodeNotes = useNoteStore.getState().getNodeNotes(nodeId)
      if (nodeNotes.length > 0) {
        notesText = `노드 노트:\n${nodeNotes.map(n => `- ${n.content}`).join('\n')}`
      }
    }

    const prompt = resolveTemplate(params.template, {
      nodeLabel: targetNode.label,
      parents: parentsText,
      siblings: params.includeSiblings
        ? (siblings.length > 0 ? siblings.map(s => `"${s.label}"`).join(', ') : '없음')
        : '미포함',
      children: children.length > 0 ? children.map(c => `"${c.label}"`).join(', ') : '없음',
      notes: notesText,
      nodeCount: String(params.nodeCount),
      userRequest: params.userRequest || '',
    })

    toast.info('LLM 노드 확장 요청 중...')

    // 루트 노드 찾기 (스마트 포지셔닝용)
    const rootNode = nodes.find(n => n.type === 'root')
    const isTargetRoot = targetNode.type === 'root'

    await sendChat({
      sessionId: currentSessionId,
      prompt,
      presetId: params.presetId || undefined,
      feature: 'mindmap',
      onComplete: async (response) => {
        try {
          const cleaned = response
            .replace(/```json\s*/g, '')
            .replace(/```\s*/g, '')
            .trim()
          const result: ExpandResult = JSON.parse(cleaned)

          if (!result.nodes || !Array.isArray(result.nodes)) {
            throw new Error('유효하지 않은 응답 형식')
          }

          const radius = 180
          const nodePositions: Array<{ x: number; y: number }> = []

          if (isTargetRoot) {
            // 메인 노드에서 확장: 4방향에 균등 분배
            // 각 분면(상/하/좌/우)에 노드를 나눠서 배치
            const directions = [
              { baseAngle: -Math.PI / 2, name: 'top' },    // 상단 (-90도)
              { baseAngle: 0, name: 'right' },              // 우측 (0도)
              { baseAngle: Math.PI / 2, name: 'bottom' },   // 하단 (90도)
              { baseAngle: Math.PI, name: 'left' },         // 좌측 (180도)
            ]
            
            const arcSpread = Math.PI / 4 // 각 방향에서 45도 범위 내에 배치

            for (let i = 0; i < result.nodes.length; i++) {
              const directionIndex = i % 4
              const positionInDirection = Math.floor(i / 4)
              const direction = directions[directionIndex]
              
              // 같은 방향에 여러 노드가 있을 경우 부채꼴로 분산
              const totalInThisDirection = Math.ceil((result.nodes.length - directionIndex) / 4)
              let angleOffset = 0
              if (totalInThisDirection > 1) {
                const spreadStep = arcSpread / (totalInThisDirection - 1)
                angleOffset = -arcSpread / 2 + spreadStep * positionInDirection
              }
              
              const angle = direction.baseAngle + angleOffset
              const posX = targetNode.positionX + radius * Math.cos(angle)
              const posY = targetNode.positionY + radius * Math.sin(angle)
              
              nodePositions.push({ x: posX, y: posY })
            }
          } else if (rootNode) {
            // 자식 노드에서 확장: 루트 기준 방향으로 배치
            const dx = targetNode.positionX - rootNode.positionX
            const dy = targetNode.positionY - rootNode.positionY
            
            // 메인 방향 각도 계산 (루트에서 타겟 방향)
            const baseAngle = Math.atan2(dy, dx)
            
            // 부채꼴로 배치 (기본 방향을 중심으로 ±60도 범위)
            const arcSpread = Math.PI / 3 // 60도
            const angleStep = result.nodes.length > 1 
              ? (arcSpread * 2) / (result.nodes.length - 1) 
              : 0

            for (let i = 0; i < result.nodes.length; i++) {
              const angle = baseAngle - arcSpread + angleStep * i
              const posX = targetNode.positionX + radius * Math.cos(angle)
              const posY = targetNode.positionY + radius * Math.sin(angle)
              
              nodePositions.push({ x: posX, y: posY })
            }
          } else {
            // 루트 노드가 없는 경우 기존 방사형 배치 (fallback)
            const angleStep = (2 * Math.PI) / result.nodes.length
            for (let i = 0; i < result.nodes.length; i++) {
              const angle = angleStep * i - Math.PI / 2
              const posX = targetNode.positionX + radius * Math.cos(angle)
              const posY = targetNode.positionY + radius * Math.sin(angle)
              
              nodePositions.push({ x: posX, y: posY })
            }
          }

          // 노드 생성
          for (let i = 0; i < result.nodes.length; i++) {
            const newNode = await addNode({
              sessionId: currentSessionId,
              label: result.nodes[i].label,
              positionX: nodePositions[i].x,
              positionY: nodePositions[i].y,
              type: 'idea',
              parentNodeId: nodeId,
            })

            await addEdge({
              sessionId: currentSessionId,
              sourceNodeId: nodeId,
              targetNodeId: newNode.nodeId,
            })
          }

          toast.success(`${result.nodes.length}개의 아이디어가 추가되었습니다.`)
        } catch (error) {
          toast.error('LLM 응답을 파싱할 수 없습니다.')
          console.error('LLM expand parse error:', error, response)
        }
      },
      onError: (error) => {
        toast.error(`LLM 요청 실패: ${error}`)
      },
    })
  }, [currentSessionId, nodes, edges, addNode, addEdge, sendChat])

  /**
   * 마크다운 텍스트를 마인드맵으로 변환
   */
  const convertMdToMindmap = useCallback(async (markdownContent: string) => {
    if (!currentSessionId) return

    const template = getMindmapPrompt('mdToMindmap')
    const prompt = resolveTemplate(template, { markdownContent })

    toast.info('MD → MindMap 변환 요청 중...')

    await sendChat({
      sessionId: currentSessionId,
      prompt,
      presetId: mindmapOperationPresets?.mdToMindmap || undefined,
      feature: 'mindmap',
      onComplete: async (response) => {
        try {
          const cleaned = response
            .replace(/```json\s*/g, '')
            .replace(/```\s*/g, '')
            .trim()
          const result: BrainstormResult = JSON.parse(cleaned)

          if (!result.root || !result.branches) {
            throw new Error('유효하지 않은 응답 형식')
          }

          // Root 노드 생성
          const rootNode = await addNode({
            sessionId: currentSessionId,
            label: result.root.label,
            positionX: 400,
            positionY: 300,
            type: 'root',
            parentNodeId: null,
          })

          // 가지 노드들 배치
          const branchAngleStep = (2 * Math.PI) / result.branches.length
          const branchRadius = 250

          for (let i = 0; i < result.branches.length; i++) {
            const branch = result.branches[i]
            const angle = branchAngleStep * i - Math.PI / 2
            const bx = 400 + branchRadius * Math.cos(angle)
            const by = 300 + branchRadius * Math.sin(angle)

            const branchNode = await addNode({
              sessionId: currentSessionId,
              label: branch.label,
              positionX: bx,
              positionY: by,
              type: 'idea',
              parentNodeId: rootNode.nodeId,
            })

            await addEdge({
              sessionId: currentSessionId,
              sourceNodeId: rootNode.nodeId,
              targetNodeId: branchNode.nodeId,
            })

            if (branch.children && branch.children.length > 0) {
              const childAngleStep = (Math.PI * 0.8) / Math.max(branch.children.length - 1, 1)
              const childRadius = 150
              const baseAngle = angle - (Math.PI * 0.4)

              for (let j = 0; j < branch.children.length; j++) {
                const child = branch.children[j]
                const cAngle = baseAngle + childAngleStep * j
                const cx = bx + childRadius * Math.cos(cAngle)
                const cy = by + childRadius * Math.sin(cAngle)

                const childNode = await addNode({
                  sessionId: currentSessionId,
                  label: child.label,
                  positionX: cx,
                  positionY: cy,
                  type: 'idea',
                  parentNodeId: branchNode.nodeId,
                })

                await addEdge({
                  sessionId: currentSessionId,
                  sourceNodeId: branchNode.nodeId,
                  targetNodeId: childNode.nodeId,
                })
              }
            }
          }

          const totalNodes = 1 + result.branches.length +
            result.branches.reduce((sum, b) => sum + (b.children?.length ?? 0), 0)
          toast.success(`MD 변환 완료: ${totalNodes}개 노드가 생성되었습니다.`)
        } catch (error) {
          toast.error('LLM 응답을 파싱할 수 없습니다.')
          console.error('LLM mdToMindmap parse error:', error, response)
        }
      },
      onError: (error) => {
        toast.error(`MD 변환 실패: ${error}`)
      },
    })
  }, [currentSessionId, addNode, addEdge, sendChat, getMindmapPrompt, mindmapOperationPresets])

  /**
   * 선택된 노드에 대한 노트를 자동 생성
   */
  const generateNote = useCallback(async (nodeId: string) => {
    if (!currentSessionId) return

    const targetNode = nodes.find(n => n.nodeId === nodeId)
    if (!targetNode) return

    // 맥락: 부모 → 현재 → 자식 경로
    const parentEdge = edges.find(e => e.targetNodeId === nodeId)
    const parentNode = parentEdge ? nodes.find(n => n.nodeId === parentEdge.sourceNodeId) : null
    const children = nodes.filter(n =>
      edges.some(e => e.sourceNodeId === nodeId && e.targetNodeId === n.nodeId)
    )

    const contextLines = [
      parentNode ? `상위 주제: "${parentNode.label}"` : '',
      `현재 노드: "${targetNode.label}"`,
      children.length > 0 ? `하위 노드: ${children.map(c => `"${c.label}"`).join(', ')}` : '',
    ].filter(Boolean).join('\n')

    const prompt = `당신은 아이디어 정리 도우미입니다. 다음 마인드맵 노드에 대한 상세 노트를 작성해주세요.

${contextLines}

"${targetNode.label}"에 대해 2~4문장으로 구체적인 설명, 가능한 접근법, 또는 고려사항을 작성해주세요.
마크다운 형식 없이, 순수한 텍스트로만 응답해주세요.`

    toast.info('LLM 노트 생성 요청 중...')

    await sendChat({
      sessionId: currentSessionId,
      prompt,
      feature: 'mindmap',
      onComplete: async (response) => {
        const content = response.trim()
        if (content) {
          await addNote({
            nodeId,
            sessionId: currentSessionId,
            content,
          })
          toast.success('노트가 자동 생성되었습니다.')
        }
      },
      onError: (error) => {
        toast.error(`노트 생성 실패: ${error}`)
      },
    })
  }, [currentSessionId, nodes, edges, addNote, sendChat])

  return {
    brainstormMindmap,
    expandNode,
    expandNodeWithParams,
    convertMdToMindmap,
    generateNote,
  }
}
