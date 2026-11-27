import { describe, expect, it } from 'vitest'
import { generateGBNFFromTools } from './generate-gbnf-from-tools'
import { toolCallsOfAnswer } from './tool-call-answer'

describe('the calls of an answer held to the tools of a request', () => {
  const call = '{"tool": "get_weather", "arguments": {"city": "Beijing"}}'

  it('reads the one call of an answer', () => {
    expect(toolCallsOfAnswer(call)).toEqual([
      {type: 'function', function: {name: 'get_weather', arguments: {city: 'Beijing'}}}
    ])
  })

  it('reads the call of an answer that said something first', () => {
    // an answer can carry the thinking of a model before the call, which is not part of the call
    expect(toolCallsOfAnswer('it is in the hands of a tool {"tool": "lookup", "arguments": {}}')).toEqual([
      {type: 'function', function: {name: 'lookup', arguments: {}}}
    ])
  })

  it('reads the calls of an answer holding several', () => {
    const answer = '[{"tool": "get_weather", "arguments": {"city": "Beijing"}}, {"tool": "lookup", "arguments": {"what": "time"}}]'

    expect(toolCallsOfAnswer(answer, {parallel: true}).map(c => c.function.name)).toEqual(['get_weather', 'lookup'])
  })

  it('reads nothing from an answer that is an answer', () => {
    expect(toolCallsOfAnswer('1 + 2 = 3')).toEqual([])
  })

  it('reads nothing from an answer that was cut off before a call was there', () => {
    expect(toolCallsOfAnswer('{"tool": "get_weather", "arguments": {"cit')).toEqual([])
  })

  it('reads a call whose arguments were written as text', () => {
    // the grammar of a call asks for arguments as an object, and the answer of a model is what it is until it
    // is read: a call of arguments written as text is a call, and its arguments stay as they were written
    expect(toolCallsOfAnswer('{"tool": "get_weather", "arguments": "{\\"city\\": \\"Beijing\\"}"}')).toEqual([
      {type: 'function', function: {name: 'get_weather', arguments: '{"city": "Beijing"}'}}
    ])
  })

  it('reads back what the grammar of the same tools holds an answer to', () => {
    // building the grammar and reading an answer held to it are one pair: what one writes, the other reads
    const tools = [{
      type: 'function' as const,
      function: {name: 'get_weather', parameters: {type: 'object', properties: {city: {type: 'string'}}, required: ['city']}}
    }]
    expect(generateGBNFFromTools(tools).grammar).toContain('get_weather')

    expect(toolCallsOfAnswer('{"tool": "get_weather", "arguments": {"city": "Beijing"}}')).toEqual([
      {type: 'function', function: {name: 'get_weather', arguments: {city: 'Beijing'}}}
    ])
  })
})
