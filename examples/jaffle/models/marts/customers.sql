-- Try it here:
--   * completion:  type  {{ ref(  and  {{ source(  and  {{ cents
--   * go-to-def / hover:  put the cursor on a ref()/source() below
--   * diagnostics:  the last line references a model that does not exist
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
left join payments on true

-- broken ref (expect a red squiggle):
-- select * from {{ ref('does_not_exist') }}
