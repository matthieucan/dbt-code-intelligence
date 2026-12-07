-- Try it here:
--   * completion: start typing a ref(), source(), or cents_to_dollars() call
--   * go-to-def / hover:  put the cursor on a ref()/source() below
with base as (
    select * from {{ ref('stg_customers') }}
),

payments as (
    select * from {{ source('stripe', 'payments') }}
)

select
    base.customer_id,
    base.first_name,
    {{ cents_to_dollars('payments.amount') }} as amount_usd
from base
left join payments on payments.payment_id = base.customer_id
