import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vsctm from 'vscode-textmate'
import oniguruma from 'vscode-oniguruma'

const wasm = readFileSync(createRequire(import.meta.url).resolve('vscode-oniguruma/release/onig.wasm'))
await oniguruma.loadWASM(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength))

const FILES = { 'source.sql.dbt': 'dbt-sql', 'source.yaml.dbt': 'dbt-yaml' }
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

test('metric view: YAML body, prose stays prose, SQL in expr/on/filter', async () => {
  const l = await tokenizeFixture('source.sql.dbt', 'metric_view.sql')
  is(l, 'materialized', /variable\.parameter\.jinja/)
  is(l, "'domain'", /string\.quoted\.single\.jinja/) // nested dicts in the config block
  is(l, 'version', /entity\.name\.tag\.yaml/)
  is(l, '1.1', /constant\.numeric\.yaml/)
  // SQL keywords in YAML prose stay prose.
  is(l, 'and what the order', /string\.unquoted\.block\.yaml/)
  isNot(l, 'for each region', /keyword/)
  is(l, 'ref', /support\.variable\.dbt/)
  is(l, 'filter', /entity\.name\.tag\.yaml/)
  is(l, 'AND', /meta\.embedded\.sql.*keyword\.other\.sql/)
  is(l, "'2024-01-01'", /string\.quoted\.single\.sql/)
  is(l, "'on'", /entity\.name\.tag\.yaml/)
  is(l, '= customer', /keyword\.operator\.sql/)
  is(l, 'display_name', /entity\.name\.tag\.yaml/)
  is(l, 'Order date', /string\.unquoted\.plain\.out\.yaml/)
  isNot(l, 'Order date', /keyword/)
  is(l, 'purchase date', /string\.unquoted\.plain\.in\.yaml/)
  is(l, 'Calendar date', /string\.unquoted\.block\.yaml/)
  is(l, 'type: date', /entity\.name\.tag\.yaml/)
  is(l, 'type: »date', /string\.unquoted\.plain\.out\.yaml/) // a YAML value, not the SQL type
  is(l, 'COUNT', /meta\.embedded\.sql.*support\.function\.sql/)
  is(l, 'CASE', /keyword\.other\.sql/)
  is(l, "'completed'", /string\.quoted\.single\.sql/)
  is(l, 'SUM', /meta\.embedded\.sql.*support\.function\.sql/) // `- expr:` on a dash line
  is(l, 'name: »revenue', /string\.unquoted\.plain\.out\.yaml/) // ...ended at the line end
  is(l, 'Free text with and', /string\.unquoted\.block\.yaml/)
  is(l, 'name: commented', /entity\.name\.tag\.yaml/) // `- comment: |` body ended at the sibling key
  is(l, 'NULLIF', /meta\.embedded\.sql.*support\.function\.sql/) // `expr: |` body is SQL
  is(l, 'type: currency', /entity\.name\.tag\.yaml/) // ...and ended at the sibling key
})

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

test('dbt macros: macro, set, call, do, for, dispatch and whitespace control', async () => {
  const l = await tokenizeFixture('source.sql.dbt', 'macro.sql')
  const CTRL = /keyword\.control\.jinja/
  is(l, 'custom schema per', /comment\.block\.jinja/)
  is(l, '{% »macro generate', CTRL)
  is(l, 'generate_schema_name', /entity\.name\.function\.jinja/)
  is(l, '{%- set', /keyword\.other\.delimiter\.tag\.jinja/)
  is(l, ') »-%}', /keyword\.other\.delimiter\.tag\.jinja/)
  for (const kw of ['{%- »set', 'is none', '{%- »else', '{%- »endif', '{%- »endmacro', '{% »call', '{% »endcall', '{% »do', '{% »for', 'col »in', 'if »not', '{% »endfor']) is(l, kw, CTRL)
  for (const dbt of ['target', 'statement', 'log', 'return', 'load_result', 'adapter', 'loop']) is(l, dbt, /support\.variable\.dbt/)
  is(l, 'none', /constant\.language\.jinja/)
  is(l, 'True', /constant\.language\.jinja/)
  is(l, 'fetch_result', /variable\.parameter\.jinja/)
  is(l, 'trim', /entity\.name\.type\.filter\.jinja/)
  is(l, 'dispatch', /entity\.name\.function\.jinja/)
  // SQL inside a call block and around Jinja stays SQL.
  is(l, 'select distinct', /keyword\.other\.sql/)
  isNot(l, 'select distinct', /jinja/)
  is(l, 'round', /support\.function\.sql/)
  assert.equal(scopesOf(l, '-- end of fixture'), 'source.sql.dbt comment.line.double-dash.sql')
})

