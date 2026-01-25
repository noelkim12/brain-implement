import { useState } from 'react'
import { PlusIcon, TrashIcon, PencilIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSettingsStore } from '@/stores/settingsStore'
import { PROVIDER_INFO, ALL_PROVIDERS, MODEL_DEFAULT_PARAMS } from '../constants'
import { ParamFields } from './ParamFields'
import type { LLMProvider, LLMParams, LLMPreset } from '@/types'

export function PresetsTab() {
  const { settings, addPreset, updatePreset, removePreset } = useSettingsStore()

  // Build registered providers list: API key providers + OAuth account providers
  const registeredProviders: LLMProvider[] = (() => {
    const providers = new Set<LLMProvider>(settings.providers.map(p => p.provider))
    // Add anthropic if OAuth account exists
    if (settings.anthropicOAuthAccount) {
      providers.add('anthropic')
    }
    // Add antigravity if any accounts exist
    if (settings.antigravityAccounts.length > 0) {
      providers.add('antigravity')
    }
    // Add codex if any accounts exist
    if (settings.codexAccounts.length > 0) {
      providers.add('codex')
    }
    return Array.from(providers)
  })()

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">LLM 프리셋</CardTitle>
        <CardDescription className="text-xs">
          모델 + 생성 파라미터 조합을 정의합니다. 기법별로 원하는 프리셋을 지정할 수 있습니다.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {settings.presets.length > 0 && (
          <div className="space-y-2">
            {settings.presets.map((preset) => (
              <PresetRow
                key={preset.id}
                preset={preset}
                onUpdate={(updates) => {
                  updatePreset(preset.id, updates)
                  toast.success('프리셋 업데이트됨')
                }}
                onRemove={() => {
                  removePreset(preset.id)
                  toast.success('프리셋 삭제됨')
                }}
              />
            ))}
          </div>
        )}

        <AddPresetForm
          registeredProviders={registeredProviders}
          onAdd={(data) => {
            addPreset(data)
            toast.success(`프리셋 "${data.name}" 생성됨`)
          }}
        />
      </CardContent>
    </Card>
  )
}

// ────────────────────────────────────────────────────────────

function PresetRow({
  preset,
  onUpdate,
  onRemove,
}: {
  preset: LLMPreset
  onUpdate: (updates: Partial<Omit<LLMPreset, 'id' | 'createdAt'>>) => void
  onRemove: () => void
}) {
  const [isEditing, setIsEditing] = useState(false)
  const info = PROVIDER_INFO[preset.provider]

  if (isEditing) {
    return (
      <PresetEditForm
        preset={preset}
        onSave={(updates) => {
          onUpdate(updates)
          setIsEditing(false)
        }}
        onCancel={() => setIsEditing(false)}
      />
    )
  }

  const paramSummary = Object.entries(preset.params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ')

  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{preset.name}</span>
          <span className="text-xs text-muted-foreground">
            {info.label} / {preset.model}
          </span>
        </div>
        {paramSummary && (
          <p className="text-xs text-muted-foreground mt-0.5 truncate">{paramSummary}</p>
        )}
      </div>
      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setIsEditing(true)}>
        <PencilIcon className="size-3.5" />
      </Button>
      <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive" onClick={onRemove}>
        <TrashIcon className="size-3.5" />
      </Button>
    </div>
  )
}

