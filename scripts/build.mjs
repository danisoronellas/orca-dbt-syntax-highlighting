// Writes syntaxes/*.tmLanguage.json from the readable regexes below. Edit here, then `npm run build`.
// Orca colors scopes by prefix (see CONTRIBUTING.md "Scope names"): keys are entity.name.tag, dbt built-ins
// support.variable, keywords keyword.*, and plain function names stay uncolored in built-in themes.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const r = String.raw
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const YAML = 'source.yaml.dbt'
const SQL = 'source.sql.dbt'
const words = (list, flags = '') => `${flags}\\b(?:${list.join('|')})\\b`

// ---------------------------------------------------------------- Jinja

const DBT_BUILTINS = [
  'ref', 'source', 'config', 'var', 'env_var', 'doc', 'is_incremental', 'this', 'target', 'adapter',
  'run_query', 'log', 'return', 'exceptions', 'statement', 'load_result', 'execute', 'graph', 'model',
  'modules', 'fromjson', 'tojson', 'fromyaml', 'toyaml', 'zip', 'invocation_id', 'run_started_at',
  'flags', 'selected_resources', 'project_name', 'builtins', 'api', 'dbt', 'local_md5', 'print',
  'caller', 'loop', 'varargs', 'kwargs',
]

// The Jinja rules. `lineCapped` (inside a quoted string) also ends a block at a quote or the line
// end, so a literal '{{' or '{#' in plain SQL cannot swallow the closing quote and the rest of the
// file. applyEndPatternLast lets a Jinja string such as `'{{ var('x') }}'` take its quote first.
function jinjaBlocks(lineCapped) {
  const end = (re) => (lineCapped ? { end: `${re}|(?=['"\`])|$`, applyEndPatternLast: 1 } : { end: re })
  return [
    { name: 'comment.block.jinja', begin: r`\{#`, ...end(r`#\}`) },
    {
      name: 'meta.embedded.block.jinja',
      begin: r`(\{%[-+]?)\s*(\w+)?`,
      beginCaptures: {
        1: { name: 'keyword.other.delimiter.tag.jinja' },
        2: { name: 'keyword.control.jinja' },
      },
      ...end(r`[-+]?%\}`),
      endCaptures: { 0: { name: 'keyword.other.delimiter.tag.jinja' } },
      patterns: [{ include: '#jinja-expr' }],
    },
    {
      name: 'meta.embedded.expression.jinja',
      begin: r`\{\{[-+]?`,
      beginCaptures: { 0: { name: 'keyword.other.delimiter.expression.jinja' } },
      ...end(r`[-+]?\}\}`),
      endCaptures: { 0: { name: 'keyword.other.delimiter.expression.jinja' } },
      patterns: [{ include: '#jinja-expr' }],
    },
  ]
}

// Copied into each grammar's repository, so no grammar depends on another one for Jinja. Scope names
// follow VS Code's Better Jinja grammar, so Jinja themes color dbt Jinja the same way as .j2 templates.
const JINJA_REPO = {
  jinja: { patterns: jinjaBlocks(false) },
  'jinja-in-string': { patterns: jinjaBlocks(true) },
  'jinja-expr': {
      patterns: [
        { name: 'string.quoted.double.jinja', match: r`"(?:[^"\\]|\\.)*"` },
        { name: 'string.quoted.single.jinja', match: r`'(?:[^'\\]|\\.)*'` },
        // A dict literal: its own braces keep `{'a': {'b': 1}}` from closing the `{{ }}` early.
        { begin: r`\{`, end: r`\}`, patterns: [{ include: '#jinja-expr' }] },
        { name: 'constant.numeric.jinja', match: r`\b\d+(?:\.\d+)?\b` },
        { name: 'constant.language.jinja', match: words(['true', 'false', 'none', 'True', 'False', 'None']) },
        {
          name: 'keyword.control.jinja',
          match: words(['if', 'elif', 'else', 'for', 'in', 'recursive', 'with', 'without', 'context', 'import', 'from', 'as', 'set']),
        },
        { name: 'keyword.control.jinja', match: words(['and', 'or', 'not', 'is']) },
        {
          match: r`\b([A-Za-z_]\w*)\s*(=)(?!=)`,
          captures: { 1: { name: 'variable.parameter.jinja' }, 2: { name: 'keyword.operator.assignment.jinja' } },
        },
        { name: 'support.variable.dbt', match: words(DBT_BUILTINS) },
        {
          match: r`(\|)\s*([A-Za-z_]\w*)`,
          captures: { 1: { name: 'keyword.operator.filter.jinja' }, 2: { name: 'entity.name.type.filter.jinja' } },
        },
        { name: 'entity.name.function.jinja', match: r`\b[A-Za-z_]\w*(?=\s*\()` },
        // Never take the first character of a closing `%}`, `-%}` or `-}}`: with applyEndPatternLast
        // (line-capped blocks) the operator would win and the block would not close.
        { name: 'keyword.operator.jinja', match: r`==|!=|<=|>=|[-+](?!%\}|\}\})|%(?!\})|[<>*/~]` },
      ],
  },
}


