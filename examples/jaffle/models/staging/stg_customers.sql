-- depends_on: {{ ref('payments') }}
select
    payment_id as customer_id,
    'first' as first_name
from {{ source('stripe', 'payments') }}