test('plain SQL (no dbt): Postgres, Snowflake and BigQuery syntax', async () => {
  const l = await tokenizeFixture('source.sql.dbt', 'plain.sql')
  // No Jinja anywhere, except the one line that holds a literal '{{' in a string.
  for (const { text, tokens } of l) {
    if (text.includes('literal_line')) continue
    for (const t of tokens) assert.doesNotMatch(t.scopes.join(' '), /jinja/, text)
  }
  is(l, 'bigserial', /storage\.type\.sql/)
  isNot(l, 'events (', /function/) // a table name before a column list, not a call
  isNot(l, 'events (payload', /function/)
  is(l, 'jsonb', /storage\.type\.sql/)
  is(l, 'number', /storage\.type\.sql/)
  is(l, '"Order"', /variable\.other\.quoted\.double\.sql/)
  is(l, `'{"a"`, /string\.quoted\.single\.sql/)
  is(l, '#>>', /keyword\.operator\.sql/)
  is(l, '::', /keyword\.operator\.sql/)
  is(l, 'qualify', /keyword\.other\.sql/)
  // A literal '{{' opens Jinja for the rest of that line only.
  is(l, 'select 1', /keyword\.other\.sql/)
  isNot(l, 'select 1', /string|jinja/)
  is(l, '`my-project', /variable\.other\.quoted\.sql/)
  is(l, 'int64', /storage\.type\.sql/)
  is(l, '$$ select', /string\.quoted\.other\.dollar\.sql/)
  is(l, 'select 2', /keyword\.other\.sql/)
  isNot(l, 'select 2', /string/)
})

test('dbt YAML: keys, scalars, Jinja, block scalars, comments', async () => {
  const l = await tokenizeFixture('source.yaml.dbt', 'schema.yml')
  is(l, 'models', /entity\.name\.tag\.yaml/)
  is(l, '2', /constant\.numeric\.yaml/)
  is(l, '# the mart', /comment\.line\.number-sign\.yaml/)
  is(l, 'doc', /string\.quoted\.single\.yaml.*support\.variable\.dbt/)
  is(l, 'true', /constant\.language\.boolean\.yaml/)
  is(l, 'sales, daily', /string\.unquoted\.plain\.in\.yaml/)
  is(l, '+schema', /entity\.name\.tag\.yaml/)
  is(l, 'env_var', /support\.variable\.dbt/)
  is(l, 'Unique id for the order, and', /string\.unquoted\.plain\.out\.yaml/)
  is(l, 'unique', /string\.unquoted\.plain\.out\.yaml/)
  is(l, 'accepted_values', /entity\.name\.tag\.yaml/)
  is(l, "'a'", /string\.quoted\.single\.yaml/)
  is(l, 'on, yes', /string\.unquoted\.block\.yaml/)
  isNot(l, 'on, yes', /constant/)
  is(l, 'meta', /entity\.name\.tag\.yaml/) // block scalar ended at the sibling key
  is(l, '&owner', /entity\.name\.type\.anchor\.yaml/)
  is(l, '*owner', /entity\.name\.type\.alias\.yaml/)
  is(l, '0.75', /constant\.numeric\.yaml/)
  is(l, '#anchor', /string\.unquoted\.plain\.out\.yaml/) // `#` without a space before it is not a comment
  // A test `where:` with Jinja statements inside a quoted string.
  is(l, '{% »if flags', /string\.quoted\.double\.yaml.*keyword\.control\.jinja/)
  is(l, 'flags', /support\.variable\.dbt/)
  is(l, '{% »endif', /keyword\.control\.jinja/)
  is(l, 'event_date >=', /string\.quoted\.double\.yaml$/)
})

