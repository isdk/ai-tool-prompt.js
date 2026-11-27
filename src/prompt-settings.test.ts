import { describe, expect, it } from 'vitest'
import { LlamaCppTemplateEngine, type AIPromptSettings } from './prompt-settings'
import { DefaultChatTemplatePrompt } from './prompts-db'

describe('who renders the template of a prompt', () => {
  it('names the engine of the model only when the prompt asks for it', () => {
    const settings: AIPromptSettings = {
      _id: 'a-model',
      type: 'system',
      template: '{{ messages[0].content }}',
      templateEngine: LlamaCppTemplateEngine,
    }

    expect(settings.templateEngine).toBe('llama-cpp')
  })

  it('leaves its own rendering unwritten', () => {
    // a prompt that says nothing is rendered by the template engine of this package: writing a name for
    // that would state the default of every entry, and hide the entries that are not the default
    expect(DefaultChatTemplatePrompt.templateEngine).toBeUndefined()
  })

  it('writes the language a template is in, not where it came from', () => {
    expect(DefaultChatTemplatePrompt.templateFormat).toBe('jinja')
  })
})

describe('who calls the tools of a request', () => {
  it('says who calls them only when a prompt chooses', () => {
    const settings: AIPromptSettings = {
      _id: 'a-model',
      type: 'system',
      template: '{{ messages[0].content }}',
      toolMode: 'model'
    }

    expect(settings.toolMode).toBe('model')
  })

  it('leaves the calling of tools to the runtime of a call', () => {
    // which of the two calls the tools is decided by what a call is able to do; an entry that says nothing is
    // not claiming it can do one of them, and writing the choice of every entry would hide the ones that choose
    expect(DefaultChatTemplatePrompt.toolMode).toBeUndefined()
  })
})
