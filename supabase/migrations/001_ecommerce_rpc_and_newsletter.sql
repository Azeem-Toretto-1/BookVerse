-- ============================================================
-- E-Book Store: Newsletter Table & Secure Order Creation RPC
-- Migration: 001_ecommerce_rpc_and_newsletter.sql
-- Safe & idempotent: preserves existing tables and data.
-- Apply manually in the Supabase SQL Editor.
-- ============================================================

-- ============================================================
-- 1. NEWSLETTER SUBSCRIBERS (Public insert-only, no read exposure)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Restrict table privileges: public users may only INSERT, never SELECT/UPDATE/DELETE
REVOKE ALL ON TABLE public.newsletter_subscribers FROM PUBLIC;
REVOKE ALL ON TABLE public.newsletter_subscribers FROM anon, authenticated;
GRANT INSERT ON TABLE public.newsletter_subscribers TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'newsletter_subscribers'
      AND policyname = 'Allow public newsletter signup'
  ) THEN
    CREATE POLICY "Allow public newsletter signup"
      ON public.newsletter_subscribers
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        email IS NOT NULL
        AND length(trim(email)) BETWEEN 5 AND 254
        AND trim(email) ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
      );
  END IF;
END $$;

-- ============================================================
-- 2. SAFE SCHEMA EXTENSIONS FOR EXISTING `orders` TABLE
-- Existing columns preserved:
--   orders: id, user_id, total_amount, status, payment_status, shipping_address, created_at
--   order_items: id, order_id, book_id, book_title, book_image, quantity, price
-- ============================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS customer_phone TEXT,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS shipping_cost NUMERIC(10, 2);

-- Note: `order_items` already has (id, order_id, book_id, book_title, book_image, quantity, price),
-- so no schema changes are needed on `order_items`.

-- ============================================================
-- 3. SECURE SERVER-SIDE ORDER CREATION RPC
-- ============================================================
-- Drop previous signature if it exists so re-running is clean
DROP FUNCTION IF EXISTS public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB);

