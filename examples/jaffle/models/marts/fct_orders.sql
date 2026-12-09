-- Explore the order-to-revenue graph from this model.
-- Try completion or hover inside a ref(), then follow a parent or child in Lineage.
with orders as (
    select * from {{ ref('stg_orders') }}
),

items as (
    select * from {{ ref('int_order_items_by_order') }}
),

payments as (
    select * from {{ ref('int_payments_by_order') }}
)

select
    orders.order_id,
    orders.customer_id,
    orders.order_date,
    orders.status,
    coalesce(items.item_count, 0) as item_count,
    {{ cents_to_dollars('coalesce(items.order_total_cents, 0)') }} as order_total,
    {{ cents_to_dollars('coalesce(payments.net_payment_cents, 0)') }} as net_revenue,
    coalesce(payments.payment_attempts, 0) as payment_attempts
from orders
left join items using (order_id)
left join payments using (order_id)
