{{ config(materialized='table') }}

select
    * exclude (raw),
    list_transform(tags, x -> upper(x)) as upper_tags,
    {'a': 1, 'b': 2} as struct_literal,
    [1, 2, 3] as list_literal,
    amount::hugeint as big_amount,
    payload->>'$.status' as status
from read_parquet('s3://bucket/{{ var("prefix") }}/*.parquet') as o
asof join prices as p on o.ts >= p.ts
-- end of fixture
