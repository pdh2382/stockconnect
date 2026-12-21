BEGIN;

-- 1. 거래 가능 수량 컬럼 추가
ALTER TABLE public.inventories
ADD COLUMN available_quantity INTEGER
NOT NULL DEFAULT 0;


-- 2. 거래 가능 수량 범위 제한
ALTER TABLE public.inventories
ADD CONSTRAINT inventories_available_quantity_check
CHECK (
    available_quantity >= 0
    AND available_quantity <= quantity
);


-- 3. 컬럼별 의미 명시
COMMENT ON COLUMN public.inventories.quantity
IS '기업이 소유한 전체 부품 수량';

COMMENT ON COLUMN public.inventories.available_quantity
IS '현재 판매 또는 대여 가능한 부품 수량';

COMMENT ON COLUMN public.inventories.sale_price
IS '개당 판매 가격 (KRW)';

COMMENT ON COLUMN public.inventories.rental_price
IS '개당 일일 대여 가격 (KRW)';


-- 4. 재고 조회 성능을 위한 인덱스
CREATE INDEX IF NOT EXISTS idx_inventories_part_id
ON public.inventories (part_id);

COMMIT;