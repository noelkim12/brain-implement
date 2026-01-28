// ============================================================
// Brain Implement - Core Type Definitions
// ============================================================

// --- Identifiers ---
export type SessionId = string
export type NodeId = string
export type EdgeId = string
export type NoteId = string
export type LLMResponseId = string

// --- Session ---
export interface Session {
  id?: number // auto-increment
  sessionId: SessionId
  name: string
  createdAt: number // timestamp
  updatedAt: number
}

// --- Mindmap Node ---
export interface MindmapNode {
  id?: number
  nodeId: NodeId
  sessionId: SessionId
  label: string
  // React Flow position
  positionX: number
  positionY: number
  width?: number
  height?: number
  // Optional metadata
  type?: MindmapNodeType
  parentNodeId?: NodeId | null
  // Group box specific
  color?: string // 그룹 박스 배경색
  createdAt: number
  updatedAt: number
}

export type MindmapNodeType = 'default' | 'root' | 'idea' | 'scamper' | 'fiveWhys' | 'freewriting' | 'group'

// --- Mindmap Edge ---
export interface MindmapEdge {
  id?: number
  edgeId: EdgeId
  sessionId: SessionId
  sourceNodeId: NodeId
  targetNodeId: NodeId
  label?: string
  type?: MindmapEdgeType
  createdAt: number
}

export type MindmapEdgeType = 'default' | 'smoothstep' | 'bezier'

// --- Note ---
export interface Note {
  id?: number
  noteId: NoteId
  nodeId: NodeId
  sessionId: SessionId
  content: string
  createdAt: number
  updatedAt: number
}

// --- Antigravity Account ---
export interface AntigravityAccount {
  email: string
  refreshToken: string  // packed format: refreshToken|projectId
  projectId: string
  addedAt: number
  lastUsed: number
}

// --- Codex Account (OpenAI OAuth) ---
export interface CodexAccount {
  accountId: string       // chatgpt_account_id from JWT
  accessToken: string
  refreshToken: string
  expiresAt: number       // timestamp (ms)
  addedAt: number
  lastUsed: number
}

// --- Anthropic OAuth Account (Claude Pro/Max) ---
export interface AnthropicOAuthAccount {
  accessToken: string
  refreshToken: string
  expiresAt: number       // timestamp (ms)
  addedAt: number
  lastUsed: number
}

// --- LLM ---
export type LLMProvider = 'openai' | 'anthropic' | 'google' | 'vertex' | 'copilot' | 'antigravity' | 'codex'

export type LLMRequestStatus = 'pending' | 'streaming' | 'done' | 'error'

export interface LLMResponse {
  id?: number
  responseId: LLMResponseId
  sessionId: SessionId
  provider: LLMProvider
  model: string
  prompt: string
  response: string
  status: LLMRequestStatus
  tokenUsage?: TokenUsage
  error?: string
  createdAt: number
  completedAt?: number
}

export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

// --- LLM Request (in-memory queue item) ---
export interface LLMRequestItem {
  requestId: string
  sessionId: SessionId
  provider: LLMProvider
  model: string
  prompt: string
  status: LLMRequestStatus
  streamedContent: string
  error?: string
  createdAt: number
  completedAt?: number
}

// --- Settings ---
export type PresetId = string

export interface ProviderConfig {
  provider: LLMProvider
  apiKeys: string[] // 복수 키 지원 (rotation/fallback)
  availableModels: string[]
}

// --- LLM Preset (모델+파라미터 조합) ---
export interface OpenAIParams {
  temperature?: number       // 0~2
  top_p?: number             // 0~1
  max_tokens?: number
  frequency_penalty?: number // -2~2
  presence_penalty?: number  // -2~2
}

export interface AnthropicParams {
  temperature?: number // 0~1
  top_p?: number       // 0~1
  top_k?: number       // integer
  max_tokens?: number
}

export interface GoogleParams {
  temperature?: number       // 0~2
  top_p?: number             // 0~1
  top_k?: number             // integer
  max_output_tokens?: number
}

export interface VertexParams {
  temperature?: number       // 0~2
  top_p?: number             // 0~1
  top_k?: number             // integer
  max_output_tokens?: number
}

export interface CopilotParams {
  temperature?: number       // 0~2
  top_p?: number             // 0~1
  max_tokens?: number
  frequency_penalty?: number // -2~2
  presence_penalty?: number  // -2~2
}

export interface AntigravityParams {
  temperature?: number       // 0~2
  top_p?: number             // 0~1
  top_k?: number             // integer
  max_output_tokens?: number
}

export type LLMParams = OpenAIParams | AnthropicParams | GoogleParams | VertexParams | CopilotParams | AntigravityParams

export interface LLMPreset {
  id: PresetId
  name: string           // 사용자 지정 이름 (e.g., "Gemini3-Temp1.0")
  provider: LLMProvider
  model: string          // 구체적 모델명 (e.g., "gemini-2.5-pro")
  params: LLMParams      // 모델별 생성 파라미터
  createdAt: number
}

export interface FeatureLLMMapping {
  mindmap: PresetId | null
  scamper: PresetId | null
  freewriting: PresetId | null
  fiveWhys: PresetId | null
  reversebrainstorm: PresetId | null
  morphological: PresetId | null
  fiveW1H: PresetId | null
  mandalArt: PresetId | null
  rubberDuck: PresetId | null
  mdToMindmap: PresetId | null
  inlineAssistant: PresetId | null
}

// --- Feature Prompt Templates ---

/** 마인드맵 기법의 LLM 호출 유형 */
export type MindmapPromptKey = 'brainstorm' | 'expand' | 'mdToMindmap'

/** 템플릿 변수 메타 정보 (UI 힌트용) */
export interface PromptVariable {
  name: string       // e.g., "nodeLabel"
  description: string
}

/** 프롬프트 연산 정의 (UI 라벨 + 사용가능 변수) */
export interface PromptOperationMeta {
  key: string
  label: string
  description: string
  variables: PromptVariable[]
}

/** 마인드맵 연산별 프리셋 매핑 */
export type MindmapOperationPresets = Record<MindmapPromptKey, PresetId | null>

/** 기법별 프롬프트 템플릿 저장 구조 */
export interface FeaturePrompts {
  mindmap: Record<MindmapPromptKey, string>
}

// --- OAuth Prefills (assistant message prefill for OAuth providers) ---
export interface OAuthPrefills {
  anthropicOAuth: string
  codexOAuth: string
  antigravityOAuth: string
}

export interface AppSettings {
  providers: ProviderConfig[]
  presets: LLMPreset[]
  featureLLMMapping: FeatureLLMMapping
  featurePrompts: FeaturePrompts
  mindmapOperationPresets: MindmapOperationPresets
  antigravityAccounts: AntigravityAccount[]
  codexAccounts: CodexAccount[]
  anthropicOAuthAccount?: AnthropicOAuthAccount  // Claude Pro/Max OAuth
  oauthPrefills: OAuthPrefills
  theme: 'light' | 'dark' | 'system'
}

// --- Export/Import ---
export interface ExportData {
  version: string
  exportedAt: number
  sessions: Session[]
  nodes: MindmapNode[]
  edges: MindmapEdge[]
  notes: Note[]
  llmResponses: LLMResponse[]
  settings: AppSettings
}
