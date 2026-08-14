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

-- The line below refs a model that isn't in the manifest, so it gets a red
-- squiggle. Delete it to clear the diagnostic. (Refs inside comments like this
-- one are correctly ignored.)
union all
select * from {{ ref('does_not_exist') }}
