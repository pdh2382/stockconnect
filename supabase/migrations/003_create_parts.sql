CREATE TABLE public.parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL,
    part_number TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    category TEXT NOT NULL,

    specifications JSONB NOT NULL DEFAULT '{}',
    description TEXT,
    image_url TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (manufacturer, part_number)
);

ALTER TABLE public.parts
ENABLE ROW LEVEL SECURITY;