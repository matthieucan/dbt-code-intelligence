{% macro signed_payment(status_column, amount_column) -%}
    case {{ status_column }}
        when 'captured' then {{ amount_column }}
        when 'refunded' then -{{ amount_column }}
        else 0
    end
{%- endmacro %}
