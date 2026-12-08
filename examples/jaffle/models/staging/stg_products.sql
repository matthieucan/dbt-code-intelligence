-- depends_on: {{ ref('raw_products') }}
select product_id, product_name, category
from {{ source('shop', 'products') }}
