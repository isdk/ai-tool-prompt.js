import path from 'path'
import { describe, expect, it } from 'vitest'
import { AIPromptSettings } from '../src'
import { formatPrompt, getPromptSettings, getPromptTemplateDefaults } from './format-prompt'
import { ConfigFile } from '@isdk/ai-tool';


const promptsPath = path.resolve(__dirname, '..', 'prompts')

describe('formatPrompt', () => {
  it('should format default prompt', async () => {
    const promptTemplate = ConfigFile.loadSync(promptsPath + '/default') as AIPromptSettings
    expect(promptTemplate).toHaveProperty('_id', 'default')
    let result = await formatPrompt({
      system: '',
      messages: [
        {
          role: 'user',
          content: '{user}'
        }
      ]
    }, {prompt: promptTemplate})
    expect(result).toStrictEqual('user: {user}\n')

    result = await formatPrompt({
      system: '',
      messages: [
        {
          role: 'system',
          content: '{system}',
        },
        {
          role: 'user',
          content: '{user}'
        },
      ]
    }, {prompt: promptTemplate})
    expect(result).toStrictEqual('{system}\nuser: {user}\n')

    result = await formatPrompt({
      system: '',
      add_generation_prompt: true,
      messages: [
        {
          role: 'system',
          content: '{system}',
        },
        {
          role: 'user',
          content: '{user}'
        },
      ]
    }, {prompt: promptTemplate})
    expect(result).toStrictEqual('{system}\nuser: {user}\nassistant: ')

    result = await formatPrompt({
      system: '',
      add_generation_prompt: true,
      messages: [
        {
          role: 'system',
          content: '{system}',
        },
        {
          role: 'user',
          content: '{user}'
        },
        {
          role: 'assistant',
          content: '{assistant}'
        },
        {
          role: 'user',
          content: '{user}'
        },
      ]
    }, {prompt: promptTemplate})
    expect(result).toStrictEqual('{system}\nuser: {user}\nassistant: {assistant}\nuser: {user}\nassistant: ')

    result = await formatPrompt({
      add_generation_prompt: true,
      messages: [
        {
          role: 'user',
          content: '{user}'
        },
        {
          role: 'assistant',
          content: '{assistant}'
        },
        {
          role: 'user',
          content: '{user}'
        },
      ]
    }, {prompt: promptTemplate})
    expect(result).toStrictEqual(promptTemplate.prompt!.system + '\nuser: {user}\nassistant: {assistant}\nuser: {user}\nassistant: ')
  });
});

describe('getPromptSettings', () => {
  it('should get prompt settings extented', async () => {
    const promptTemplate = ConfigFile.loadSync(promptsPath + '/Qwen') as AIPromptSettings
    expect(promptTemplate).toHaveProperty('_id', 'Qwen')
    const result = await getPromptSettings({
      version: 't1',
      system: '',
      messages: [
        {
          role: 'user',
          content: '{user}'
        }
      ]
    }, {prompt: promptTemplate})
    expect(result).toHaveProperty('supports')
    expect(result.supports).toHaveProperty('tools', true)
    expect(result.supports).toHaveProperty('thinkMode')
    expect((result.supports as any).thinkMode).toMatchObject(['deep'])
  })

  it('should get prompt data formatted', async () => {
    const promptTemplate = ConfigFile.loadSync(promptsPath + '/Gpt-oss') as AIPromptSettings
    expect(promptTemplate).toHaveProperty('_id', 'Gpt-oss')
    const result = await getPromptSettings({
      messages: [
        {
          role: 'user',
          content: '{user}'
        }
      ]
    }, {prompt: promptTemplate})
    expect(result.data!.system).toContain('You are ChatGPT')
    expect(result.data!.system).not.toMatch(/{{.*}}/)
  })
});

describe('the values a template of an entry is rendered with', () => {
  it('gives the block an entry declares for its own template', async () => {
    const chatTemplate = {
      prompt: {
        _id: 'Markers', type: 'system', templateFormat: 'jinja',
        template: '{{ eot_token }}',
        prompt: {eot_token: 'END OF A TURN', turns: {of: 'a shape'}, template: 'not a variable of itself'}
      }
    } as unknown as AIPromptResult

    expect(await getPromptTemplateDefaults(chatTemplate)).toEqual({eot_token: 'END OF A TURN'})
  })

  it('gives the block of the version of a model along with the block of the entry', async () => {
    const chatTemplate = {
      version: 'v2',
      prompt: {
        _id: 'Markers', type: 'system', templateFormat: 'jinja',
        template: '{{ eot_token }}{{ v2_only }}',
        prompt: {eot_token: 'END OF A TURN'},
        version: {v2: {prompt: {v2_only: 'ONLY OF V2'}}}
      }
    } as unknown as AIPromptResult

    expect(await getPromptTemplateDefaults(chatTemplate)).toMatchObject({
      eot_token: 'END OF A TURN',
      v2_only: 'ONLY OF V2',
      // a template of a model is named by what it is, and a version of a model is a variable of a template
      version: 'v2'
    })
  })

  it('gives nothing when an entry declares nothing', async () => {
    const chatTemplate = {prompt: {_id: 'Bare', type: 'system', template: 'said'}} as unknown as AIPromptResult
    expect(await getPromptTemplateDefaults(chatTemplate)).toEqual({})
  })
})

describe('the block of a version of a model', () => {
  const entry = () => ({
    version: 'v2',
    prompt: {
      _id: 'Versioned', type: 'system', templateFormat: 'jinja',
      template: '[{{ system }}][{{ only_of_v2 }}]',
      prompt: {system: 'as the entry says', supports: ['tools']},
      supports: ['tools'],
      version: {v2: {prompt: {system: 'as the version says', only_of_v2: 'only of v2'}, supports: ['parallelToolCalls']}}
    }
  }) as unknown as AIPromptResult

  it('lays the block of the version over the block of the entry', async () => {
    // a version of a model is what a model is, and the entry is what a family of models is: the more specific
    // of the two answers, and not the other way round
    const {data} = await getPromptSettings({}, entry())
    expect(data.system).toBe('as the version says')
    expect(data.only_of_v2).toBe('only of v2')
  })

  it('takes the version of a model from the entry when the caller says nothing', async () => {
    const {data} = await getPromptSettings({}, entry())
    expect(data.version).toBe('v2')
  })

  it('gives the values a template of an entry is rendered with of the version asked for', async () => {
    expect(await getPromptTemplateDefaults(entry())).toMatchObject({
      system: 'as the version says',
      only_of_v2: 'only of v2',
      version: 'v2'
    })
  })
})