test('dbt YAML: unit test rows are SQL when they start with select or with', async () => {
  const l = await tokenizeFixture('source.yaml.dbt', 'schema.yml')
  is(l, 'select is prose', /string\.unquoted\.block\.yaml/)
  isNot(l, 'select is prose', /keyword/)
  is(l, 'select cast', /meta\.embedded\.sql.*keyword\.other\.sql/)
  is(l, "'2025-01-15'", /string\.quoted\.single\.sql/)
  is(l, '-- refund', /comment\.line\.double-dash\.sql/)
  is(l, 'union', /keyword\.other\.sql/) // the SQL body continues after a blank line
  is(l, "var('refund')", /support\.variable\.dbt/)
  is(l, '1,select', /string\.unquoted\.block\.yaml/) // a csv body stays a block string
  isNot(l, '1,»select', /keyword/)
  is(l, 'expect', /entity\.name\.tag\.yaml/) // the rows body ended at the less indented key
  is(l, 'with t', /meta\.embedded\.sql.*keyword\.other\.sql/)
  is(l, 'overrides', /entity\.name\.tag\.yaml/)
  is(l, '-30', /constant\.numeric\.yaml/, 1) // the vars value, not the description
})

// SQL is case-insensitive; Jinja and dbt names are not (`Ref` is not dbt's `ref`).
test('SQL case: UPPER, lower and Mixed case color the same', async () => {
  const l = await tokenizeFixture('source.sql.dbt', 'case.sql')
  for (const kw of ['SELECT', 'AS Amount', 'OVER', 'PARTITION', 'FROM', 'Where', 'Group', 'By']) is(l, kw, /keyword\.other\.sql/)
  is(l, 'DECIMAL', /storage\.type\.sql/)
  is(l, 'CAST', /keyword\.other\.sql|support\.function\.sql/)
  is(l, 'Coalesce', /support\.function\.sql/)
  is(l, 'COUNT', /support\.function\.sql/)
  is(l, '1.5E3', /constant\.numeric\.sql/)
  is(l, 'TRUE', /constant\.language\.sql/)
  is(l, 'Null', /constant\.language\.sql/)
  is(l, 'Order_Id', /^source\.sql\.dbt$/) // a column, not a keyword
  is(l, 'ref', /support\.variable\.dbt/)
  assert.equal(scopesOf(l, '-- end of fixture'), 'source.sql.dbt comment.line.double-dash.sql')
})

