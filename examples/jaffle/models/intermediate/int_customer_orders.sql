select
    customer_id,
    min(order_date) as first_order_date,
    max(order_date) as latest_order_date,
    count(*) as order_count,
    sum(net_revenue) as lifetime_value
from {{ ref('fct_orders') }}
where status = 'completed'
group by customer_id
