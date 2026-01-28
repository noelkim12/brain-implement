import type { LLMProvider, FeatureLLMMapping, MindmapPromptKey, PromptOperationMeta, FeaturePrompts } from '@/types'

// ============================================================
// Settings Constants — Provider 메타, 파라미터, 기법 라벨
// ============================================================

/** Provider 메타 정보 */
export const PROVIDER_INFO: Record<LLMProvider, { label: string; placeholder: string; models: string[]; keyType: 'api' | 'json' }> = {
  openai: {
    label: 'OpenAI',
    placeholder: 'sk-...',
    models: ['gpt-5.2', 'gpt-5.1', 'gpt-5-mini', 'gpt-4.1', 'gpt-4o', 'gpt-4o-mini'],
    keyType: 'api',
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    placeholder: 'sk-ant-...',
    models: ['claude-opus-4.5', 'claude-sonnet-4.5', 'claude-sonnet-4', 'claude-haiku-4.5'],
    keyType: 'api',
  },
  google: {
    label: 'Google AI (Gemini)',
    placeholder: 'AIza...',
    models: ['gemini-3-pro-preview', 'gemini-3-flash-preview', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'],
    keyType: 'api',
  },
  vertex: {
    label: 'Vertex AI',
    placeholder: 'Service Account JSON',
    models: ['gemini-3-pro-preview', 'gemini-3-flash-preview', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'],
    keyType: 'json',
  },
  copilot: {
    label: 'GitHub Copilot',
    placeholder: 'ghu_... / ghp_...',
    models: [
      // OpenAI
      'gpt-5.2', 'gpt-5.2-codex', 'gpt-5.1', 'gpt-5.1-codex', 'gpt-5.1-codex-mini', 'gpt-5.1-codex-max',
      'gpt-5-mini', 'gpt-4.1',
      // Anthropic
      'claude-opus-4.5', 'claude-sonnet-4.5', 'claude-sonnet-4', 'claude-haiku-4.5',
      // Google
      'gemini-3-pro-preview', 'gemini-3-flash-preview', 'gemini-2.5-pro',
      // xAI
      'grok-code-fast-1',
    ],
    keyType: 'api',
  },
  antigravity: {
    label: 'Antigravity (Google)',
    placeholder: 'Google OAuth',
    models: [
      // Claude (via Antigravity)
      'claude-opus-4-5', 'claude-sonnet-4-5', 'claude-sonnet-4',
      // Gemini (via Antigravity)
      'gemini-3-pro-preview', 'gemini-3-flash-preview', 'gemini-2.5-pro', 'gemini-2.5-flash',
    ],
    keyType: 'api',
  },
  codex: {
    label: 'OpenAI Codex',
    placeholder: 'OpenAI OAuth',
    models: [
      'gpt-5.2', 'gpt-5.2-codex',
      'gpt-5.1', 'gpt-5.1-codex', 'gpt-5.1-codex-mini', 'gpt-5.1-codex-max',
    ],
    keyType: 'api',
  },
}

/** 모델별 파라미터 정의 */
export interface ParamDef {
  key: string
  label: string
  min: number
  max: number
  step: number
}

export const PROVIDER_PARAMS: Record<LLMProvider, ParamDef[]> = {
  openai: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'max_tokens', label: 'Max Tokens', min: 1, max: 128000, step: 100 },
    { key: 'frequency_penalty', label: 'Frequency Penalty', min: -2, max: 2, step: 0.1 },
    { key: 'presence_penalty', label: 'Presence Penalty', min: -2, max: 2, step: 0.1 },
  ],
  anthropic: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 1, step: 0.05 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'top_k', label: 'Top K', min: 1, max: 500, step: 1 },
    { key: 'max_tokens', label: 'Max Tokens', min: 1, max: 200000, step: 100 },
  ],
  google: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'top_k', label: 'Top K', min: 1, max: 500, step: 1 },
    { key: 'max_output_tokens', label: 'Max Output Tokens', min: 1, max: 65536, step: 100 },
  ],
  vertex: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'top_k', label: 'Top K', min: 1, max: 500, step: 1 },
    { key: 'max_output_tokens', label: 'Max Output Tokens', min: 1, max: 65536, step: 100 },
  ],
  copilot: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'max_tokens', label: 'Max Tokens', min: 1, max: 128000, step: 100 },
    { key: 'frequency_penalty', label: 'Frequency Penalty', min: -2, max: 2, step: 0.1 },
    { key: 'presence_penalty', label: 'Presence Penalty', min: -2, max: 2, step: 0.1 },
  ],
  antigravity: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'top_k', label: 'Top K', min: 1, max: 500, step: 1 },
    { key: 'max_output_tokens', label: 'Max Output Tokens', min: 1, max: 65536, step: 100 },
  ],
  codex: [
    { key: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1 },
    { key: 'top_p', label: 'Top P', min: 0, max: 1, step: 0.05 },
    { key: 'max_output_tokens', label: 'Max Output Tokens', min: 1, max: 128000, step: 100 },
  ],
}