// One dbt model per warehouse. Each row: [needle, scope regex] or [needle, scope regex, 'not'].
const KW = /keyword\.other\.sql/
const TYPE = /storage\.type\.sql/
const FN = /support\.function\.sql/
const DBT = /support\.variable\.dbt/
const WAREHOUSES = {
  snowflake: [
    ['transient', /variable\.parameter\.jinja/],
    ['varchar', TYPE],
    ['number(38', TYPE],
    ['iff', FN],
    ['"Mixed Case Col"', /variable\.other\.quoted\.double\.sql/],
    ['lateral', KW],
    ['flatten', FN],
    ['=>', /keyword\.operator\.sql/],
    ['qualify', KW],
    ['call', /keyword\.control\.jinja/],
    ['target', DBT],
    ['javascript', /source\.sql\.dbt$/], // a plain word, not a keyword
    ['return X', /string\.quoted\.other\.dollar\.sql/],
    ["var('factor')", /string\.quoted\.other\.dollar\.sql.*support\.variable\.dbt/], // Jinja renders first in $$
    ["it's", /string\.quoted\.other\.dollar\.sql/],
    ['endcall', /keyword\.control\.jinja/],
  ],
  bigquery: [
    ['partition_by', /variable\.parameter\.jinja/],
    ["'granularity'", /string\.quoted\.single\.jinja/], // nested dict did not close the {{ }}
    ['except', KW],
    ['replace', KW],
    ['numeric', TYPE],
    ['int64', TYPE],
    ['struct', TYPE],
    ['ignore', KW],
    ['nulls', KW],
    ['\\d', /string\.quoted\.single\.sql.*constant\.character\.escape\.sql/],
    ['quoted"""', /variable\.other\.quoted\.double\.sql/], // triple quotes: still closed on line 2
    ['as long_text', KW],
    ['target', /variable\.other\.quoted\.sql.*support\.variable\.dbt/], // Jinja in a backtick name
    ['unnest', FN],
    ['interval', KW],
    ['is_incremental', DBT],
    ['this', DBT],
  ],
  postgres: [
    ['->>', /keyword\.operator\.sql/],
    ['#>>', /keyword\.operator\.sql/],
    ["'{shipping,city}'", /string\.quoted\.single\.sql/],
    ['text[]', TYPE],
    ["E'none", /string\.quoted\.single\.sql/, 'not'], // the E prefix is a plain word...
    ["'none", /string\.quoted\.single\.sql/], // ...and the string starts at the quote
    ['numeric(12', TYPE],
    ['uuid', TYPE],
    ['bigint', TYPE],
    ["it's", /string\.quoted\.other\.dollar\.sql/],
    ['label', /string\.quoted\.other\.dollar\.sql.*string\.quoted\.single\.jinja/],
    ['source', DBT],
    ['any', KW],
    ['ilike', KW],
  ],
  redshift: [
    ['dist', /variable\.parameter\.jinja/],
    ['top', KW],
    ['json_extract_path_text', FN],
    ['listagg', FN],
    ['within', KW],
    ['super', TYPE],
    ['nvl', FN],
  ],
  duckdb: [
    ['exclude', KW],
    ['->', /keyword\.operator\.sql/],
    ["{'a'", /jinja/, 'not'], // a struct literal is not Jinja
    ["'a'", /string\.quoted\.single\.sql/],
    ['hugeint', TYPE],
    ['read_parquet', FN],
    ['"prefix"', /string\.quoted\.single\.sql.*string\.quoted\.double\.jinja/],
    ['asof', KW],
  ],
  databricks: [
    ['incremental_strategy', /variable\.parameter\.jinja/],
    ['string', TYPE],
    ['try_cast', KW],
    ['decimal', TYPE],
    ['`weird col`', /variable\.other\.quoted\.sql/],
    ['1L', /constant\.numeric\.sql/],
    ['1.5BD', /constant\.numeric\.sql/],
    ['dbt_utils', DBT, 'not'],
    ['generate_surrogate_key', /entity\.name\.function\.jinja/],
    ['tablesample', KW],
    ['interval', KW],
  ],
  mysql: [
    ["don't remove", /comment\.line\.number-sign\.sql/], // a hash comment, not an open string
    ['->>', /keyword\.operator\.sql/],
    ['unsigned', KW],
    ["\\'", /string\.quoted\.single\.sql.*constant\.character\.escape\.sql/],
    ['`order`', /variable\.other\.quoted\.sql/],
    ['interval', KW],
    ["trailing hash comment, it's", /comment\.line\.number-sign\.sql/],
    ['limit', KW],
  ],
  sqlserver: [
    ['as_columnstore', /variable\.parameter\.jinja/],
    ['top', KW],
    ['[Order Id]', /comment|string/, 'not'],
    ["N'none", /string/, 'not'], // the N prefix is a plain word...
    ["'none'", /string\.quoted\.single\.sql/], // ...and the string starts at the quote
    ['isnull', FN],
    ['datetime2', TYPE],
    ['bit', TYPE],
    ['apply', KW],
    ['<>', /keyword\.operator\.sql/],
  ],
  trino: [
    ['"\'PARQUET\'"', /string\.quoted\.double\.jinja/],
    ['approx_distinct', FN],
    ['->', /keyword\.operator\.sql/],
    ['try(', FN],
    ['decimal', TYPE],
    ['timestamp', TYPE],
    ["'2024-01-01", /string\.quoted\.single\.sql/],
    ['time zone', TYPE],
    ['"select"', /variable\.other\.quoted\.double\.sql/], // a quoted name, not the keyword
    ['unnest', FN],
    ["'1'", /string\.quoted\.single\.sql/],
  ],
  spark: [
    ['file_format', /variable\.parameter\.jinja/],
    ['BROADCAST', /comment\.block\.sql/], // a query hint is a block comment
    ['struct', TYPE],
    ['int,', TYPE],
    ['lateral', KW],
    ['view', KW],
    ['explode', FN],
    ['rlike', KW],
    ['distribute', KW],
    ['sort', KW],
  ],
  clickhouse: [
    ['engine', /variable\.parameter\.jinja/],
    ["it's documented", /comment\.line\.number-sign\.sql/],
    ['toStartOfDay', FN],
    ['CAST', KW],
    ['Nullable', TYPE],
    ['Decimal', TYPE],
    ['UInt64', TYPE],
    ['DateTime64', TYPE],
    ['LowCardinality', TYPE],
    ['arrayMap', FN],
    ['final', KW],
    ['join tags', KW], // 'array' in ARRAY JOIN keeps its type color
    ['prewhere', KW],
    ['settings', KW],
  ],
}

