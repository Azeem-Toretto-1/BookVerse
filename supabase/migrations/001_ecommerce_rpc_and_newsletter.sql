-- ============================================================
-- E-Book Store: Newsletter Table & Secure Order Creation RPC
-- Apply this in your Supabase SQL Editor
-- ============================================================

-- 1. Newsletter Subscribers
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'newsletter_subscribers' AND policyname = 'Allow public newsletter signup'
  ) THEN
    CREATE POLICY "Allow public newsletter signup"
      ON public.newsletter_subscribers
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (true);
  END IF;
END $$;

-- 2. Secure Server-Side Order Creation RPC
-- Never trusts client prices or totals; validates stock and computes totals on server.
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
SET search_path = public
AS $$
DECLARE
  v_order_id UUID;
  v_subtotal NUMERIC(10, 2) := 0;
  v_shipping NUMERIC(10, 2) := 0;
  v_total NUMERIC(10, 2) := 0;
  v_item JSONB;
  v_book RECORD;
  v_qty INTEGER;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty';
  END IF;

  -- First pass: validate every book & lock stock rows
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT id, title, price, stock
    INTO v_book
    FROM public.books
    WHERE id = (v_item->>'book_id')::UUID
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Book not found: %', v_item->>'book_id';
    END IF;

    IF v_book.stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%". Available: %', v_book.title, v_book.stock;
    END IF;

    v_subtotal := v_subtotal + (v_book.price * v_qty);
  END LOOP;

  -- Server-side shipping rule: free over $100, else $5.99
  IF v_subtotal >= 100 THEN
    v_shipping := 0;
  ELSE
    v_shipping := 5.99;
  END IF;

  v_total := v_subtotal + v_shipping;

  -- Create order with explicit pending payment status
  INSERT INTO public.orders (
    user_id,
    customer_name,
    customer_email,
    customer_phone,
    shipping_address,
    shipping_city,
    shipping_postal_code,
    shipping_country,
    subtotal,
    shipping_cost,
    total_amount,
    payment_status,
    status
  )
  VALUES (
    auth.uid(),
    p_customer_name,
    p_customer_email,
    p_customer_phone,
    p_shipping_address,
    p_shipping_city,
    p_shipping_postal_code,
    p_shipping_country,
    v_subtotal,
    v_shipping,
    v_total,
    'pending',
    'pending'
  )
  RETURNING id INTO v_order_id;

  -- Second pass: create order_items and decrement stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;

    SELECT id, price INTO v_book
    FROM public.books
    WHERE id = (v_item->>'book_id')::UUID;

    INSERT INTO public.order_items (order_id, book_id, quantity, unit_price)
    VALUES (v_order_id, v_book.id, v_qty, v_book.price);

    UPDATE public.books
    SET stock = stock - v_qty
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

GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;