CREATE OR REPLACE FUNCTION public.create_order(
  p_customer_name TEXT,
  p_customer_email TEXT,
  p_customer_phone TEXT,
  p_shipping_address TEXT,
  p_shipping_city TEXT,
  p_shipping_postal_code TEXT,
  p_shipping_country TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_order_id UUID;
  v_subtotal NUMERIC(10, 2) := 0;
  v_shipping NUMERIC(10, 2) := 0;
  v_total NUMERIC(10, 2) := 0;
  v_raw_item JSONB;
  v_agg RECORD;
  v_book RECORD;
  v_qty INTEGER;
  v_book_id UUID;
  v_full_shipping_address TEXT;
  v_clean_name TEXT := trim(COALESCE(p_customer_name, ''));
  v_clean_email TEXT := lower(trim(COALESCE(p_customer_email, '')));
  v_clean_phone TEXT := trim(COALESCE(p_customer_phone, ''));
  v_clean_addr TEXT := trim(COALESCE(p_shipping_address, ''));
  v_clean_city TEXT := trim(COALESCE(p_shipping_city, ''));
  v_clean_postal TEXT := trim(COALESCE(p_shipping_postal_code, ''));
  v_clean_country TEXT := trim(COALESCE(p_shipping_country, ''));
BEGIN
  -- 3a. Validate customer & shipping fields
  IF length(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Customer name is required (minimum 2 characters).';
  END IF;

  IF v_clean_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' THEN
    RAISE EXCEPTION 'A valid customer email address is required.';
  END IF;

  IF length(v_clean_phone) < 6 THEN
    RAISE EXCEPTION 'A valid phone number is required.';
  END IF;

  IF length(v_clean_addr) < 5 OR length(v_clean_city) < 2 OR length(v_clean_postal) < 3 OR length(v_clean_country) < 2 THEN
    RAISE EXCEPTION 'Complete shipping address details are required.';
  END IF;

  v_full_shipping_address := concat_ws(', ', v_clean_addr, v_clean_city, v_clean_postal, v_clean_country);

  -- 3b. Validate cart JSON structure
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Order items must be a valid JSON array.';
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty.';
  END IF;

  IF jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Too many line items in a single order.';
  END IF;

  -- 3c. Validate every raw item before aggregation (prevents negative/zero-qty tricks)
  FOR v_raw_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_raw_item) <> 'object' THEN
      RAISE EXCEPTION 'Invalid order item format.';
    END IF;

    BEGIN
      v_book_id := (v_raw_item->>'book_id')::UUID;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'Invalid book_id format: %', COALESCE(v_raw_item->>'book_id', 'NULL');
    END;

    IF v_book_id IS NULL THEN
      RAISE EXCEPTION 'book_id is required for every item.';
    END IF;

    BEGIN
      v_qty := (v_raw_item->>'quantity')::INTEGER;
    EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
      RAISE EXCEPTION 'Invalid quantity for book %.', v_book_id;
    END;

    IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 1000 THEN
      RAISE EXCEPTION 'Quantity must be between 1 and 1000.';
    END IF;
  END LOOP;

  -- 3d. Aggregate duplicate book_ids and lock rows in deterministic book_id order
  --     to prevent deadlocks and overselling under concurrent checkouts.
  FOR v_agg IN
    SELECT
      (elem->>'book_id')::UUID AS book_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS total_qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'book_id')::UUID
    ORDER BY (elem->>'book_id')::UUID
  LOOP
    SELECT id, title, image_url, price, stock
    INTO v_book
    FROM public.books
    WHERE id = v_agg.book_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Book not found: %', v_agg.book_id;
    END IF;

    IF v_book.price IS NULL OR v_book.price < 0 THEN
      RAISE EXCEPTION 'Invalid server price configuration for "%".', v_book.title;
    END IF;

    IF v_book.stock < v_agg.total_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%". Available: %, Requested: %',
        v_book.title, v_book.stock, v_agg.total_qty;
    END IF;

    v_subtotal := v_subtotal + (v_book.price * v_agg.total_qty);
  END LOOP;

  -- 3e. Authoritative server-side shipping & total calculation
  IF v_subtotal >= 100 THEN
    v_shipping := 0;
  ELSE
    v_shipping := 5.99;
  END IF;

  v_total := v_subtotal + v_shipping;

  -- 3f. Create order record (payment_status strictly remains 'pending')
  INSERT INTO public.orders (
    user_id,
    customer_name,
    customer_email,
    customer_phone,
    shipping_address,
    subtotal,
    shipping_cost,
    total_amount,
    payment_status,
    status
  )
  VALUES (
    auth.uid(),
    v_clean_name,
    v_clean_email,
    v_clean_phone,
    v_full_shipping_address,
    v_subtotal,
    v_shipping,
    v_total,
    'pending',
    'pending'
  )
  RETURNING id INTO v_order_id;

  -- 3g. Insert order_items using existing schema columns and decrement stock atomically
  FOR v_agg IN
    SELECT
      (elem->>'book_id')::UUID AS book_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS total_qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'book_id')::UUID
    ORDER BY (elem->>'book_id')::UUID
  LOOP
    SELECT id, title, image_url, price
    INTO v_book
    FROM public.books
    WHERE id = v_agg.book_id;

    INSERT INTO public.order_items (
      order_id,
      book_id,
      book_title,
      book_image,
      quantity,
      price
    )
    VALUES (
      v_order_id,
      v_book.id,
      v_book.title,
      v_book.image_url,
      v_agg.total_qty,
      v_book.price
    );

    UPDATE public.books
    SET stock = stock - v_agg.total_qty
    WHERE id = v_book.id;
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'subtotal', v_subtotal,
    'shipping_cost', v_shipping,
    'total_amount', v_total,
    'payment_status', 'pending'
  );
END;
$$;

-- ============================================================
-- 4. FUNCTION PERMISSIONS & ANONYMOUS ACCESS EVALUATION
-- ============================================================
REVOKE ALL ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;

-- SECURITY NOTE ON ANONYMOUS CHECKOUT:
-- EXECUTE is intentionally NOT granted to `anon` by default.
-- Granting `anon` direct RPC access without authentication, rate limiting, or CAPTCHA
-- allows unauthenticated actors to spam `orders` and lock/deplete `books.stock`.
--
-- If you explicitly decide to allow unauthenticated guest checkout before implementing
-- Supabase Auth (or an Edge Function with CAPTCHA/rate-limiting), uncomment ONLY after
-- evaluating that risk:
--
-- GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon;
