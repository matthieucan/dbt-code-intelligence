select
    items.order_item_id,
    items.order_id,
    items.product_id,
    products.product_name,
    products.category,
    items.quantity,
    items.quantity * items.unit_price_cents as line_total_cents
from {{ ref('stg_order_items') }} as items
left join {{ ref('stg_products') }} as products using (product_id)
