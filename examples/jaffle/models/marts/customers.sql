select
    customers.customer_id,
    customers.first_name,
    customers.last_name,
    orders.first_order_date,
    orders.latest_order_date,
    coalesce(orders.order_count, 0) as order_count
from {{ ref('stg_customers') }} as customers
left join {{ ref('int_customer_orders') }} as orders using (customer_id)
