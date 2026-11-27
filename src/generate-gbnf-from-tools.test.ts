// test/generate-gbnf-from-tools.test.ts
import { describe, it, expect } from 'vitest';
import { generateGBNFFromTools, ToolDef } from './generate-gbnf-from-tools';

const tools: ToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get weather by city.',
      parameters: {
        type: 'object',
        properties: {
          city: { type: 'string' },
          unit: { type: 'string', enum: ['C', 'F'] },
          days: { type: 'integer' },
          note: { type: ['string', 'null'] },
        },
        required: ['city'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search',
      parameters: {
        type: 'object',
        properties: {
          q: { type: 'string' },
          mode: { oneOf: [{ const: 'web' }, { const: 'news' }] },
        },
        required: ['q'],
        additionalProperties: true,
      },
    },
  },
];

describe('generateGBNFFromTools', () => {
  it('throws for empty function tools', () => {
    expect(() => generateGBNFFromTools([], {} as any)).toThrow();
  });

  it('generates single-call grammar with per-tool rules', () => {
    const { grammar, start, toolRuleNames } = generateGBNFFromTools(tools, {
      parallelToolCalls: false,
      allowAdditionalProperties: false,
    });

    expect(start).toBe('tool_call');
    // 基础 JSON 规则
    expect(grammar).toContain('value ::= object | array | string');
    // 工具名与对应规则存在
    expect(toolRuleNames).toHaveProperty('get_weather');
    expect(toolRuleNames).toHaveProperty('search');
    expect(grammar).toContain('CALL_get_weather ::=');
    expect(grammar).toContain('CALL_search ::=');

    // get_weather 的必填 city
    expect(grammar).toContain('"city" ws ":" ws string');
    // enum 单位 C/F
    expect(grammar).toContain('"C"');
    expect(grammar).toContain('"F"');
    // nullable note
    expect(grammar).toMatch(/SCHEMA_args_get_weather_note_(nullable|typeunion)\s*::=\sstring\s|\s*null_lit/);

    // search 的 oneOf 分支
    expect(grammar).toMatch(/SCHEMA_args_search_mode_anyof.*\|/s);
    // search 允许 additionalProperties
    expect(grammar).toContain('_pair_any');
  });

  it('generates array-of-calls when parallelToolCalls=true', () => {
    const { grammar, start } = generateGBNFFromTools(tools, {
      parallelToolCalls: true,
    });
    expect(start).toBe('tool_calls');
    // 顶层为数组
    expect(grammar).toContain('tool_calls ::= "[" ws single_call ( ws "," ws single_call )* ws "]"');
  });

  it('optionally allows string arguments when requireObjectArguments=false', () => {
    const { grammar } = generateGBNFFromTools(tools, {
      parallelToolCalls: false,
      requireObjectArguments: false,
    });
    // arguments 规则包含 object | string 选择
    expect(grammar).toMatch(/"arguments" ws ":" ws .* \| string/);
  });

  it('handles type=["null"] without recursion', () => {
    const toolsNullOnly: ToolDef[] = [{
      type: 'function',
      function: {
        name: 'null_only',
        parameters: { type: 'object', properties: { x: { type: ['null'] } } }
      },
    }];
    const { grammar } = generateGBNFFromTools(toolsNullOnly);
    // 语法里应该包含 null_lit 的分支
    expect(grammar).toContain('null_lit');
  });
});
