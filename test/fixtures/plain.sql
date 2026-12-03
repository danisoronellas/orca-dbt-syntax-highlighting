-- A plain SQL script: no dbt and no Jinja. Postgres, Snowflake and BigQuery syntax.
create table if not exists public.events (
    id bigserial primary key,
    payload jsonb,
    tags text[] default '{}',
    amount number(38, 2),
    "Order" integer
);

insert into public.events (payload, tags) values ('{"a": {"b": 1}}', '{x,y}');

select payload #>> '{a,b}' as b, id::text, "Order"
from public.events
where payload->>'a' is not null
qualify row_number() over (partition by id order by id) = 1;

select '{{ not jinja' as literal_line;
select 1 as after_literal;

select col from `my-project.dataset.table` where cast(x as int64) > 0;

create function add_one(x int) returns int language sql as $$ select x + 1 $$;
select 2 as after_dollar;
