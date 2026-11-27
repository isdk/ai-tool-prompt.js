// src/generate-gbnf-from-tools.ts
export type JSONSchema = any;
export type ToolDef = { type: 'function'; function: { name: string; description?: string; parameters?: JSONSchema }; name?: string; };
export type GenerateGBNFOptions = { parallelToolCalls?: boolean; allowAdditionalProperties?: boolean; startRuleName?: string; requireObjectArguments?: boolean; };
export type GeneratedGrammar = { grammar: string; start: string; toolRuleNames: Record<string, string>; };

const escRule = (s: string) => s.replace(/[^A-Za-z0-9_]/g, '_');
const escStr = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const dq = '"';
const literalJsonString = (content: string) => `"${escStr(content)}"`;
const ruleLine = (name: string, body: string) => `${name} ::= ${body}`;

function baseJsonRules(): string {
  return [
    ruleLine('ws',              '[ \\t\\n\\r]*'),
    ruleLine('hex',             '[0-9a-fA-F]'),
    ruleLine('digit1_9',        '[1-9]'),
    ruleLine('digit',           '[0-9]'),
    ruleLine('int',             '"-"? ( "0" | ( digit1_9 digit* ) )'),
    ruleLine('frac',            '"." digit+'),
    ruleLine('exp',             '("e"|"E") ("+"|"-")? digit+'),
    ruleLine('number',          'int frac? exp?'),
    ruleLine('escape',          '"\\\\" ( ["/\\\\bfnrt"] | "u" hex hex hex hex )'),
    ruleLine('char',            '[^"\\\\\\u0000-\\u001F] | escape'),
    ruleLine('string',          '"\\"" char* "\\""'),
    ruleLine('true_lit',        '"true"'),
    ruleLine('false_lit',       '"false"'),
    ruleLine('null_lit',        '"null"'),
    ruleLine('value',           'object | array | string | number | true_lit | false_lit | null_lit'),
    ruleLine('pair',            'string ws ":" ws value'),
    ruleLine('members',         'pair ( ws "," ws pair )*'),
    ruleLine('object',          '"{" ws ( members )? ws "}"'),
    ruleLine('elements',        'value ( ws "," ws value )*'),
    ruleLine('array',           '"[" ws ( elements )? ws "]"'),
  ].join('\n');
}

type SchemaCtx = { rules: Map<string, string>; prefix: string; allowAdditional: boolean; };
function addRule(ctx: SchemaCtx, name: string, body: string) { ctx.rules.set(name, ruleLine(name, body)); }
function refOrInline(name: string, bodyBuilder: () => string, ctx: SchemaCtx): string { if (!ctx.rules.has(name)) addRule(ctx, name, bodyBuilder()); return name; }

function literalFromJson(v: any, ctx: SchemaCtx, hintName: string): string {
  if (v === null) return 'null_lit';
  if (v === true) return 'true_lit';
  if (v === false) return 'false_lit';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'string') {
    const lit = literalJsonString(v);
    return refOrInline(`${ctx.prefix}_${hintName}_const_str_${escRule(v).slice(0, 16)}`, () => lit, ctx);
  }
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  return 'value';
}

function schemaToRule(schema: JSONSchema, ctx: SchemaCtx, hintName: string): string {
  if (!schema || typeof schema !== 'object') return 'value';
  const typeField = (schema as any).type;

  // 修复点一：type 为数组（可能含 'null'）时，显式展开并集，避免无限递归
  if (Array.isArray(typeField)) {
    // 修复：当 type=\["X","null"\] 时使用 ...\_nullable；当含多个非 null 类型时使用 ...\_typeunion
    const types = typeField.filter(Boolean) as string[];
    const hasNull = types.includes('null');
    const rest = types.filter(t => t !== 'null');

    if (rest.length === 0) {
      // 只有 null
      return 'null_lit';
    }

    // 为每个非 null 类型构造一个子规则
    const alts = rest.map((t) => schemaToRule({ ...schema, type: t }, ctx, `${hintName}_${t}`) );
    const ruleName = hasNull && rest.length === 1 ? `${ctx.prefix}_${hintName}_nullable` : `${ctx.prefix}_${hintName}_typeunion`;
    const body = hasNull ? `${alts.join(' | ')} | null_lit` : alts.join(' | ');

    return refOrInline(ruleName, () => body, ctx);
  }

  // anyOf / oneOf
  if ((schema as any).anyOf || (schema as any).oneOf) {
    const arr = ((schema as any).anyOf ?? (schema as any).oneOf) as JSONSchema[];
    const alts = arr.map((sub, i) => schemaToRule(sub, ctx, `${hintName}_alt${i}`));
    return refOrInline(`${ctx.prefix}_${hintName}_anyof`, () => alts.join(' | '), ctx);
  }

  // const
  if (Object.prototype.hasOwnProperty.call(schema, 'const')) return literalFromJson((schema as any).const, ctx, hintName);

  // enum
  if ((schema as any).enum) {
    const alts = ((schema as any).enum as any[]).map((v, i) => literalFromJson(v, ctx, `${hintName}_e${i}`));
    return refOrInline(`${ctx.prefix}_${hintName}_enum`, () => alts.join(' | '), ctx);
  }

  switch (typeField) {
    case 'boolean': return 'true_lit | false_lit';
    case 'null':    return 'null_lit';
    case 'number':  return 'number';
    case 'integer': return 'int';
    case 'string':  return 'string';
    case 'array':   return arraySchemaToRule(schema, ctx, hintName);
    case 'object':  return objectSchemaToRule(schema, ctx, hintName);
    case undefined: return 'value';
    default:        return 'value';
  }
}

