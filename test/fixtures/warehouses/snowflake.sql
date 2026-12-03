{{ config(materialized='table', transient=false, cluster_by=['event_date']) }}

select
    e.id,
    e.payload:customer.name::varchar as customer_name,
    f.value:sku::string as sku,
    iff(e.amount > 0, 'credit', 'debit') as direction,
    e.amount::number(38, 2) as amount,
    "Mixed Case Col"
from {{ ref('stg_events') }} as e,
    lateral flatten(input => e.payload:items) as f
where e.created_at >= dateadd(day, -7, current_timestamp())
qualify row_number() over (partition by e.id order by e.created_at desc) = 1

{% call statement('create_udf') %}
create or replace function {{ target.schema }}.scale_it(x number)
returns number
language javascript
as $$
  return X * {{ var('factor') }}; // it's a "comment"
$$;
{% endcall %}
-- end of fixture