for (const [warehouse, checks] of Object.entries(WAREHOUSES)) {
  test(`warehouse: ${warehouse}`, async () => {
    const l = await tokenizeFixture('source.sql.dbt', `warehouses/${warehouse}.sql`)
    for (const [needle, scope, not] of checks) (not ? isNot : is)(l, needle, scope)
    // Nothing is left open: the last line is a plain top-level comment.
    assert.equal(scopesOf(l, '-- end of fixture'), 'source.sql.dbt comment.line.double-dash.sql')
  })
}

// dbt property files can have any name, so the dbt YAML syntax claims all YAML. These files are not
// dbt: they must still color as plain YAML, and nothing may stay open to the last line.
test('non-dbt YAML: plain YAML, and {{ }} / ${{ }} that are not dbt', async () => {
  const g = await tokenizeFixture('source.yaml.dbt', 'other/non_dbt.yaml')
  is(g, '%YAML', /keyword\.other\.directive\.yaml/)
  is(g, 'web-${environment}', /string\.unquoted\.plain\.out\.yaml/)
  is(g, 'macos', /string\.unquoted\.plain\.in\.yaml/)
  is(g, '${»{', /keyword\.other\.delimiter\.expression\.jinja/) // `${{ }}` gets the Jinja colors
  is(g, 'start_time', /string\.quoted\.double\.yaml.*meta\.embedded\.expression\.jinja/)
  is(g, 'run-tests', /string\.unquoted\.block\.yaml/)
  isNot(g, '# not a YAML comment', /comment/)
  is(g, 'RESULT_VALUE', /string\.unquoted\.block\.yaml.*meta\.embedded\.expression\.jinja/)
  is(g, 'Owner: platform team', /string\.unquoted\.block\.yaml$/) // the {{ }} closed on the line before
  is(g, '<<', /entity\.name\.tag\.yaml/)
  is(g, '*defaults', /entity\.name\.type\.alias\.yaml/)
  is(g, '{app: »web', /string\.unquoted\.plain\.in\.yaml/) // flow value, not part of the next key
  is(g, 'tier', /entity\.name\.tag\.yaml/)
  is(g, 'key: value inside', /string\.unquoted\.block\.yaml/)
  is(g, '"spaced key"', /entity\.name\.tag\.yaml/)
  is(g, 'second_document', /entity\.name\.tag\.yaml/) // the second document after `...` and `---`
  is(g, '!!str', /storage\.type\.tag\.yaml/)
  assert.equal(scopesOf(g, '# end of fixture'), 'source.yaml.dbt comment.line.number-sign.yaml')
})

