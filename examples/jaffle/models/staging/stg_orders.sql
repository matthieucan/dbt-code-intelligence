-- depends_on: {{ ref('raw_orders') }}
select order_id, customer_id, cast(ordered_at as date) as order_date, status
from {{ source('shop', 'orders') }}
