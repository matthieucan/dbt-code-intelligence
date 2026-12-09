select
    order_date,
    count(*) as completed_orders,
    sum(order_total) as gross_order_total,
    sum(net_revenue) as net_revenue
from {{ ref('fct_orders') }}
where status = 'completed'
group by order_date