function PresetEditForm({
  preset,
  onSave,
  onCancel,
}: {
  preset: LLMPreset
  onSave: (updates: Partial<Omit<LLMPreset, 'id' | 'createdAt'>>) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(preset.name)
  const [provider, setProvider] = useState<LLMProvider>(preset.provider)
  const [model, setModel] = useState(preset.model)
  const [params, setParams] = useState<Record<string, number | undefined>>(
    preset.params as Record<string, number | undefined>
  )

  const handleSave = () => {
    if (!name.trim()) {
      toast.error('프리셋 이름을 입력해주세요')
      return
    }
    const cleanParams: Record<string, number> = {}
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) cleanParams[k] = v
    }
    onSave({ name: name.trim(), provider, model, params: cleanParams as unknown as LLMParams })
  }

  return (
    <div className="rounded-lg border p-3 space-y-3 bg-muted/30">
      <div className="flex items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="프리셋 이름"
          className="flex-1 h-8 text-sm"
        />
        <Select value={provider} onValueChange={(v) => {
          const newProvider = v as LLMProvider
          const newModel = PROVIDER_INFO[newProvider].models[0]
          setProvider(newProvider)
          setModel(newModel)
          setParams(MODEL_DEFAULT_PARAMS[newModel] || {})
        }}>
          <SelectTrigger className="w-40 h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ALL_PROVIDERS.map((p) => (
              <SelectItem key={p} value={p}>{PROVIDER_INFO[p].label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={model} onValueChange={(m) => {
          setModel(m)
          setParams(MODEL_DEFAULT_PARAMS[m] || {})
        }}>
          <SelectTrigger className="w-48 h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROVIDER_INFO[provider].models.map((m) => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ParamFields provider={provider} params={params} onChange={setParams} />

      <div className="flex items-center gap-2 justify-end">
        <Button variant="ghost" size="sm" onClick={onCancel}>취소</Button>
        <Button size="sm" onClick={handleSave}>저장</Button>
      </div>
    </div>
  )
}

function AddPresetForm({
  registeredProviders,
  onAdd,
}: {
  registeredProviders: LLMProvider[]
  onAdd: (data: Omit<LLMPreset, 'id' | 'createdAt'>) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [name, setName] = useState('')
  const [provider, setProvider] = useState<LLMProvider | ''>('')
  const [model, setModel] = useState('')
  const [params, setParams] = useState<Record<string, number | undefined>>({})

  if (!isOpen) {
    return (
      <>
        <Separator />
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => setIsOpen(true)}
          disabled={registeredProviders.length === 0}
        >
          <PlusIcon className="size-4 mr-1" />
          프리셋 추가
        </Button>
        {registeredProviders.length === 0 && (
          <p className="text-xs text-muted-foreground text-center">
            먼저 API Key를 등록해주세요
          </p>
        )}
      </>
    )
  }

  const handleAdd = () => {
    if (!name.trim()) {
      toast.error('프리셋 이름을 입력해주세요')
      return
    }
    if (!provider) {
      toast.error('Provider를 선택해주세요')
      return
    }

    const cleanParams: Record<string, number> = {}
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) cleanParams[k] = v
    }

    onAdd({
      name: name.trim(),
      provider,
      model: model || PROVIDER_INFO[provider].models[0],
      params: cleanParams as unknown as LLMParams,
    })

    setName('')
    setProvider('')
    setModel('')
    setParams({})
    setIsOpen(false)
  }

  const handleCancel = () => {
    setIsOpen(false)
    setName('')
    setProvider('')
    setModel('')
    setParams({})
  }

  return (
    <>
      <Separator />
      <div className="space-y-3 rounded-lg border p-3 bg-muted/30">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="프리셋 이름 (예: Gemini-Creative)"
          className="h-8 text-sm"
        />

        <div className="flex items-center gap-2">
          <Select value={provider} onValueChange={(v) => {
            const newProvider = v as LLMProvider
            const newModel = PROVIDER_INFO[newProvider].models[0]
            setProvider(newProvider)
            setModel(newModel)
            setParams(MODEL_DEFAULT_PARAMS[newModel] || {})
          }}>
            <SelectTrigger className="w-44 h-8">
              <SelectValue placeholder="Provider 선택" />
            </SelectTrigger>
            <SelectContent>
              {registeredProviders.map((p) => (
                <SelectItem key={p} value={p}>{PROVIDER_INFO[p].label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {provider && (
            <Select value={model || PROVIDER_INFO[provider].models[0]} onValueChange={(m) => {
              setModel(m)
              setParams(MODEL_DEFAULT_PARAMS[m] || {})
            }}>
              <SelectTrigger className="w-52 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDER_INFO[provider].models.map((m) => (
                  <SelectItem key={m} value={m}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {provider && <ParamFields provider={provider} params={params} onChange={setParams} />}

        <div className="flex items-center gap-2 justify-end">
          <Button variant="ghost" size="sm" onClick={handleCancel}>취소</Button>
          <Button size="sm" onClick={handleAdd}>
            <PlusIcon className="size-4 mr-1" />
            생성
          </Button>
        </div>
      </div>
    </>
  )
}
