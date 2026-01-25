import { useState, useEffect } from 'react'
import { X, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSettingsStore } from '@/stores/settingsStore'

interface LLMExpandPopupProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (params: { presetId: string | null; template: string; userRequest: string }) => void
  nodeLabel: string
}

export function LLMExpandPopup({ isOpen, onClose, onSubmit, nodeLabel }: LLMExpandPopupProps) {
  const presets = useSettingsStore((s) => s.settings.presets)
  const getMindmapPrompt = useSettingsStore((s) => s.getMindmapPrompt)
  const getMindmapOperationPreset = useSettingsStore((s) => s.getMindmapOperationPreset)

  const [presetId, setPresetId] = useState<string>('default')
  const [template, setTemplate] = useState('')
  const [userRequest, setUserRequest] = useState('')

  // Initialize state when popup opens
  useEffect(() => {
    if (isOpen) {
      // Load default preset for expand operation
      const defaultPreset = getMindmapOperationPreset('expand')
      setPresetId(defaultPreset ? defaultPreset.id : 'default')

      // Load default template
      setTemplate(getMindmapPrompt('expand'))
      
      // Reset user request
      setUserRequest('')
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

  const handleSubmit = () => {
    onSubmit({
      presetId: presetId === 'default' ? null : presetId,
      template,
      userRequest,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in-0">
      <Card className="w-[500px] max-h-[90vh] overflow-y-auto shadow-xl">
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

        <CardContent className="space-y-4">
          <div className="space-y-2">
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

          <div className="space-y-2">
            <Label>프롬프트 템플릿</Label>
            <Textarea
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="min-h-[120px] font-mono text-xs leading-relaxed"
              placeholder="프롬프트 템플릿을 입력하세요..."
            />
            <p className="text-xs text-muted-foreground">
              사용 가능 변수: {'{{nodeLabel}}'}, {'{{siblings}}'}, {'{{children}}'}, {'{{userRequest}}'}
            </p>
          </div>

          <div className="space-y-2">
            <Label>추가 요청 사항 (선택)</Label>
            <Textarea
              value={userRequest}
              onChange={(e) => setUserRequest(e.target.value)}
              placeholder="예: 창의적인 아이디어 위주로 제안해줘, 3개만 생성해줘..."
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
