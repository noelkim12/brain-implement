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
    params: { presetId: string | null; template: string; userRequest: string }
  ) => {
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

    const prompt = resolveTemplate(params.template, {
      nodeLabel: targetNode.label,
      siblings: siblings.length > 0 ? siblings.map(s => `"${s.label}"`).join(', ') : '없음',
      children: children.length > 0 ? children.map(c => `"${c.label}"`).join(', ') : '없음',
      userRequest: params.userRequest || '',
    })

    toast.info('LLM 노드 확장 요청 중...')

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
