select order_id, order_total, net_revenue
from {{ ref('fct_orders') }}
where net_revenue < 0 or net_revenue > order_total
