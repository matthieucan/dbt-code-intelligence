select
    order_id,
    sum(quantity) as item_count,
    sum(line_total_cents) as order_total_cents
from {{ ref('int_order_items') }}
group by order_id