/** 기법 라벨 (MappingTab 표시용 — mdToMindmap은 마인드맵 하위로 이동) */
export const FEATURE_LABELS: Partial<Record<keyof FeatureLLMMapping, string>> = {
  mindmap: '마인드맵',
  scamper: 'SCAMPER',
  freewriting: '프리라이팅',
  fiveWhys: '5 Whys',
  reversebrainstorm: '역발상',
  morphological: '모포로지컬 분석',
  fiveW1H: '5W1H',
  mandalArt: '만다라트',
  rubberDuck: '러버덕',
  inlineAssistant: '인라인 어시스턴트',
}

// ============================================================
// Prompt Template Constants — 기법별 프롬프트 템플릿
// ============================================================

/** 마인드맵 프롬프트 연산 메타 정보 */
export const MINDMAP_PROMPT_META: Record<MindmapPromptKey, PromptOperationMeta> = {
  brainstorm: {
    key: 'brainstorm',
    label: 'LLM 브레인스토밍',
    description: '주제를 입력받아 전체 마인드맵을 생성합니다.',
    variables: [
      { name: 'topic', description: '사용자가 입력한 브레인스토밍 주제' },
    ],
  },
  expand: {
    key: 'expand',
    label: 'LLM으로 확장',
    description: '선택한 노드의 하위 아이디어를 생성합니다.',
    variables: [
      { name: 'nodeLabel', description: '확장 대상 노드의 라벨' },
      { name: 'parents', description: '상위 부모 노드 체인 (최상위부터, 구분자 -)' },
      { name: 'siblings', description: '형제 노드 라벨 목록 (쉼표 구분)' },
      { name: 'children', description: '기존 자식 노드 라벨 목록 (쉼표 구분)' },
      { name: 'notes', description: '노드에 연결된 노트 내용 (선택적)' },
      { name: 'nodeCount', description: '생성할 아이디어 개수' },
      { name: 'userRequest', description: '사용자 추가 요청 사항' },
    ],
  },
  mdToMindmap: {
    key: 'mdToMindmap',
    label: 'MD → MindMap',
    description: '마크다운 텍스트를 마인드맵 구조로 변환합니다.',
    variables: [
      { name: 'markdownContent', description: '변환할 마크다운 텍스트 전체' },
    ],
  },
}

/** 마인드맵 기본 프롬프트 템플릿 */
export const DEFAULT_MINDMAP_PROMPTS: Record<MindmapPromptKey, string> = {
  brainstorm: `당신은 브레인스토밍 도우미입니다. 다음 주제에 대해 마인드맵을 생성해주세요.

주제: "{{topic}}"

중심 주제를 root로, 주요 가지를 3~6개, 각 가지에 하위 아이디어 2~4개를 생성해주세요.

응답 형식 (반드시 이 JSON 형식만 출력):
{"root": {"label": "중심주제"}, "branches": [{"label": "가지1", "children": [{"label": "아이디어1"}, {"label": "아이디어2"}]}, ...]}

JSON만 출력하고, 다른 텍스트는 포함하지 마세요.`,

  expand: `당신은 브레인스토밍 도우미입니다. 다음 마인드맵 노드를 확장해주세요.

현재 노드: "{{nodeLabel}}"
부모 노드: {{parents}}
형제 노드: {{siblings}}
기존 자식 노드: {{children}}
{{notes}}

"{{nodeLabel}}"의 하위 아이디어를 {{nodeCount}}개 생성해주세요.
기존 자식 노드와 중복되지 않는 새로운 관점의 아이디어를 제안해주세요.

응답 형식 (반드시 이 JSON 형식만 출력):
{"nodes": [{"label": "아이디어1"}, {"label": "아이디어2"}, ...]}

JSON만 출력하고, 다른 텍스트는 포함하지 마세요.`,

  mdToMindmap: `당신은 마크다운 구조 분석 도우미입니다. 다음 마크다운 텍스트를 마인드맵 구조로 변환해주세요.

마크다운:
{{markdownContent}}

헤딩(#, ##, ###)을 계층 구조로, 리스트 항목을 하위 노드로 변환해주세요.

응답 형식 (반드시 이 JSON 형식만 출력):
{"root": {"label": "문서 제목"}, "branches": [{"label": "섹션1", "children": [{"label": "항목1"}, {"label": "항목2"}]}, ...]}

JSON만 출력하고, 다른 텍스트는 포함하지 마세요.`,
}

