{{ config(
    materialized='incremental',
    partition_by={'field': 'event_date', 'data_type': 'date', 'granularity': 'day'},
    cluster_by=['customer_id']
) }}

select
    * except (raw_payload) replace (upper(country) as country),
    safe_cast(amount as numeric) as amount,
    cast(id as int64) as id,
    struct(a as x, b as y) as pair,
    array_agg(distinct sku ignore nulls) as skus,
    r'^\d+$' as pattern,
    """triple
quoted""" as long_text,
    b'bytes' as raw
from `{{ target.project }}.analytics.events`
cross join unnest(items) as item
where _partitiontime >= timestamp_sub(current_timestamp(), interval 3 day)
{% if is_incremental() %}
  and event_date > (select max(event_date) from {{ this }})
{% endif %}
-- end of fixture
