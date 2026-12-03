import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vsctm from 'vscode-textmate'
import oniguruma from 'vscode-oniguruma'

const wasm = readFileSync(createRequire(import.meta.url).resolve('vscode-oniguruma/release/onig.wasm'))
await oniguruma.loadWASM(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength))

const FILES = { 'source.sql.dbt': 'dbt-sql' }
const registry = new vsctm.Registry({
  onigLib: Promise.resolve({
    createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
    createOnigString: (s) => new oniguruma.OnigString(s),
  }),
  loadGrammar: async (scope) =>
    FILES[scope] && JSON.parse(readFileSync(new URL(`../syntaxes/${FILES[scope]}.tmLanguage.json`, import.meta.url))),
})

async function tokenizeFixture(scope, file) {
  const grammar = await registry.loadGrammar(scope)
  const lines = readFileSync(new URL(`fixtures/${file}`, import.meta.url), 'utf8').split('\n')
  let stack = vsctm.INITIAL
  return lines.map((text) => {
    const result = grammar.tokenizeLine(text, stack)
    stack = result.ruleStack
    return { text, tokens: result.tokens }
  })
}

// Scopes (joined) of the token at the `nth` occurrence of `needle` in the file. A `»` in the
// needle marks the character to inspect: `'type: »date'` inspects the value, not the key.
function scopesOf(lines, needle, nth = 0) {
  const mark = Math.max(needle.indexOf('»'), 0)
  needle = needle.replace('»', '')
  for (const { text, tokens } of lines) {
    let from = 0
    let at
    while ((at = text.indexOf(needle, from)) !== -1) {
      const pos = at + mark
      if (nth-- === 0) return tokens.find((t) => t.startIndex <= pos && pos < t.endIndex).scopes.join(' ')
      from = at + 1
    }
  }
  throw new Error(`"${needle}" not found`)
}

const is = (lines, needle, scope, nth) => assert.match(scopesOf(lines, needle, nth), scope, needle)
const isNot = (lines, needle, scope, nth) => assert.doesNotMatch(scopesOf(lines, needle, nth), scope, needle)

test('dbt model: SQL plus Jinja', async () => {
  const l = await tokenizeFixture('source.sql.dbt', 'model.sql')
  is(l, 'config', /support\.variable\.dbt/)
  is(l, 'one row per', /comment\.line\.double-dash\.sql/)
  is(l, 'select', /keyword\.other\.sql/)
  is(l, 'ref', /support\.variable\.dbt/)
  is(l, 'if', /keyword\.control\.jinja/)
  is(l, 'is_incremental', /support\.variable\.dbt/)
  is(l, 'this', /support\.variable\.dbt/)
  is(l, 'a jinja comment', /comment\.block\.jinja/)
  // Better Jinja scope names, so Jinja themes color dbt files the same way as .j2 templates.
  is(l, '{{ config', /keyword\.other\.delimiter\.expression\.jinja/)
  is(l, '{% if', /keyword\.other\.delimiter\.tag\.jinja/)
  is(l, 'date)', /storage\.type\.sql/)
  is(l, 'var', /string\.quoted\.single\.sql.*support\.variable\.dbt/)
  // Single quotes inside a single-quoted SQL string: Jinja renders first, so this is valid dbt.
  is(l, "'start_date'", /string\.quoted\.single\.sql.*string\.quoted\.single\.jinja/)
  is(l, 'order by', /keyword\.other\.sql/)
  isNot(l, 'order by', /string/)
})

test('plain SQL (no dbt): Postgres, Snowflake and BigQuery syntax', async () => {
  const l = await tokenizeFixture('source.sql.dbt', 'plain.sql')
  // No Jinja anywhere, except the one line that holds a literal '{{' in a string.
  for (const { text, tokens } of l) {
    if (text.includes('literal_line')) continue
    for (const t of tokens) assert.doesNotMatch(t.scopes.join(' '), /jinja/, text)
  }
  isNot(l, 'events (', /function/) // a table name before a column list, not a call
  isNot(l, 'events (payload', /function/)
  is(l, '"Order"', /variable\.other\.quoted\.double\.sql/)
  is(l, `'{"a"`, /string\.quoted\.single\.sql/)
  is(l, '#>>', /keyword\.operator\.sql/)
  is(l, '::', /keyword\.operator\.sql/)
  is(l, 'qualify', /keyword\.other\.sql/)
  // A literal '{{' opens Jinja for the rest of that line only.
  is(l, 'select 1', /keyword\.other\.sql/)
  isNot(l, 'select 1', /string|jinja/)
  is(l, '`my-project', /variable\.other\.quoted\.sql/)
})