/** 기본 FeaturePrompts */
export const DEFAULT_FEATURE_PROMPTS: FeaturePrompts = {
  mindmap: { ...DEFAULT_MINDMAP_PROMPTS },
}

/** 모델별 기본 파라미터 (프리셋 생성 시 자동 채움) */
export const MODEL_DEFAULT_PARAMS: Record<string, Record<string, number>> = {
  // ── OpenAI (Direct API) ──
  'gpt-5.2':         { temperature: 0.7, top_p: 0.95, max_tokens: 16384 },
  'gpt-5.1':         { temperature: 0.7, top_p: 0.95, max_tokens: 16384 },
  'gpt-5-mini':      { temperature: 0.7, top_p: 0.95, max_tokens: 8192 },
  'gpt-4.1':         { temperature: 0.7, top_p: 0.95, max_tokens: 8192 },
  'gpt-4o':          { temperature: 0.7, top_p: 0.95, max_tokens: 4096 },
  'gpt-4o-mini':     { temperature: 0.7, top_p: 0.95, max_tokens: 4096 },
  // ── OpenAI Codex (Copilot) ──
  'gpt-5.2-codex':       { temperature: 0.4, top_p: 0.9, max_tokens: 16384 },
  'gpt-5.1-codex':       { temperature: 0.4, top_p: 0.9, max_tokens: 16384 },
  'gpt-5.1-codex-mini':  { temperature: 0.4, top_p: 0.9, max_tokens: 8192 },
  'gpt-5.1-codex-max':   { temperature: 0.4, top_p: 0.9, max_tokens: 32768 },
  // ── Anthropic ──
  'claude-opus-4.5':     { temperature: 0.7, top_p: 0.9, top_k: 40, max_tokens: 8192 },
  'claude-sonnet-4.5':   { temperature: 0.7, top_p: 0.9, top_k: 40, max_tokens: 8192 },
  'claude-sonnet-4':     { temperature: 0.7, top_p: 0.9, top_k: 40, max_tokens: 8192 },
  'claude-haiku-4.5':    { temperature: 0.7, top_p: 0.9, top_k: 40, max_tokens: 4096 },
  // ── Google / Vertex ──
  'gemini-3-pro-preview':   { temperature: 0.7, top_p: 0.9, top_k: 40, max_output_tokens: 8192 },
  'gemini-3-flash-preview': { temperature: 0.7, top_p: 0.9, top_k: 40, max_output_tokens: 8192 },
  'gemini-2.5-pro':         { temperature: 0.7, top_p: 0.9, top_k: 40, max_output_tokens: 8192 },
  'gemini-2.5-flash':       { temperature: 0.7, top_p: 0.9, top_k: 40, max_output_tokens: 8192 },
  'gemini-2.0-flash':       { temperature: 0.7, top_p: 0.9, top_k: 40, max_output_tokens: 8192 },
  // ── xAI (Copilot) ──
  'grok-code-fast-1':  { temperature: 0.7, top_p: 0.9, max_tokens: 8192 },
}

/** API Key 방식 Provider 목록 */
export const API_KEY_PROVIDERS: LLMProvider[] = ['openai', 'anthropic', 'google', 'copilot']

/** 모든 Provider 목록 */
export const ALL_PROVIDERS: LLMProvider[] = ['openai', 'anthropic', 'google', 'vertex', 'copilot', 'antigravity', 'codex']
