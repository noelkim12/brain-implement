import { useState, useCallback } from 'react'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import * as Collapsible from '@radix-ui/react-collapsible'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { useSettingsStore } from '@/stores/settingsStore'
import { FEATURE_LABELS, MINDMAP_PROMPT_META, DEFAULT_MINDMAP_PROMPTS } from '../constants'
import type { FeatureLLMMapping, MindmapPromptKey, LLMPreset } from '@/types'

// 프롬프트 편집이 가능한 기법 목록
const FEATURES_WITH_PROMPTS: (keyof FeatureLLMMapping)[] = ['mindmap']

export function MappingTab() {
  const {
    settings,
    setFeaturePreset,
    setMindmapPrompt,
    getMindmapPrompt,
    resetMindmapPrompt,
    setMindmapOperationPreset,
  } = useSettingsStore()
  const [openFeatures, setOpenFeatures] = useState<Set<string>>(new Set())

  const toggleFeature = useCallback((feature: string) => {
    setOpenFeatures(prev => {
      const next = new Set(prev)
      if (next.has(feature)) {
        next.delete(feature)
      } else {
        next.add(feature)
      }
      return next
    })
  }, [])

  const hasPrompts = (feature: keyof FeatureLLMMapping) =>
    FEATURES_WITH_PROMPTS.includes(feature)

  const featureKeys = Object.keys(FEATURE_LABELS) as (keyof FeatureLLMMapping)[]

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">기법별 LLM 설정</CardTitle>
        <CardDescription className="text-xs">
          각 기법의 프리셋과 프롬프트 템플릿을 설정합니다. 템플릿에서 {'{{변수명}}'} 형식으로 컨텍스트를 삽입할 수 있습니다.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          {featureKeys.map((feature) => (
            <Collapsible.Root
              key={feature}
              open={openFeatures.has(feature)}
              onOpenChange={() => hasPrompts(feature) && toggleFeature(feature)}
            >
              {/* 기법 행: 라벨 + 프리셋 선택 + 확장 토글 */}
              <div className="flex items-center justify-between gap-3 py-1.5">
                <Label className="min-w-[110px] text-sm">{FEATURE_LABELS[feature]}</Label>
                <div className="flex items-center gap-2">
                  {/* 프롬프트가 있는 기법은 하위에서 개별 프리셋 지정하므로 여기선 숨김 */}
                  {!hasPrompts(feature) && (
                    <Select
                      value={settings.featureLLMMapping[feature] || '_none'}
                      onValueChange={(value) => {
                        setFeaturePreset(feature, value === '_none' ? null : value)
                      }}
                    >
                      <SelectTrigger className="w-48 h-8">
                        <SelectValue placeholder="미지정" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="_none">미지정</SelectItem>
                        {settings.presets.map((preset) => (
                          <SelectItem key={preset.id} value={preset.id}>
                            {preset.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {hasPrompts(feature) && (
                    <Collapsible.Trigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-200 ${
                            openFeatures.has(feature) ? 'rotate-180' : ''
                          }`}
                        />
                      </Button>
                    </Collapsible.Trigger>
                  )}
                </div>
              </div>

              {/* 확장 영역: 연산별 프리셋 + 프롬프트 편집 */}
              {hasPrompts(feature) && (
                <Collapsible.Content className="overflow-hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0">
                  <div className="ml-2 pl-3 border-l-2 border-muted mt-1 mb-3 space-y-4">
                    {feature === 'mindmap' && (
                      <MindmapPromptsEditor
                        presets={settings.presets}
                        operationPresets={settings.mindmapOperationPresets}
                        getMindmapPrompt={getMindmapPrompt}
                        setMindmapPrompt={setMindmapPrompt}
                        resetMindmapPrompt={resetMindmapPrompt}
                        setMindmapOperationPreset={setMindmapOperationPreset}
                      />
                    )}
                  </div>
                </Collapsible.Content>
              )}
            </Collapsible.Root>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ============================================================
// MindmapPromptsEditor — 마인드맵 3가지 프롬프트 편집기 (연산별 프리셋 포함)
// ============================================================

interface MindmapPromptsEditorProps {
  presets: LLMPreset[]
  operationPresets: Record<MindmapPromptKey, string | null> | undefined
  getMindmapPrompt: (key: MindmapPromptKey) => string
  setMindmapPrompt: (key: MindmapPromptKey, template: string) => void
  resetMindmapPrompt: (key: MindmapPromptKey) => void
  setMindmapOperationPreset: (key: MindmapPromptKey, presetId: string | null) => void
}

function MindmapPromptsEditor({
  presets,
  operationPresets,
  getMindmapPrompt,
  setMindmapPrompt,
  resetMindmapPrompt,
  setMindmapOperationPreset,
}: MindmapPromptsEditorProps) {
  const promptKeys: MindmapPromptKey[] = ['brainstorm', 'expand', 'mdToMindmap']

  return (
    <>
      {promptKeys.map((key) => {
        const meta = MINDMAP_PROMPT_META[key]
        const currentValue = getMindmapPrompt(key)
        const isDefault = currentValue === DEFAULT_MINDMAP_PROMPTS[key]
        const currentPresetId = operationPresets?.[key] || '_none'

        return (
          <div key={key} className="space-y-2">
            {/* 헤더: 라벨 + 초기화 버튼 */}
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-medium">{meta.label}</Label>
                <p className="text-[11px] text-muted-foreground">{meta.description}</p>
              </div>
              {!isDefault && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => resetMindmapPrompt(key)}
                  title="프롬프트를 기본값으로 초기화"
                >
                  <RotateCcw className="h-3 w-3 mr-1" />
                  초기화
                </Button>
              )}
            </div>

            {/* 연산별 프리셋 선택 */}
            <div className="flex items-center gap-2">
              <Label className="text-[11px] text-muted-foreground whitespace-nowrap">프리셋:</Label>
              <Select
                value={currentPresetId}
                onValueChange={(value) => {
                  setMindmapOperationPreset(key, value === '_none' ? null : value)
                }}
              >
                <SelectTrigger className="h-7 w-44 text-xs">
                  <SelectValue placeholder="미지정" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">미지정</SelectItem>
                  {presets.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* 프롬프트 템플릿 편집 */}
            <Textarea
              value={currentValue}
              onChange={(e) => setMindmapPrompt(key, e.target.value)}
              className="min-h-[120px] text-xs font-mono leading-relaxed resize-y"
              placeholder={DEFAULT_MINDMAP_PROMPTS[key]}
            />

            {/* 사용 가능한 변수 힌트 */}
            <div className="flex flex-wrap gap-1.5">
              {meta.variables.map((v) => (
                <span
                  key={v.name}
                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-muted text-muted-foreground font-mono cursor-help"
                  title={v.description}
                >
                  {`{{${v.name}}}`}
                </span>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}