// ---------------------------------------------------------------- YAML

// A mapping key: quoted, or plain (cannot start with an indicator character).
const KEY = r`(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"\[\]{},&*!|>%@` + '`' + r`:?\-][^:#]*?|[?:\-][^\s:#][^:#]*?)`
const FLOW_KEY = r`(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"\[\]{},&*!|>%@` + '`' + r`:?\-][^:#,\[\]{}]*?|[?:\-][^\s:#,\[\]{}][^:#,\[\]{}]*?)`
// What may follow a block scalar key: anchor, tag, the indicator (| or >), a comment.
const BLOCK_TAIL = r`(?:(&\S+)[ \t]+)?(?:(!\S*)[ \t]+)?([|>][-+1-9]*)[ \t]*(#.*)?$`
// Before a scalar: line start, whitespace or flow punctuation, so `xyes` or `a-1` never match.
const AT_SCALAR = r`(?<![^\s\[{,])`
const SCALAR_END = r`(?=[ \t]*(?:$|#|[,\]}]))`

const tag = { name: 'entity.name.tag.yaml' }
const colon = { name: 'punctuation.separator.key-value.mapping.yaml' }
const dash = { name: 'punctuation.definition.block.sequence.item.yaml' }
const blockTailCaptures = (first) => ({
  [first]: { name: 'entity.name.type.anchor.yaml' },
  [first + 1]: { name: 'storage.type.tag.yaml' },
  [first + 2]: { name: 'keyword.control.flow.block-scalar.yaml' },
  [first + 3]: { name: 'comment.line.number-sign.yaml' },
})

// Block scalars (`key: |`, `- key: >-`, `- |`). The body is every following line indented deeper
// than the key; `\1 \3` rebuilds the key's column on a `- key:` line (the space stands for the dash).
function blockScalars(keyPattern, keyScope, bodyName, bodyPatterns) {
  return [
    {
      begin: `^([ \\t]*)(-)([ \\t]+)(${keyPattern})[ \\t]*(:)[ \\t]+${BLOCK_TAIL}`,
      beginCaptures: { 2: dash, 4: keyScope, 5: colon, ...blockTailCaptures(6) },
      end: r`^(?![ \t]*$|\1 \3[ \t]+\S)`,
      contentName: bodyName,
      patterns: bodyPatterns,
    },
    {
      begin: `^([ \\t]*)(?:(-)[ \\t]+)?(?:(${keyPattern})[ \\t]*(:)[ \\t]+)?${BLOCK_TAIL}`,
      beginCaptures: { 2: dash, 3: keyScope, 4: colon, ...blockTailCaptures(5) },
      end: r`^(?![ \t]*$|\1[ \t]+\S)`,
      contentName: bodyName,
      patterns: bodyPatterns,
    },
  ]
}