function arraySchemaToRule(schema: JSONSchema, ctx: SchemaCtx, hintName: string): string {
  const items = (schema as any).items;
  if (Array.isArray(items)) {
    const parts = items.map((sub, i) => schemaToRule(sub, ctx, `${hintName}_t${i}`));
    let body = '"[" ws';
    if (parts.length > 0) {
      body += ` ${parts[0]} ws`;
      for (let i = 1; i < parts.length; i++) body += ` "," ws ${parts[i]} ws`;
    }
    body += ' "]"';
    return refOrInline(`${ctx.prefix}_${hintName}_tuple`, () => body, ctx);
  }
  const el = schemaToRule(items ?? {}, ctx, `${hintName}_el`);
  const base = refOrInline(`${ctx.prefix}_${hintName}_elements`, () => `${el} ( ws "," ws ${el} )*`, ctx);
  return refOrInline(`${ctx.prefix}_${hintName}_array`, () => `"[" ws ( ${base} )? ws "]"`, ctx);
}

function objectSchemaToRule(schema: JSONSchema, ctx: SchemaCtx, hintName: string): string {
  const props = (schema as any).properties ?? {};
  const required: string[] = (schema as any).required ?? [];
  const allowAdditional = (schema as any).additionalProperties ?? ctx.allowAdditional;

  const keys = Object.keys(props);
  const reqSet = new Set(required);
  const orderedKeys = [...required, ...keys.filter(k => !reqSet.has(k))];

  let body = '"{" ws';
  if (orderedKeys.length > 0) {
    const firstKey = orderedKeys[0];
    const firstRule = propPairRule(ctx, hintName, firstKey, (props as any)[firstKey]);
    body += ` ${firstRule}`;
    for (let i = 1; i < orderedKeys.length; i++) {
      const k = orderedKeys[i];
      const pr = propPairRule(ctx, hintName, k, (props as any)[k]);
      body += ` ( ws "," ws ${pr} )?`;
    }
    if (allowAdditional === true) {
      const anyPair = anyKvPair(ctx, `${hintName}_anykv`);
      body += ` ( ws "," ws ${anyPair} )*`;
    }
    body += ' ws "}"';
  } else {
    if (allowAdditional === true) {
      const anyPair = anyKvPair(ctx, `${hintName}_anykv`);
      body += ` ( ${anyKvPair(ctx, `${hintName}_anykv_first`)} ( ws "," ws ${anyPair} )* )? ws "}"`;
    } else {
      body += ' "}"';
    }
  }
  return refOrInline(`${ctx.prefix}_${hintName}_obj`, () => body, ctx);
}

function propPairRule(ctx: SchemaCtx, hintName: string, key: string, sub: JSONSchema): string {
  const keyLit = `${dq}${escStr(key)}${dq}`;
  const valRule = schemaToRule(sub ?? {}, ctx, `${hintName}_${escRule(key)}`);
  const name = `${ctx.prefix}_${hintName}_pair_${escRule(key)}`;
  const body = `${keyLit} ws ":" ws ${valRule}`;
  return refOrInline(name, () => body, ctx);
}
function anyKvPair(ctx: SchemaCtx, hintName: string): string {
  const name = `${ctx.prefix}_${hintName}_pair_any`;
  return refOrInline(name, () => `string ws ":" ws value`, ctx);
}

export function generateGBNFFromTools(tools: ToolDef[], options: GenerateGBNFOptions = {}): GeneratedGrammar {
  const { parallelToolCalls = false, allowAdditionalProperties = false, startRuleName = parallelToolCalls ? 'tool_calls' : 'tool_call', requireObjectArguments = true } = options;

  const ftools = tools.filter(t => t?.type === 'function' && (t.function?.name ?? t.name))
                      .map(t => ({ name: t.function.name || t.name!, parameters: t.function.parameters ?? { type: 'object' } }));
  if (ftools.length === 0) throw new Error('No function tools provided.');

  // 修复点二：基础 JSON 规则原样拼接到输出头部，不包到一个伪规则里
  const rules = new Map<string, string>();
  const ctx: SchemaCtx = { rules, prefix: 'SCHEMA', allowAdditional: !!allowAdditionalProperties };

  const toolArgRuleName: Record<string, string> = {};
  for (const t of ftools) toolArgRuleName[t.name] = schemaToRule(t.parameters, ctx, `args_${escRule(t.name)}`);

  const singleCallRules: string[] = [];
  const toolRuleNames: Record<string, string> = {};

  for (const t of ftools) {
    const rn = `CALL_${escRule(t.name)}`;
    toolRuleNames[t.name] = rn;
    let argsAlt = toolArgRuleName[t.name];
    if (!requireObjectArguments) argsAlt = `${argsAlt} | string`;
    const toolNameLit = `${dq}${escStr(t.name)}${dq}`;
    const body = ['"{" ws', `${dq}tool${dq} ws ":" ws ${toolNameLit}`, 'ws "," ws', `${dq}arguments${dq} ws ":" ws ${argsAlt}`, 'ws "}"'].join(' ');
    rules.set(rn, ruleLine(rn, body));
    singleCallRules.push(rn);
  }

  rules.set('single_call', ruleLine('single_call', singleCallRules.join(' | ')));
  rules.set(startRuleName, ruleLine(startRuleName, parallelToolCalls ? `"[" ws single_call ( ws "," ws single_call )* ws "]"` : 'single_call'));

  const orderedUserRules = Array.from(rules.entries()).map(([, v]) => v).join('\n\n');
  const grammar = `${baseJsonRules()}\n\n${orderedUserRules}`;

  return { grammar, start: startRuleName, toolRuleNames };
}
