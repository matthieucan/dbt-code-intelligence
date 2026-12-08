select
    order_id,
    count(*) as payment_attempts,
    sum({{ signed_payment('status', 'amount_cents') }}) as net_payment_cents
from {{ ref('stg_payments') }}
group by order_id