// A block scalar body from its first line on. YAML sets the body indentation from that first line,
// so `\1` (its indentation) holds for every body line, and `while` ends the body with the block.
const blockBody = (firstLine, name, patterns) => ({
  begin: `^([ \\t]+)(?=${firstLine})`,
  while: r`^(?:[ \t]*$|\1)`,
  name,
  patterns,
})

// Unit test fixture `rows: |` (dbt `format: sql`): SQL when the body starts with `select` or `with`.
// A grammar cannot read the `format:` key, so a csv body (`id,name`) stays a plain block string.
// No body scope (`undefined` drops `contentName`): each body rule sets its own.
const UNIT_TEST_ROWS = blockScalars('rows', tag, undefined, [
  blockBody(r`(?i:select|with)\b`, 'meta.embedded.sql', [{ include: '#sql' }]),
  blockBody(r`\S`, 'string.unquoted.block.yaml', [{ include: '#jinja' }]),
])

const yaml = {
  scopeName: YAML,
  patterns: [
    { include: '#comment' },
    { name: 'keyword.control.document.yaml', match: r`^(?:---|\.\.\.)(?=[ \t]|$)` },
    { name: 'keyword.other.directive.yaml', match: r`^%.*$` },
    ...UNIT_TEST_ROWS,
    ...blockScalars(KEY, tag, 'string.unquoted.block.yaml', [{ include: '#jinja' }]),
    { include: '#jinja' },
    { include: '#key' },
    { match: r`(?:^|(?<=[ \t]))(-)(?=[ \t]|$)`, captures: { 1: dash } },
    { include: '#flow' },
    { include: '#node' },
    {
      // A plain scalar runs to the end of the line or a ` #` comment, and may hold Jinja.
      name: 'string.unquoted.plain.out.yaml',
      begin: r`[^\s#'"\[\]{},&*!|>%@` + '`' + r`\-?:]|[\-?:](?=\S)`,
      end: r`(?=[ \t]+#|[ \t]*$)`,
      patterns: [{ include: '#jinja-in-string' }],
    },
  ],
  repository: {
    ...JINJA_REPO,
    comment: { name: 'comment.line.number-sign.yaml', match: r`(?:^|(?<=[ \t]))#.*$` },
    key: {
      match: `(?:^|(?<=[\\s\\[{,]))(${KEY})[ \\t]*(:)(?=[ \\t]|$)`,
      captures: { 1: tag, 2: colon },
    },
    // Inside `{ }` and `[ ]` a plain key stops at flow punctuation: `{a: b, c: d}` has keys a and c.
    'flow-key': {
      match: `(?:^|(?<=[\\s\\[{,]))(${FLOW_KEY})[ \\t]*(:)(?=[ \\t]|$)`,
      captures: { 1: tag, 2: colon },
    },
    node: {
      patterns: [
        { name: 'entity.name.type.anchor.yaml', match: r`&[^\s,\[\]{}]+` },
        { name: 'entity.name.type.alias.yaml', match: r`\*[^\s,\[\]{}]+` },
        { name: 'storage.type.tag.yaml', match: r`!(?:<[^>]*>|[\w!.\-/%:]*)` },
        {
          name: 'string.quoted.double.yaml',
          begin: '"',
          end: '"',
          patterns: [{ name: 'constant.character.escape.yaml', match: r`\\.` }, { include: '#jinja-in-string' }],
        },
        {
          name: 'string.quoted.single.yaml',
          begin: "'",
          end: "'(?!')",
          patterns: [{ name: 'constant.character.escape.yaml', match: "''" }, { include: '#jinja-in-string' }],
        },
        {
          // YAML 1.1 booleans too: dbt reads YAML with PyYAML, where yes/no/on/off are booleans.
          name: 'constant.language.boolean.yaml',
          match: `${AT_SCALAR}(?:true|True|TRUE|false|False|FALSE|yes|Yes|YES|no|No|NO|on|On|ON|off|Off|OFF)${SCALAR_END}`,
        },
        { name: 'constant.language.null.yaml', match: `${AT_SCALAR}(?:null|Null|NULL|~)${SCALAR_END}` },
        {
          name: 'constant.numeric.yaml',
          match:
            AT_SCALAR +
            r`(?:[-+]?(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|0x[0-9a-fA-F_]+|0o[0-7_]+|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))` +
            SCALAR_END,
        },
      ],
    },
    flow: {
      patterns: [
        {
          begin: r`\[`,
          end: r`\]`,
          beginCaptures: { 0: { name: 'punctuation.definition.sequence.begin.yaml' } },
          endCaptures: { 0: { name: 'punctuation.definition.sequence.end.yaml' } },
          patterns: [{ include: '#flow-content' }],
        },
        {
          begin: r`\{`,
          end: r`\}`,
          beginCaptures: { 0: { name: 'punctuation.definition.mapping.begin.yaml' } },
          endCaptures: { 0: { name: 'punctuation.definition.mapping.end.yaml' } },
          patterns: [{ include: '#flow-content' }],
        },
      ],
    },
    'flow-content': {
      patterns: [
        { include: '#comment' },
        { include: '#jinja' },
        { include: '#flow' },
        { include: '#flow-key' },
        { name: 'punctuation.separator.yaml', match: ',' },
        { include: '#node' },
        {
          name: 'string.unquoted.plain.in.yaml',
          match: r`(?:[^\s#'"\[\]{},&*!|>%@` + '`' + r`\-?:]|[\-?:](?=[^\s,\]}]))[^,\[\]{}#]*?(?=[ \t]*(?:[,\]}]|#|$))`,
        },
      ],
    },
  },
}

