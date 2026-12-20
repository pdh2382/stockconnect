CREATE TABLE public.companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    business_number TEXT NOT NULL UNIQUE,
    industry TEXT,
    region TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    description TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.companies
ENABLE ROW LEVEL SECURITY;