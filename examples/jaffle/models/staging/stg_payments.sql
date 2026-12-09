-- depends_on: {{ ref('payments') }}
select payment_id, order_id, payment_method, status, amount as amount_cents
from {{ source('stripe', 'payments') }}
