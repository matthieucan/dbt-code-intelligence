with completed_sales as (
    select items.product_id, items.quantity, items.line_total_cents
    from {{ ref('int_order_items') }} as items
    join {{ ref('fct_orders') }} as orders using (order_id)
    where orders.status = 'completed'
)

select
    products.product_id,
    products.product_name,
    products.category,
    coalesce(sum(sales.quantity), 0) as units_sold,
    {{ cents_to_dollars('coalesce(sum(sales.line_total_cents), 0)') }} as gross_sales
from {{ ref('dim_products') }} as products
left join completed_sales as sales using (product_id)
group by products.product_id, products.product_name, products.category
