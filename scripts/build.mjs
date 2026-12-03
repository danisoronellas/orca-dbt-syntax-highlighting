// Writes syntaxes/*.tmLanguage.json from the readable regexes below. Edit here, then `npm run build`.
// Orca colors scopes by prefix (see CONTRIBUTING.md "Scope names"): keys are entity.name.tag, dbt built-ins
// support.variable, keywords keyword.*, and plain function names stay uncolored in built-in themes.
import { writeFileSync } from 'node:fs'

const r = String.raw
const SQL = 'source.sql.dbt'
const words = (list, flags = '') => `${flags}\\b(?:${list.join('|')})\\b`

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
]
const SQL_TYPES = [
  'bigint', 'binary', 'boolean', 'date', 'decimal', 'dec', 'double', 'float', 'int', 'integer',
  'smallint', 'string', 'timestamp', 'timestamp_ltz', 'timestamp_ntz', 'tinyint', 'varchar', 'char',
  'array', 'map', 'struct', 'variant', 'void', 'long', 'short', 'byte', 'real', 'numeric',
]

const sql = {
  scopeName: SQL,
  patterns: [{ include: '#sql' }],
  repository: {
    sql: {
      patterns: [
        { name: 'comment.line.double-dash.sql', match: r`--.*$` },
        { name: 'comment.block.sql', begin: r`/\*`, end: r`\*/` },
        {
          name: 'string.quoted.single.sql',
          begin: "'",
          end: "'",
          patterns: [{ name: 'constant.character.escape.sql', match: r`''|\\.` }],
        },
        {
          // ANSI: double quotes delimit identifiers (Snowflake, Postgres, Redshift, DuckDB).
          name: 'variable.other.quoted.double.sql',
          begin: '"',
          end: '"',
          patterns: [{ name: 'constant.character.escape.sql', match: '""' }],
        },
        // Backtick names: Databricks, BigQuery, MySQL, Spark.
        { name: 'variable.other.quoted.sql', begin: '`', end: '`' },
        {
          name: 'constant.numeric.sql',
          match: r`(?i)(?<![\w.])(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?(?:bd|[lsydf])?\b`,
        },
        { name: 'constant.language.sql', match: words(['true', 'false', 'null'], '(?i)') },
        { name: 'keyword.other.sql', match: words(SQL_KEYWORDS, '(?i)') },
        { name: 'storage.type.sql', match: words(SQL_TYPES, '(?i)') },
        // A call has no space before `(`: `events (a, b)` in `create table` / `insert into` is a table.
        { name: 'support.function.sql', match: r`\b[A-Za-z_]\w*(?=\()` },
        { name: 'keyword.operator.sql', match: r`<=>|==|!=|<>|>=|<=|\|\||::|->|[-+*/%<>=&|^~!#]` },
      ],
    },
  },
}

for (const [file, grammar] of [['dbt-sql', sql]]) {
  writeFileSync(
    new URL(`../syntaxes/${file}.tmLanguage.json`, import.meta.url),
    `${JSON.stringify(grammar, null, 2)}\n`,
  )
}
