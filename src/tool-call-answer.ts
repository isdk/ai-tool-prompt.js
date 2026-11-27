import type { AIChatMessageToolCall } from '@isdk/ai-tool'

/**
 * Reads the calls out of an answer that was held to the grammar of the tools of a request.
 *
 * The grammar of one call writes `{"tool": ..., "arguments": ...}`, and the grammar of several writes an array
 * of them; both are built by `generateGBNFFromTools`, and reading an answer back is the other half of building
 * the grammar that holds it.
 *
 * A call is looked for in an answer rather than taken from its start, because an answer may say something
 * before one. An answer that was cut off before a call closed holds no call: reading a call out of half of one
 * would set a tool going on arguments that were never written.
 */
export function toolCallsOfAnswer(answer: string, {parallel = false}: {parallel?: boolean} = {}): AIChatMessageToolCall[] {
  const json = firstJsonOf(answer, parallel ? '[' : '{') ?? firstJsonOf(answer, parallel ? '{' : '[')
  if (json == null) {return []}

  let value: any
  try {
    value = JSON.parse(json)
  } catch {
    return []
  }

  const result: AIChatMessageToolCall[] = []
  for (const call of Array.isArray(value) ? value : [value]) {
    const name = call?.tool ?? call?.name
    if (typeof name !== 'string' || !name) {continue}
    result.push({
      type: 'function',
      ...(call.id == null ? {} : {id: String(call.id)}),
      // the arguments of a call stay as they were written: a grammar asks for an object, and an answer that
      // wrote text instead is not made into an object by reading it
      function: {name, arguments: call.arguments}
    })
  }
  return result
}

/** the first JSON of an answer that closes, of the shape asked for, and nothing when it never closes */
function firstJsonOf(text: string, open: '{' | '[') {
  const start = text.indexOf(open)
  if (start < 0) {return}

  const unclosed: string[] = []
  let inString = false
  let escaped = false

  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) {escaped = false}
      else if (ch === '\\') {escaped = true}
      else if (ch === '"') {inString = false}
      continue
    }
    if (ch === '"') {inString = true}
    else if (ch === '{') {unclosed.push('}')}
    else if (ch === '[') {unclosed.push(']')}
    else if (ch === '}' || ch === ']') {
      if (unclosed.pop() !== ch) {return}
      if (!unclosed.length) {return text.slice(start, i + 1)}
    }
  }
}
