# dbt Syntax Highlighting (unofficial)

An Orca plugin that highlights dbt projects: SQL with Jinja, and YAML with Jinja.

This is a community plugin. dbt Labs did not make it and does not support it. dbt is a trademark of dbt Labs, Inc.

The plugin is content only. It contains grammars and no code, so Orca does not ask for approval.

> [!WARNING]
> **This plugin replaces the Orca highlighting for all `.sql`, `.yml` and `.yaml` files.**
> This includes files that are not part of a dbt project, for example plain SQL scripts, GitHub Actions and Databricks bundles.
> To get the Orca colors back, disable the plugin in Orca.

## Why it replaces all files

Orca selects a grammar by the file name or the extension only. It cannot select a grammar by the folder or by the file content. As a result:

- Every `.sql` file gets the dbt SQL grammar. A plain SQL file has no Jinja, so it looks like normal SQL.
- Every `.yml` and `.yaml` file gets the dbt YAML grammar. dbt lets you give property files any name (`schema.yml`, `_models.yml`, `_orders.yml`). Thus the plugin cannot find them by name.
- A YAML file without `{{ }}` or `{% %}` looks like normal YAML.

## dbt features

| Feature | Example | Where |
| --- | --- | --- |
| Jinja expressions | `{{ ref('orders') }}` | SQL, YAML |
| Jinja statements | `{% if is_incremental() %}`, `{% macro %}`, `{% call statement() %}`, `{% set x = 1 %}` | SQL, YAML |
| Jinja comments | `{# not rendered #}` | SQL, YAML |
| Whitespace control | `{{- x -}}`, `{%- if -%}` | SQL, YAML |
| dbt built-ins | `ref`, `source`, `config`, `var`, `env_var`, `this`, `target`, `is_incremental`, `adapter`, `run_query`, `flags`, `doc` and 27 more | SQL, YAML |
| Config arguments | `{{ config(materialized='incremental', unique_key='id') }}` | SQL |
| Package macros | `{{ dbt_utils.generate_surrogate_key([...]) }}` | SQL |
| Jinja inside strings | `'{{ var("start") }}'`, `` `{{ target.schema }}.orders` ``, `$$ … {{ x }} … $$` | SQL |
| Jinja in quoted YAML values | `where: "{% if flags.FULL_REFRESH %}1=1{% endif %}"` | YAML |
| Databricks metric views | `expr: SUM(amount)`, `filter: status = 'done'` | SQL (Databricks only) |

Not covered:

- Docs blocks (`{% docs %}`) in `.md` files: Orca always keeps its own Markdown grammar.
- Python models (`.py`): Orca keeps its own Python grammar.
- Seeds (`.csv`): seeds contain no Jinja.

## SQL per warehouse

| Warehouse | Reserved words | Data types | Functions | Names, strings and comments |
| --- | :---: | :---: | :---: | :---: |
| Databricks | ✅ | ✅ | ✅ | ✅ |
| Snowflake | ✅ | ✅ | ✅ | ✅ |
| BigQuery | ✅ | ✅ | ✅ | ✅ |
| Postgres | ✅ | ✅ | ✅ | ✅ |
| Redshift | ✅ | ✅ | ✅ | ✅ |
| DuckDB | ✅ | ✅ | ✅ | ✅ |
| MySQL | ✅ | ✅ | ✅ | ✅ |
| SQL Server | ✅ | ✅ | ✅ | ✅ |
| Trino | ✅ | ✅ | ✅ | ✅ |
| Spark | ✅ | ✅ | ✅ | ✅ |
| ClickHouse | ➖ | ✅ | ✅ | ✅ |

✅ supported. ➖ not applicable: ClickHouse has no reserved words.

The reserved words and data types come from the official documentation of each warehouse (`scripts/reference/`). The plugin uses one grammar for all warehouses. Thus a reserved word of one warehouse gets a color in all warehouses. Non-reserved keywords and 16 common column names (`scripts/not-colored.json`) do not get a color.

## Install

You need Orca 1.4.246 or newer.

- **From GitHub:** `orca plugin install <owner>/<repo>`
- **From a local folder:** `orca plugin install <folder>`
- **From Orca:** the plugin is not in the Orca community catalog yet. When it is, open **Settings → Plugins**, search for **dbt Syntax Highlighting** and click **Install**.

If a `.sql` or `.yml` file was open before you installed the plugin, close it and open it again.

To stop the plugin, disable it in **Settings → Plugins**.

## Other Orca plugins

> [!CAUTION]
> Do not enable this plugin together with another plugin that highlights `.sql`, `.yml` or `.yaml` files, for example `pereiraemerson-afk.sql-syntax`.
> Orca does not crash, but it uses only one of the two plugins for these files. Orca selects the plugin by its id, and you cannot change this selection.

These plugins work together with this plugin:

- **`alvarovegaromero.jinja-syntax`** highlights Jinja templates (`.j2`, `.jinja`, `.jinja2`). This plugin does not claim these extensions.
- **`alvarovegaromero.jinja-palettes`** gives themes for Jinja. This plugin uses the same Jinja scope names as `alvarovegaromero.jinja-syntax`. Thus the themes color the Jinja in dbt files the same way as in `.j2` templates.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Known limits

### YAML

- A plain value can continue on the next line. A `key:` on that line gets the key color.
- Complex keys (`? key`) have no special color.
- `yes`, `no`, `on` and `off` get the boolean color, as in PyYAML, which dbt uses. In YAML 1.2, these words are strings.
- GitHub Actions expressions (`${{ }}`) get the Jinja colors.

### SQL

- A reserved word of one warehouse gets a color in all warehouses, for example the ClickHouse `prewhere` in a Databricks file.
- A non-reserved keyword has no color, also when it is used as a keyword. Examples: `day` in `interval 3 day`, and `year` in `extract(year from d)`.
- Double quotes delimit a name (`"Order"`), as in ANSI SQL. In Databricks and BigQuery, `"text"` is a string, but it gets the name color.
- A `#` line comment (MySQL, ClickHouse, BigQuery) must start the line, or have a space before and after it. Thus the Postgres XOR operator `a # b` gets the comment color.
- In the ClickHouse `ARRAY JOIN`, `array` gets the type color.
- The plugin finds a Databricks metric view only when a `version:` line starts at column 0. The metric view continues to the end of the file.
- In a plain SQL string, a literal `{{` or `{#` starts the Jinja color. The Jinja color stops at the closing quote or at the end of the line.
