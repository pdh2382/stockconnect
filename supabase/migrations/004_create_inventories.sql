CREATE TABLE public.inventories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    company_id UUID NOT NULL
        REFERENCES public.companies(id)
        ON DELETE CASCADE,

    part_id UUID NOT NULL
        REFERENCES public.parts(id)
        ON DELETE RESTRICT,

    quantity INTEGER NOT NULL DEFAULT 0
        CHECK (quantity >= 0),

    is_for_sale BOOLEAN NOT NULL DEFAULT FALSE,
    is_for_rent BOOLEAN NOT NULL DEFAULT FALSE,

    sale_price INTEGER CHECK (sale_price >= 0),
    rental_price INTEGER CHECK (rental_price >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, part_id),

    CHECK (NOT is_for_sale OR sale_price IS NOT NULL),
    CHECK (NOT is_for_rent OR rental_price IS NOT NULL)
);

ALTER TABLE public.inventories
ENABLE ROW LEVEL SECURITY;