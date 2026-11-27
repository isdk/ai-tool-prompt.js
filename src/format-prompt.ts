import { cloneDeep, defaultsDeep, omit, omitBy } from 'lodash-es'
import { AIChatMessageParam, defaultsWithConcat, PromptTemplate, StringTemplateFinalValue } from '@isdk/ai-tool'

import { AIPromptSettings, AISupportItem, AISupportObject } from "./prompt-settings"
import { AIPromptResult } from './prompt'
import { getValueExtends } from './getValueExtends'

export interface PromptTemplateData {
  add_generation_prompt?: boolean
  version?: string
  messages?: AIChatMessageParam[]
  [name: string]: any
}

export async function formatPrompt(data: PromptTemplateData, chatTemplate: AIPromptResult) {
  const args = await getPromptSettings(data, chatTemplate)
  args.data.enable_thinking = args.data.shouldThink?.mode >= 2
  const result = await PromptTemplate.format(args)
  return result
}

/**
 * The values a template of an entry is rendered with, besides the messages of a chat.
 *
 * An engine of a model is not part of this package, and is not handed these values for free: the block a prompt
 * declares for its own template, the marker of a turn and the words of a system, travels with the template.
 * A value of a shape only this package walks does not.
 */
export async function getPromptTemplateDefaults(chatTemplate: AIPromptResult) {
  // the version of a model is a variable of a template, and the block a version declares belongs to it; reading
  // the values of an entry does not change the entry, so the version is laid over a copy
  const {data} = await getPromptSettings(
    {},
    {...chatTemplate, prompt: cloneDeep(chatTemplate.prompt)} as AIPromptResult
  )

  const result: Record<string, string | number | boolean> = {}
  for (const key of Object.keys(data)) {
    const value = data[key]
    // a template is not a variable of itself
    if (key === 'template') {continue}
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      result[key] = value
    }
  }
  return result
}

export async function getPromptSettings(data: PromptTemplateData, chatTemplate: AIPromptResult) {
  data = keepJsonSerializable(data)

  // a version of a model is named by the caller of a prompt, or by the entry of a prompt that was fitted to a
  // model: the second is what the entry says the model is, and it is not the business of a caller to name it
  const version = typeof data.version === 'string' ? data.version
    : typeof chatTemplate.version === 'string' ? chatTemplate.version : undefined

  let promptSettings = chatTemplate.prompt
  if (version) {
    promptSettings = getVersionPromptSettings(version, promptSettings)
  }

  // the block a version declares is laid over the block of the entry, which `getVersionPromptSettings` has
  // already done: what a model is answers before what a family of models is. the merged block is copied here,
  // so that reading the values of an entry does not change the entry
  const defaultPrompt = defaultsDeep({}, promptSettings.prompt)
  data = defaultsDeep(data, defaultPrompt)
  data = await formatObject(data, promptSettings.templateFormat)
  if (typeof chatTemplate.version === 'string') {
    data.version = chatTemplate.version
  }
  return {
    ...promptSettings,
    data,
  }
}

export function getVersionPromptSettings(version: string, promptSettings: AIPromptSettings) {
  const versionPrompt = getValueExtends(version, promptSettings.version, true)
  if (versionPrompt) {
    promptSettings = defaultsWithConcat(versionPrompt, promptSettings)
  }
  if (Array.isArray(promptSettings.supports)) {
    promptSettings.supports = normalizeSupportsOption(promptSettings.supports)
  }
  return promptSettings
}

function normalizeSupportsOption(supports: AISupportItem[]|AISupportObject) {
  if (Array.isArray(supports)) {
    const result: AISupportObject = {}
    supports.forEach(item => {
      if (typeof item === 'string') {
        result[item] = true
      } else if (item && typeof item === 'object') {
        const entries = Object.entries(item)
        let id: string|undefined
        let value: any
        if (entries.length === 1) {
          id = entries[0][0]
          value = entries[0][1]
        } else {
          id = (item._id || item.id || item.name) as string
          if (id) {
            value = omit(item, ['_id', 'id', 'name'])
          }
        }
        if (id) {
          const oldValue = result[id]
          if (!Array.isArray(value) && typeof value === 'object') {
            result[id] = defaultsDeep(result[id], value)
          } else if (oldValue == null) {
            result[id] = value
          }
        }
      }
    })
    return result
  }
  return supports
}

function keepJsonSerializable(data: any) {
  return omitBy(data, (value) => value == null || (!Array.isArray(value) && isClassInstance(value)))
}

function isClassInstance(value: any) {
  let result = value && typeof value === 'object' && value.constructor && value.constructor !== Object
  if (result) {
    if (value instanceof StringTemplateFinalValue || value instanceof Date || value instanceof Number || value instanceof Boolean || value instanceof String) {
      result = false
    }
  }
  return result
}

async function formatObject(obj: any, templateFormat?: string, data?: any) {
  if (obj) {
    if (!data) {data = obj}
   if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        const item = obj[i]
        if (item != null) {
          switch (typeof item) {
            case 'object': {
              if (Array.isArray(item) || Object.getPrototypeOf(item) === Object.prototype) {
                obj[i] = await formatObject(item, templateFormat, data)
              }
            } break;
            case 'string': {
              const v = await PromptTemplate.formatIf({template: item, templateFormat, data})
              if (v) {
                obj[i] = v
              }
            }
          }
        }
      }
    } else for (const key in obj) {
      const value = obj[key]
      if (value != null) {
        switch (typeof value) {
          case 'object': {
            if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) {
              obj[key] = await formatObject(value, templateFormat, data)
            }
          } break;
          case 'string': {
            const v = await PromptTemplate.formatIf({template: value, templateFormat, data})
            if (v) {
              obj[key] = v
            }
          } break;
        }
      }
    }
  }
  return obj
}