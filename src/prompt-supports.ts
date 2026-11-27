import { cloneDeep, defaultsDeep, isPlainObject, omit } from 'lodash-es'
import { AISupportItem, AISupportObject } from './prompt-settings'

/**
 * What a model does of the tools of a request, as a prompt file says it.
 *
 * The names follow what an engine of a model reports a chat template by (`common/jinja/caps.h` of `llama.cpp`),
 * without the `supports` it says them with: `tools` for `supportsTools`, `calls` for `supportsToolCalls`,
 * `parallel` for `supportsParallelToolCalls`, `objectArguments` for `supportsObjectArguments`. Two of them are
 * not in what an engine reads out of a template, and only a prompt file can say them: `responses` (what a tool
 * answered is written back into a prompt) and `callIds` (a call keeps an id a reply can be matched to).
 */
export interface AIToolSupport {
  /** writes the tools of a request into a prompt */
  tools?: boolean
  /** writes the calls of a tool that the history of a chat holds */
  calls?: boolean
  /** writes what a tool answered back into a prompt */
  responses?: boolean
  /** writes more than one call of a tool in one turn */
  parallel?: boolean
  /** writes the arguments of a call as an object, and not as text */
  objectArguments?: boolean
  /** keeps an id with a call, so what a tool answered can be matched to it */
  callIds?: boolean
}

/**
 * What the word `tools` stands for: the set an engine of a model reports for a template that has a branch for
 * tools. A model that writes calls into a prompt is taken to write what they were answered by too; an object of
 * arguments and an id with a call are not taken for granted, because templates differ on both.
 */
export const defaultToolSupport: Required<AIToolSupport> = {
  tools: true,
  calls: true,
  responses: true,
  parallel: true,
  objectArguments: false,
  callIds: false,
}

const toolSupportNames = Object.keys(defaultToolSupport) as (keyof AIToolSupport)[]

// how much an item says about a name: a block says more than a list, a list more than a word
function specificity(value: any) {
  if (isPlainObject(value)) { return 3 }
  if (Array.isArray(value)) { return 2 }
  return 1
}

function setName(target: AISupportObject, id: string, value: any) {
  if (value == null) { return }

  const oldValue = target[id]
  // an item that says less about a name does not undo what an earlier item said of it: `tools` written after a
  // block of `tools` cannot take that block away
  if (specificity(value) < specificity(oldValue)) { return }

  if (isPlainObject(value) && isPlainObject(oldValue)) {
    // name by name, so a block of a version can say what one model does not do of what its family does
    target[id] = defaultsDeep(cloneDeep(value), oldValue)
    return
  }

  target[id] = value
}

/**
 * The words and the blocks a prompt file writes as `supports:`, keyed by the name each of them speaks of.
 *
 * A list is how a prompt is written, and a key is what a caller reads: `'tools'` keys as `tools: true`, and
 * `{thinkMode: ['deep']}` keys as `thinkMode: ['deep']`. Two items name the same thing, the one that says more
 * answers, and a later block lays over an earlier one name by name.
 */
export function normalizeSupports(supports?: AISupportItem[]|AISupportObject): AISupportObject {
  if (!Array.isArray(supports)) { return supports ?? {} }

  const result: AISupportObject = {}
  supports.forEach((item) => {
    if (typeof item === 'string') {
      setName(result, item, true)
      return
    }

    if (item && typeof item === 'object') {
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
        setName(result, id, value)
      }
    }
  })

  return result
}

/**
 * What a prompt file says of the tools of a request, with the set a bare word stands for.
 *
 * Nothing is said of a model that is not said of it: a prompt file that names no tools answers `undefined`, and
 * one that says a model does not do tools answers that alone, which says nothing about the rest of the family.
 */
export function toolSupportOf(supports?: AISupportItem[]|AISupportObject): AIToolSupport|undefined {
  const tools = normalizeSupports(supports).tools

  if (tools == null) { return }
  if (tools === false) { return { tools: false } }
  if (tools === true) { return { ...defaultToolSupport } }

  if (!isPlainObject(tools)) {
    throw new Error(`what a prompt says of tools is a word, a truth or a block, and not ${JSON.stringify(tools)}`)
  }

  const block = tools as Record<string, any>
  for (const name of Object.keys(block)) {
    if (!toolSupportNames.includes(name as keyof AIToolSupport)) {
      throw new Error(
        `"${name}" is not one of the tools of a model, which are: ${toolSupportNames.join(', ')}`
      )
    }
  }

  // a block is said of a model that does tools, unless the block itself says it does not
  const merged: AIToolSupport = { ...defaultToolSupport, tools: true }
  for (const name of toolSupportNames) {
    if (block[name] != null) {
      merged[name] = Boolean(block[name])
    }
  }

  return merged
}
