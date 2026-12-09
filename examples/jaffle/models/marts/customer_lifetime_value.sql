select
    customers.customer_id,
    customers.first_name,
    customers.last_name,
    customers.order_count,
    coalesce(orders.lifetime_value, 0) as lifetime_value
from {{ ref('customers') }} as customers
left join {{ ref('int_customer_orders') }} as orders using (customer_id)
