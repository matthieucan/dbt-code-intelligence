select
    payment_method,
    count(*) as payment_attempts,
    count(*) filter (where status = 'refunded') as refunds,
    {{ cents_to_dollars("sum(" ~ signed_payment('status', 'amount_cents') ~ ")") }} as net_payments
from {{ ref('stg_payments') }}
group by payment_method