// ---------------------------------------------------------------- SQL (Databricks flavour)

const SQL_KEYWORDS = [
  'select', 'from', 'where', 'group', 'by', 'order', 'having', 'limit', 'offset', 'qualify', 'join',
  'inner', 'left', 'right', 'full', 'outer', 'cross', 'semi', 'anti', 'lateral', 'natural', 'on',
  'using', 'as', 'and', 'or', 'not', 'in', 'is', 'like', 'ilike', 'rlike', 'regexp', 'between',
  'exists', 'any', 'some', 'all', 'distinct', 'case', 'when', 'then', 'else', 'end', 'union',
  'intersect', 'except', 'minus', 'with', 'recursive', 'create', 'replace', 'table', 'view',
  'temporary', 'temp', 'materialized', 'insert', 'into', 'overwrite', 'values', 'update', 'set',
  'delete', 'merge', 'matched', 'drop', 'alter', 'add', 'column', 'columns', 'rename', 'to',
  'partition', 'partitioned', 'clustered', 'cluster', 'distribute', 'sort', 'sorted', 'asc', 'desc',
  'nulls', 'first', 'last', 'over', 'window', 'rows', 'range', 'unbounded', 'preceding', 'following',
  'current', 'row', 'pivot', 'unpivot', 'for', 'if', 'cast', 'try_cast', 'interval', 'comment',
  'tblproperties', 'location', 'describe', 'show', 'grant', 'revoke', 'use', 'database', 'schema',
  'catalog', 'filter', 'within', 'escape', 'collate', 'returns', 'return', 'function', 'language',
  'metrics', 'truncate', 'optimize', 'zorder', 'vacuum', 'analyze', 'compute', 'statistics',
  'primary', 'key', 'foreign', 'references', 'constraint', 'default', 'generated', 'always',
  'identity', 'explain', 'exclude',
  // MySQL, SQL Server, ClickHouse, Spark
  'unsigned', 'duplicate', 'straight_join', 'apply', 'final', 'prewhere', 'settings', 'global',
  'engine', 'ttl', 'stored', 'options',
  // Snowflake, BigQuery, Postgres, Redshift, DuckDB
  'returning', 'sample', 'tablesample', 'asof', 'match_recognize', 'connect', 'start', 'transient',
  'secure', 'clone', 'copy', 'stage', 'procedure', 'declare', 'begin', 'commit', 'rollback',
  'transaction', 'call', 'execute', 'immediate', 'while', 'loop', 'elseif', 'top', 'ignore', 'respect',
  'grouping', 'sets', 'cube', 'rollup', 'fetch', 'next', 'only', 'ties', 'unique', 'index', 'sequence',
  'cascade', 'restrict', 'refresh', 'concurrently', 'unlogged', 'volatile', 'immutable', 'stable',
]
const SQL_TYPES = [
  'bigint', 'binary', 'boolean', 'date', 'decimal', 'dec', 'double', 'float', 'int', 'integer',
  'smallint', 'string', 'timestamp', 'timestamp_ltz', 'timestamp_ntz', 'tinyint', 'varchar', 'char',
  'array', 'map', 'struct', 'variant', 'void', 'long', 'short', 'byte', 'real', 'numeric',
  // Snowflake, BigQuery, Postgres, Redshift, DuckDB
  'text', 'number', 'int64', 'float64', 'bignumeric', 'bool', 'bytes', 'geography', 'geometry', 'json',
  'jsonb', 'object', 'uuid', 'timestamptz', 'timestamp_tz', 'datetime', 'time', 'timetz', 'serial',
  'bigserial', 'money', 'super', 'varbinary', 'nvarchar', 'nchar', 'float4', 'float8', 'int2', 'int4',
  'int8', 'hugeint', 'blob',
  // SQL Server, MySQL, ClickHouse
  'datetime2', 'datetimeoffset', 'smalldatetime', 'uniqueidentifier', 'bit', 'ntext', 'mediumint',
  'tinytext', 'mediumtext', 'longtext', 'enum', 'uint8', 'uint16', 'uint32', 'uint64', 'uint128',
  'uint256', 'int16', 'int32', 'int128', 'int256', 'float32', 'datetime64', 'date32', 'decimal32',
  'decimal64', 'decimal128', 'fixedstring', 'nullable', 'lowcardinality', 'ipv4', 'ipv6',
]
// The official reserved words and type names of each warehouse (scripts/reference/*.json, with
// their source URLs) join the lists above. Non-reserved keywords stay out: many are column names.
const REFERENCE = readdirSync(new URL('reference/', import.meta.url)).map((f) => json(`reference/${f}`))
const NOT_COLORED = new Set(json('not-colored.json').words)
const IDENT = /^[a-z_][a-z0-9_]*$/
const merge = (base, key) =>
  [...new Set([...base, ...REFERENCE.flatMap((ref) => ref[key])])].filter((w) => IDENT.test(w) && !NOT_COLORED.has(w))
