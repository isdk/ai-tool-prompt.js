import { describe, expect, it } from 'vitest'
import type { AIPromptResult } from './prompt'
import { defaultToolSupport, toolSupportOf } from './prompt-supports'
import { getPromptToolSupport } from './format-prompt'

describe('what a prompt file says of the tools of a request', () => {
  it('reads a bare word as the set an engine of a model reports by default', () => {
    // `jinja::caps` of `llama.cpp`: tools, their calls and more than one of them in a turn are taken for
    // granted; an object of arguments and an id with a call are not
    expect(toolSupportOf(['tools'])).toEqual(defaultToolSupport)
    expect(defaultToolSupport).toEqual({
      tools: true,
      calls: true,
      responses: true,
      parallel: true,
      objectArguments: false,
      callIds: false,
    })
  })

  it('takes a name a block says off that set, and leaves the rest of it', () => {
    expect(toolSupportOf([{ tools: { parallel: false } }]))
      .toEqual({ ...defaultToolSupport, parallel: false })
  })

  it('lets the item that says more come after the one that says less', () => {
    // the set of the word is what a model does of tools, and the block that follows says what this one does not
    expect(toolSupportOf(['tools', { tools: { parallel: false } }]))
      .toEqual({ ...defaultToolSupport, parallel: false })
  })

  it('never lets a bare word undo a block that already named one of the names', () => {
    // a word says less than a block, so it cannot take the block away
    expect(toolSupportOf([{ tools: { callIds: true } }, 'tools']))
      .toEqual({ ...defaultToolSupport, callIds: true })
  })

  it('says nothing of the rest when it says a model does not do tools', () => {
    // a refusal of the family is not a statement about the members of it
    expect(toolSupportOf([{ tools: false }])).toEqual({ tools: false })
  })

  it('says nothing of tools when a prompt file says nothing of them', () => {
    expect(toolSupportOf([{ thinkMode: ['deep', 'off'] }])).toBeUndefined()
    expect(toolSupportOf(undefined)).toBeUndefined()
  })

  it('refuses a name that is not one of the family', () => {
    // a capability that is spelled wrong reads as one a model does not have, which is the wrong kind of quiet
    expect(() => toolSupportOf([{ tools: { calling: true } }])).toThrow(/calling/)
  })

  it('lays the block of a version of a model over the block of the entry', async () => {
    const entry = {
      version: 'v2',
      prompt: {
        _id: 'ToolSupport', type: 'system', template: 'said',
        supports: [{ tools: { parallel: true, callIds: true } }],
        version: { v2: { supports: [{ tools: { parallel: false } }] } },
      },
    } as unknown as AIPromptResult

    // what a model is answers before what a family of models is, name by name and not block for block
    expect(await getPromptToolSupport(entry)).toEqual({
      ...defaultToolSupport,
      parallel: false,
      callIds: true,
    })
  })
})
