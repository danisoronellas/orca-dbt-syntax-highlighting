{{ config(materialized='table') }}

SELECT
    Order_Id,
    CAST(Amount AS DECIMAL(10, 2)) AS Amount,
    Coalesce(Status, 'unknown') AS Status,
    COUNT(*) OVER (PARTITION BY Customer_Id) AS Orders_Per_Customer,
    1.5E3 AS Big_Number,
    TRUE AS Is_Active,
    Null AS Nothing
FROM {{ ref('orders') }}
Where Amount > 0
Group By 1, 2, 3
-- end of fixture