// The three lists do not overlap. A reserved word that is also a type (`decimal`) is a type, unless
// the hand-made list above makes it a keyword (`interval`).
const TYPES = merge(SQL_TYPES, 'types').filter((w) => !SQL_KEYWORDS.includes(w))
const KEYWORDS = merge(SQL_KEYWORDS, 'reserved').filter((w) => !TYPES.includes(w))
// Many official reserved words are also functions (`nullif`, `listagg`): before `(` they are calls.
const RESERVED_FUNCTIONS = KEYWORDS.filter((w) => !SQL_KEYWORDS.includes(w))
// Longest first: the first alternative wins, so `national char` must not hide `national char varying`.
const MULTIWORD_TYPES = [...new Set(REFERENCE.flatMap((ref) => ref.multiword_types))]
  .sort((a, b) => b.length - a.length)
  .map((t) => t.replace(/ /g, r`\s+`))

// SQL-valued keys of a metric view: dimension/measure `expr`, join `on`, top-level `filter`.
const MV_SQL_KEY = r`expr|filter|on|'on'|"on"`

const sql = {
  scopeName: SQL,
  patterns: [{ include: '#jinja' }, { include: '#metric-view' }, { include: '#sql' }],
  repository: {
    ...JINJA_REPO,
    // dbt-databricks metric view: a YAML body that starts at `version:` and runs to the end of the file.
    'metric-view': {
      name: 'meta.embedded.metric-view.yaml',
      begin: r`^(?=version[ \t]*:)`,
      end: r`(?!)`,
      patterns: [
        ...blockScalars(MV_SQL_KEY, tag, 'meta.embedded.sql', [{ include: '#sql' }]),
        {
          begin: `(?:^|(?<=[ \\t]))(${MV_SQL_KEY})[ \\t]*(:)[ \\t]+(?=[^|>\\s"'#])`,
          beginCaptures: { 1: tag, 2: colon },
          end: '$',
          contentName: 'meta.embedded.sql',
          patterns: [{ include: '#sql' }],
        },
        { include: YAML },
      ],
    },
    sql: {
      patterns: [
        { include: '#jinja' },
        { name: 'comment.line.double-dash.sql', match: r`--.*$` },
        // MySQL, ClickHouse and BigQuery `#` comments: at the line start, or `# ` after a space.
        // Postgres `#>>`, `#>`, `#-` and SQL Server `#temp` stay operators; Postgres XOR `a # b` does not.
        { name: 'comment.line.number-sign.sql', match: r`^[ \t]*#(?![>#\-]).*$|(?<=[ \t])#(?=[ \t]).*$` },
        { name: 'comment.block.sql', begin: r`/\*`, end: r`\*/` },
        {
          name: 'string.quoted.single.sql',
          begin: "'",
          end: "'",
          patterns: [{ name: 'constant.character.escape.sql', match: r`''|\\.` }, { include: '#jinja-in-string' }],
        },
        {
          // ANSI: double quotes delimit identifiers (Snowflake, Postgres, Redshift, DuckDB).
          name: 'variable.other.quoted.double.sql',
          begin: '"',
          end: '"',
          patterns: [{ name: 'constant.character.escape.sql', match: '""' }, { include: '#jinja-in-string' }],
        },
        // Backtick names (Databricks, BigQuery) and dollar bodies can hold Jinja: dbt renders it first.
        { name: 'variable.other.quoted.sql', begin: '`', end: '`', patterns: [{ include: '#jinja-in-string' }] },
        // Dollar-quoted body: Snowflake and Postgres functions and procedures, `$$ ... $$` or `$tag$ ... $tag$`.
        { name: 'string.quoted.other.dollar.sql', begin: r`\$(\w*)\$`, end: r`\$\1\$`, patterns: [{ include: '#jinja-in-string' }] },
        {
          name: 'constant.numeric.sql',
          match: r`(?i)(?<![\w.])(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?(?:bd|[lsydf])?\b`,
        },
        { name: 'constant.language.sql', match: words(['true', 'false', 'null'], '(?i)') },
        { name: 'storage.type.sql', match: words(MULTIWORD_TYPES, '(?i)') }, // `double precision`
        { name: 'support.function.sql', match: `${words(RESERVED_FUNCTIONS, '(?i)')}(?=\\()` },
        { name: 'keyword.other.sql', match: words(KEYWORDS, '(?i)') },
        { name: 'storage.type.sql', match: words(TYPES, '(?i)') },
        // A call has no space before `(`: `events (a, b)` in `create table` / `insert into` is a table.
        { name: 'support.function.sql', match: r`\b[A-Za-z_]\w*(?=\()` },
        { name: 'keyword.operator.sql', match: r`<=>|==|!=|<>|>=|<=|\|\||::|->|[-+*/%<>=&|^~!#]` },
      ],
    },
  },
}

// The YAML grammar gets its own copy of the SQL rules for unit test rows, so it does not depend on
// the SQL grammar.
const yamlWithSql = { ...yaml, repository: { ...yaml.repository, sql: sql.repository.sql } }

for (const [file, grammar] of [['dbt-yaml', yamlWithSql], ['dbt-sql', sql]]) {
  writeFileSync(
    new URL(`../syntaxes/${file}.tmLanguage.json`, import.meta.url),
    `${JSON.stringify(grammar, null, 2)}\n`,
  )
}
