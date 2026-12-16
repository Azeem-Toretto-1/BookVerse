-- ============================================================
-- E-Book Store: Seed Data for 10 Existing Book Covers
-- Migration: 002_seed_books.sql
-- Safe & idempotent: checks for existing records by title/image_url
-- before inserting so re-running never creates duplicate rows.
-- Do NOT run automatically; apply manually in Supabase SQL Editor.
-- ============================================================

INSERT INTO public.books (
  title,
  author,
  description,
  price,
  original_price,
  image_url,
  category,
  stock,
  rating,
  is_featured,
  is_new
)
SELECT
  v.title,
  v.author,
  v.description,
  v.price,
  v.original_price,
  v.image_url,
  v.category,
  v.stock,
  v.rating,
  v.is_featured,
  v.is_new
FROM (
  VALUES
    (
      'The Lord of the Kings',
      'Sarah Geston',
      'An epic fantasy tale of royal intrigue, ancient fortresses, and the struggle for a fractured kingdom.',
      11.99::NUMERIC(10,2),
      19.99::NUMERIC(10,2),
      './assets/img/book-1.png',
      'Fantasy',
      25,
      4.8::NUMERIC(3,2),
      true,
      true
    ),
    (
      'Simple & Minimalist',
      NULL,
      'A clean visual guide to minimalist design principles, balanced composition, and intentional living.',
      9.99::NUMERIC(10,2),
      16.99::NUMERIC(10,2),
      './assets/img/book-2.png',
      'Design',
      30,
      4.6::NUMERIC(3,2),
      true,
      true
    ),
    (
      'Muted Color Poster',
      NULL,
      'Explore botanical forms, earthy palettes, and contemporary layout techniques for modern print and digital art.',
      8.99::NUMERIC(10,2),
      14.99::NUMERIC(10,2),
      './assets/img/book-3.png',
      'Art & Design',
      22,
      4.5::NUMERIC(3,2),
      false,
      true
    ),
    (
      'Pouring Dreams',
      NULL,
      'Stories, rituals, and craft behind specialty coffee culture—from bean harvest to the morning pour.',
      10.49::NUMERIC(10,2),
      15.99::NUMERIC(10,2),
      './assets/img/book-4.png',
      'Lifestyle',
      18,
      4.7::NUMERIC(3,2),
      true,
      false
    ),
    (
      'Customize Your Autumn Clothes',
      NULL,
      'Practical DIY tutorials and creative seasonal styling ideas to refresh and personalize your autumn wardrobe.',
      7.99::NUMERIC(10,2),
      13.99::NUMERIC(10,2),
      './assets/img/book-5.png',
      'Fashion & DIY',
      20,
      4.4::NUMERIC(3,2),
      false,
      true
    ),
    (
      'Designed For Work',
      NULL,
      'Insights on collaborative workspaces, modern productivity, and building inspiring environments for teams.',
      12.99::NUMERIC(10,2),
      18.99::NUMERIC(10,2),
      './assets/img/book-6.png',
      'Business',
      24,
      4.6::NUMERIC(3,2),
      true,
      false
    ),
    (
      'Plant Tree For The Future',
      NULL,
      'A hopeful look at reforestation, everyday conservation, and how communities can protect our forests.',
      8.49::NUMERIC(10,2),
      14.99::NUMERIC(10,2),
      './assets/img/book-7.png',
      'Nature',
      28,
      4.8::NUMERIC(3,2),
      false,
      true
    ),
    (
      'Modern Abstract Poster',
      NULL,
      'Geometric balance, monochrome contrast, and modernist poster aesthetics explained through curated visual studies.',
      11.49::NUMERIC(10,2),
      17.99::NUMERIC(10,2),
      './assets/img/book-8.png',
      'Art & Design',
      16,
      4.5::NUMERIC(3,2),
      true,
      false
    ),
    (
      'Bird park',
      NULL,
      'An illustrated journey through avian habitats, celebrating wild birds and the ecosystems they sustain.',
      9.49::NUMERIC(10,2),
      15.99::NUMERIC(10,2),
      './assets/img/book-9.png',
      'Nature',
      21,
      4.7::NUMERIC(3,2),
      false,
      true
    ),
    (
      'Memories of the Sword',
      'John Myers',
      'A gripping historical adventure of honor, rivalry, and blades forged in forgotten eras.',
      13.49::NUMERIC(10,2),
      21.99::NUMERIC(10,2),
      './assets/img/book-10.png',
      'Fiction',
      15,
      4.9::NUMERIC(3,2),
      true,
      true
    )
) AS v(
  title,
  author,
  description,
  price,
  original_price,
  image_url,
  category,
  stock,
  rating,
  is_featured,
  is_new
)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.books b
  WHERE b.image_url = v.image_url
     OR lower(b.title) = lower(v.title)
);
