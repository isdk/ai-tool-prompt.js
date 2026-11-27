import { AIChatMessageParam, AIModelNameRules } from "@isdk/ai-tool"

export const AIPromptTypes = [
  /**
   * the system prompt template for the model
   */
  'system',
  /**
   * the tool prompt template for the model
   */
  'tool',
  /**
   * the character(Role play) prompt template for the model
   */
  'char',
] as const
export type  AIPromptType = (typeof AIPromptTypes[number]) & string

export const AIContentTypes = ['template', 'script'] as const
export type  AIContentType = (typeof AIContentTypes[number]) & string

export const SignatureKey = '签'
export const CreationKey = '创'
export const PersonKey = '者'
export const TimeKey = '时'
export const ValueKey = '值'
export const DescriptionKey = '述'

export interface ActivityRecord {
  [PersonKey]: string
  [TimeKey]: Date|string
}

export interface Signatures {
  [userId: string]: string;
}

export interface AIPromptThinkProfile {
  mode: 'last'|'first'|'deep'
  thinkTag?: string|[string,string]
  answerTag?: string|[string,string]
}

export interface AISupportObjectItem {
  name?: string
  id?: string
  _id?: string
  [id: string]: any
}

export interface AISupportObject {
  [id: string]: AISupportObjectItem|boolean
}

export type AISupportItem = string|AISupportObject|AISupportObjectItem

/**
 * The engine that renders a template the way the model is answered by: the jinja engine of `llama.cpp`.
 *
 * A prompt leaves `templateEngine` unwritten when its own template engine renders the template, which is the
 * case every prompt was until an engine of a model could be asked. Only the exception is written, so an entry
 * that names an engine says out loud that it is not rendered the way it always was.
 */
export const LlamaCppTemplateEngine = 'llama-cpp' as const

/**
 * Who calls the tools of a request, and who reads the call out of the answer.
 *
 * `model`: the template of a model writes the tools into the prompt, and the runtime of that model reads the
 * call back. That runtime holds the grammar its own template asks for, so there is no room in it for a grammar
 * of a caller.
 * `prompt`: this package writes the tools into the prompt, with the template of a prompt file, and reads the
 * call back itself, with a grammar built from the tools to hold an answer to one.
 *
 * Said by nothing, a call is decided by what the runtime of it is able to do.
 */
export type AIToolMode = 'model' | 'prompt'

export type AIDefaultPrompt = Record<string, string> | {
  system?: string, ai?: string, human?: string,
  bot_token?: string, eot_token?: string, end_of_turn?: string, begin_of_turn?: string,
  template?: string,
  messages?: AIChatMessageParam[],
  extends?: string,
}

export interface AIPromptSettings {
  _id?: string
  id?:string
  template: string
  supports?: AISupportItem[]|AISupportObject
  type: AIPromptType
  contentType?: AIContentType
  description?: string
  modelPattern?: {[ver: string]: AIModelNameRules} | AIModelNameRules
  modelSize?: string|number
  excludeModels?: AIModelNameRules
  // the language `template` is written in: 'jinja' (the default), 'env', 'golang', 'fstring'
  templateFormat?: string
  // who renders `template`; only the exception is written, and the exception is the engine of the model
  // (`llama.cpp`), which renders the template a model file stores and can also render the one of a prompt
  templateEngine?: typeof LlamaCppTemplateEngine
  // who calls the tools of a request; a prompt that says nothing claims nothing, and the runtime of a call
  // decides between them by what it is able to do
  toolMode?: AIToolMode
  // the default prompt tempalte data if any
  prompt?: AIDefaultPrompt
  version?: {[ver: string]: AIDefaultPrompt}
  // the default LLM parameters
  parameters?: Record<string, any>
  extends?: string
  // the priority of the prompt template, the higher the priority(value), the earlier it will be used
  // the low priority less than 0 indicates that if there are built-in template in the model, it will be used first.
  priority?: number
  input?: Record<string, string>[]
  output?: any
  tag?: string[]
  shouldThink?: AIPromptThinkProfile
  [CreationKey]?: ActivityRecord
  [SignatureKey]?: string|Signatures
}

export const AIPromptSchema = {
  _id: {type: 'string', required: true},
  template: {type: 'string', required: true},
  type: {type: 'string', required: true},
  contentType: {type: 'string'},
  description: {type: 'string'},
  modelPattern: {type: 'any'},
  templateFormat: {type: 'string'},
  templateEngine: {type: 'string'},
  toolMode: {type: 'string'},
  prompt: {type: 'any'},
  version: {type: 'any'},
  parameters: {type: 'any'},
  extends: {type: 'string'},
  priority: {type: 'number'},
  input: {type: 'array'},
  output: {type: 'any'},
  tag: {type: 'array'},
  [CreationKey]: {type: 'object'},
  [SignatureKey]: {type: ['string', 'object']},
}