// Every reserved word and type in the official docs of each warehouse (scripts/reference/*.json)
// gets a color, except the documented column-name words in scripts/not-colored.json.
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const NOT_COLORED = new Set(json('../scripts/not-colored.json').words)
const COLORED = /keyword\.other\.sql|storage\.type\.sql|constant\.language\.sql/
const scopeAt = (grammar, line, at) =>
  grammar.tokenizeLine(line, vsctm.INITIAL).tokens.find((t) => t.startIndex <= at && at < t.endIndex).scopes.join(' ')

for (const file of readdirSync(new URL('../scripts/reference/', import.meta.url))) {
  const ref = json(`../scripts/reference/${file}`)
  test(`official words: ${ref.warehouse}`, async () => {
    const grammar = await registry.loadGrammar('source.sql.dbt')
    const words = [...ref.reserved, ...ref.types].filter((w) => /^[a-z_][a-z0-9_]*$/.test(w))
    const missed = words.filter((w) => !NOT_COLORED.has(w) && !COLORED.test(scopeAt(grammar, `select ${w} x`, 7)))
    assert.deepEqual(missed, [], `${ref.warehouse}: official words without a color`)
    const colored = words.filter((w) => NOT_COLORED.has(w) && COLORED.test(scopeAt(grammar, `select ${w} x`, 7)))
    assert.deepEqual(colored, [], `${ref.warehouse}: words in not-colored.json got a color`)
    for (const type of ref.multiword_types) {
      const line = `cast(x as ${type.toUpperCase()})`
      const scope = scopeAt(grammar, line, line.length - 2) // the last word of the type
      assert.match(scope, /storage\.type\.sql/, `${ref.warehouse}: ${type}`)
    }
  })
}

test('manifest: dbt YAML claims all YAML, plus the fixed dbt names', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url)))
  const yaml = manifest.contributes.syntaxes.find((s) => s.id === 'dbt-yaml')
  assert.deepEqual(yaml.extensions, ['.yml', '.yaml'])
  // A filename beats an extension, so these stay dbt YAML if another plugin also claims .yml.
  assert.deepEqual(yaml.filenames, [
    'dbt_project.yml', 'profiles.yml', 'packages.yml', 'dependencies.yml', 'selectors.yml', 'catalogs.yml', 'dbt_cloud.yml',
  ])
})

// Catalog images: Orca drops a release whose listed images are missing or break these limits
// (docs/reference/plugin-manifest.md in the Orca repository).
// shortcut: reads PNG sizes only; add a JPEG or WEBP reader when the manifest lists one.
function pngSize(path) {
  const bytes = readFileSync(new URL(`../${path}`, import.meta.url))
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG', `${path}: only PNG is checked`)
  return { kb: bytes.length / 1024, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

test('manifest: catalog images exist and fit the Orca limits', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url)))
  const icon = pngSize(manifest.icon)
  assert.ok(icon.width === icon.height && icon.width >= 128 && icon.kb <= 256, `icon: ${JSON.stringify(icon)}`)

  const cover = pngSize(manifest.cover.path)
  assert.ok(manifest.cover.alt, 'cover: alt text is required')
  assert.ok(cover.width >= 800 && cover.height >= 500 && cover.kb <= 1024, `cover: ${JSON.stringify(cover)}`)

  assert.ok(manifest.screenshots.length <= 6, 'at most 6 screenshots')
  let totalKb = 0
  for (const shot of manifest.screenshots) {
    const size = pngSize(shot.path)
    assert.ok(shot.alt, `${shot.path}: alt text is required`)
    assert.ok(size.width >= 1280 && size.height >= 800 && size.kb <= 1536, `${shot.path}: ${JSON.stringify(size)}`)
    totalKb += size.kb
  }
  assert.ok(totalKb <= 8 * 1024, `screenshots: ${totalKb} KB, at most 8 MB`)
})
