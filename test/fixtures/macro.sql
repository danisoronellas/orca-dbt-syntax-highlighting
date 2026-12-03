{# A custom schema per environment. #}
{% macro generate_schema_name(custom_schema_name, node) -%}
    {%- set default_schema = target.schema -%}
    {%- if custom_schema_name is none -%}
        {{ default_schema }}
    {%- else -%}
        {{ default_schema }}_{{ custom_schema_name | trim }}
    {%- endif -%}
{%- endmacro %}

{% macro get_status_values(relation) %}
    {% call statement('status_values', fetch_result=True) %}
        select distinct status from {{ relation }} where status is not null
    {% endcall %}
    {% do log('read the status values', info=True) %}
    {{ return(load_result('status_values').table.columns[0].values()) }}
{% endmacro %}

{% macro cents_to_dollars(column_name, scale=2) %}
    {{ return(adapter.dispatch('cents_to_dollars', 'my_package')(column_name, scale)) }}
{% endmacro %}

{% macro default__cents_to_dollars(column_name, scale) %}
    {% for col in ['a', 'b'] %}
        {{ col }}{% if not loop.last %},{% endif %}
    {% endfor %}
    round({{ column_name }} / 100, {{ scale }})
{% endmacro %}
-- end of fixture
