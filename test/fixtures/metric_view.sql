{{ config(
        materialized='metric_view',
        meta={'owner': ['analytics']},
        databricks_tags={'domain': 'sales', 'owner': 'analytics'}
    )
}}

version: 1.1

comment: >-
  Order performance: how many orders the store received
  and what the order value was (by day, for each region, to the cent).

source: {{ ref('fct_orders') }}

filter: source.is_test = false AND source.order_date >= '2024-01-01'

joins:
  - name: customer
    source: {{ ref('dim_customers') }}
    'on': source.customer_id = customer.customer_id

dimensions:
  - name: order_date
    expr: source.order_date
    display_name: Order date
    synonyms: [date, day, purchase date]
    comment: >-
      Calendar date of the order, in the time zone of the store.
    format:
      type: date
      date_format: year_month_day

measures:
  - name: order_count
    expr: COUNT(CASE WHEN source.status = 'completed' THEN 1 END)
  - expr: SUM(source.amount)
    name: revenue
  - comment: |
      Free text with and, for, to.
    name: commented
  - name: average_order_value
    expr: |
      MEASURE(revenue)
        / NULLIF(MEASURE(order_count), 0)
    format:
      type: currency
