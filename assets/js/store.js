/**
 * Central BookStore & State Manager
 * Single source of truth for Supabase books, Cart, Wishlist, and Recently Viewed.
 * Supports guest LocalStorage persistence and authenticated Supabase sync (cart_items & wishlist_items).
 */
(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    CART: "ebook_cart_v1",
    WISHLIST: "ebook_wishlist_v1",
    RECENT: "ebook_recent_v1",
    SOUND_MUTED: "ebook_sound_muted_v1",
  };

  const MAX_RECENT_BOOKS = 8;
  const FREE_SHIPPING_THRESHOLD = 100;
  const STANDARD_SHIPPING_FEE = 5.99;

  const state = {
    books: [],
    booksById: new Map(),
    loading: true,
    error: null,
    activeUserId: null,
    cart: loadJSON(STORAGE_KEYS.CART, []),
    wishlist: loadJSON(STORAGE_KEYS.WISHLIST, []),
    recentlyViewed: loadJSON(STORAGE_KEYS.RECENT, []),
  };

  const listeners = new Map();
  let booksFetchPromise = null;
  let syncInFlightPromise = null;
  let syncInFlightUserId = null;
  let lastSyncedUserId = null;

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / private mode errors gracefully
    }
  }

  function removeStorageKey(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors gracefully
    }
  }

  function on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => listeners.get(event)?.delete(handler);
  }

  function emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[BookStore] Listener error for "${event}":`, err);
      }
    });
  }

  function escapeHTML(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function resolveBookImage(imageUrl) {
    if (!imageUrl || typeof imageUrl !== "string") {
      return "./assets/img/book-1.png";
    }
    const trimmed = imageUrl.trim();
    if (!trimmed) return "./assets/img/book-1.png";

    if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith("data:")) {
      return trimmed;
    }
    if (trimmed.startsWith("./") || trimmed.startsWith("/")) {
      return trimmed;
    }
    if (trimmed.startsWith("assets/")) {
      return `./${trimmed}`;
    }

    // Treat as Supabase Storage path in `book-covers` bucket
    try {
      if (global.supabaseClient?.storage) {
        const { data } = global.supabaseClient.storage
          .from("book-covers")
          .getPublicUrl(trimmed);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch {
      // Fallback below
    }
    return "./assets/img/book-1.png";
  }

  function normalizeBook(raw) {
    const price = Number(raw.price ?? 0);
    const originalPrice =
      raw.original_price !== null && raw.original_price !== undefined
        ? Number(raw.original_price)
        : null;
    const stock = Math.max(0, parseInt(raw.stock ?? 0, 10) || 0);
    const rating = Math.min(5, Math.max(0, Number(raw.rating ?? 0) || 0));

    return {
      id: String(raw.id),
      title: raw.title || "Untitled Book",
      author: raw.author || "Unknown Author",
      description: raw.description || "No description available for this title.",
      price: Number.isFinite(price) ? price : 0,
      original_price:
        originalPrice !== null && Number.isFinite(originalPrice)
          ? originalPrice
          : null,
      image_url: resolveBookImage(raw.image_url),
      raw_image_url: raw.image_url || "",
      category: (raw.category || "General").trim(),
      stock,
      rating,
      is_featured: Boolean(raw.is_featured),
      is_new: Boolean(raw.is_new),
      created_at: raw.created_at || null,
    };
  }

  function formatPrice(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return "$0.00";
    return `$${num.toFixed(2)}`;
  }

  function renderStarsHTML(rating) {
    const val = Math.min(5, Math.max(0, Number(rating) || 0));
    let html = "";
    for (let i = 1; i <= 5; i++) {
      if (val >= i) {
        html += '<i class="ri-star-fill" aria-hidden="true"></i>';
      } else if (val >= i - 0.5) {
        html += '<i class="ri-star-half-fill" aria-hidden="true"></i>';
      } else {
        html += '<i class="ri-star-line" aria-hidden="true"></i>';
      }
    }
    return html;
  }

  async function fetchBooks({ force = false } = {}) {
    if (!force && state.books.length > 0 && !state.error) {
      return state.books;
    }
    if (!force && booksFetchPromise) {
      return booksFetchPromise;
    }

    state.loading = true;
    state.error = null;
    emit("books:loading", true);

    booksFetchPromise = (async () => {
      try {
        if (!global.supabaseClient) {
          throw new Error("Supabase client is not initialized.");
        }

        const { data, error } = await global.supabaseClient
          .from("books")
          .select("*")
          .order("created_at", { ascending: false });

        if (error) {
          throw new Error(error.message || "Failed to fetch books from database.");
        }

        const normalized = (data || []).map(normalizeBook);
        state.books = normalized;
        state.booksById = new Map(normalized.map((b) => [b.id, b]));
        state.loading = false;
        state.error = null;

        emit("books:updated", state.books);
        emit("cart:updated", getCartItemsDetailed());
        emit("wishlist:updated", getWishlistBooks());
        emit("recent:updated", getRecentlyViewedBooks());
        return state.books;
      } catch (err) {
        state.loading = false;
        state.error = err?.message || "Unable to load books right now.";
        emit("books:error", state.error);
        return [];
      } finally {
        booksFetchPromise = null;
      }
    })();

    return booksFetchPromise;
  }

  function getBookById(id) {
    if (!id) return null;
    return state.booksById.get(String(id)) || null;
  }

  function getFeaturedBooks() {
    return state.books.filter((b) => b.is_featured);
  }

  function getNewBooks() {
    return state.books.filter((b) => b.is_new);
  }

  function getCategories() {
    const set = new Set();
    state.books.forEach((b) => {
      if (b.category) set.add(b.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function getRelatedBooks(bookId, limit = 4) {
    const target = getBookById(bookId);
    if (!target) return [];
    const cat = target.category.toLowerCase();
    return state.books
      .filter((b) => b.id !== target.id && b.category.toLowerCase() === cat)
      .slice(0, limit);
  }

  /* ==================== PERSISTENCE HELPERS ==================== */
  function persistGuestCart() {
    if (state.activeUserId) return;
    saveJSON(STORAGE_KEYS.CART, state.cart);
  }

  function persistGuestWishlist() {
    if (state.activeUserId) return;
    saveJSON(STORAGE_KEYS.WISHLIST, state.wishlist);
  }

  async function persistCartItemToSupabase(userId, bookId, quantity) {
    if (!userId || !global.supabaseClient) return;
    try {
      if (quantity <= 0) {
        const { error } = await global.supabaseClient
          .from("cart_items")
          .delete()
          .eq("user_id", userId)
          .eq("book_id", bookId);
        if (error) throw error;
      } else {
        const { error } = await global.supabaseClient
          .from("cart_items")
          .upsert(
            { user_id: userId, book_id: bookId, quantity },
            { onConflict: "user_id,book_id" }
          );
        if (error) throw error;
      }
    } catch (err) {
      console.warn("[BookStore] Failed to persist cart item:", err?.message || err);
      global.Toast?.error("Could not sync cart change to your account.");
    }
  }

  async function persistClearCartToSupabase(userId) {
    if (!userId || !global.supabaseClient) return;
    try {
      const { error } = await global.supabaseClient
        .from("cart_items")
        .delete()
        .eq("user_id", userId);
      if (error) throw error;
    } catch (err) {
      console.warn("[BookStore] Failed to clear account cart:", err?.message || err);
    }
  }

  async function persistWishlistItemToSupabase(userId, bookId, added) {
    if (!userId || !global.supabaseClient) return;
    try {
      if (added) {
        const { error } = await global.supabaseClient
          .from("wishlist_items")
          .upsert(
            { user_id: userId, book_id: bookId },
            { onConflict: "user_id,book_id", ignoreDuplicates: true }
          );
        if (error) throw error;
      } else {
        const { error } = await global.supabaseClient
          .from("wishlist_items")
          .delete()
          .eq("user_id", userId)
          .eq("book_id", bookId);
        if (error) throw error;
      }
    } catch (err) {
      console.warn("[BookStore] Failed to persist wishlist item:", err?.message || err);
      global.Toast?.error("Could not sync wishlist change to your account.");
    }
  }

  /* ==================== CART ==================== */
  function addToCart(bookId, quantity = 1) {
    const id = String(bookId);
    const book = getBookById(id);
    if (!book) {
      return { ok: false, reason: "Book not found in catalog." };
    }
    if (book.stock <= 0) {
      return { ok: false, reason: `"${book.title}" is currently out of stock.` };
    }

    const qtyToAdd = Math.max(1, parseInt(quantity, 10) || 1);
    const existing = state.cart.find((item) => item.id === id);
    const currentQty = existing ? existing.quantity : 0;
    const nextQty = currentQty + qtyToAdd;

    if (nextQty > book.stock) {
      const remaining = Math.max(0, book.stock - currentQty);
      if (remaining === 0) {
        return {
          ok: false,
          reason: `Maximum available stock (${book.stock}) already in your cart.`,
        };
      }
      return {
        ok: false,
        reason: `Only ${remaining} more copy/copies of "${book.title}" available.`,
      };
    }

    if (existing) {
      existing.quantity = nextQty;
    } else {
      state.cart.push({ id, quantity: qtyToAdd });
    }

    persistGuestCart();
    emit("cart:updated", getCartItemsDetailed());
    if (state.activeUserId) {
      persistCartItemToSupabase(state.activeUserId, id, nextQty);
    }
    return { ok: true, book, quantity: nextQty };
  }

  function updateCartQuantity(bookId, quantity) {
    const id = String(bookId);
    const idx = state.cart.findIndex((item) => item.id === id);
    if (idx === -1) return { ok: false };

    const nextQty = parseInt(quantity, 10);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      state.cart.splice(idx, 1);
      persistGuestCart();
      emit("cart:updated", getCartItemsDetailed());
      if (state.activeUserId) {
        persistCartItemToSupabase(state.activeUserId, id, 0);
      }
      return { ok: true, removed: true };
    }

    const book = getBookById(id);
    if (book && nextQty > book.stock) {
      const clampedQty = Math.max(1, book.stock);
      state.cart[idx].quantity = clampedQty;
      persistGuestCart();
      emit("cart:updated", getCartItemsDetailed());
      if (state.activeUserId) {
        persistCartItemToSupabase(state.activeUserId, id, clampedQty);
      }
      return {
        ok: false,
        clamped: true,
        reason: `Only ${book.stock} in stock for "${book.title}".`,
      };
    }

    state.cart[idx].quantity = nextQty;
    persistGuestCart();
    emit("cart:updated", getCartItemsDetailed());
    if (state.activeUserId) {
      persistCartItemToSupabase(state.activeUserId, id, nextQty);
    }
    return { ok: true, quantity: nextQty };
  }

  function removeFromCart(bookId) {
    const id = String(bookId);
    const before = state.cart.length;
    state.cart = state.cart.filter((item) => item.id !== id);
    if (state.cart.length !== before) {
      persistGuestCart();
      emit("cart:updated", getCartItemsDetailed());
      if (state.activeUserId) {
        persistCartItemToSupabase(state.activeUserId, id, 0);
      }
      return true;
    }
    return false;
  }

  function clearCart() {
    state.cart = [];
    persistGuestCart();
    emit("cart:updated", []);
    if (state.activeUserId) {
      persistClearCartToSupabase(state.activeUserId);
    }
  }

  function getCartItemsDetailed() {
    return state.cart
      .map((item) => {
        const book = getBookById(item.id);
        if (!book) return null;
        const safeQty = book.stock > 0 ? Math.min(item.quantity, book.stock) : item.quantity;
        return {
          id: item.id,
          quantity: safeQty,
          book,
          lineTotal: book.price * safeQty,
        };
      })
      .filter(Boolean);
  }

  function getCartCount() {
    return state.cart.reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  function getCartSubtotal() {
    return getCartItemsDetailed().reduce((sum, item) => sum + item.lineTotal, 0);
  }

  function getShippingCost(subtotal = getCartSubtotal()) {
    if (subtotal <= 0) return 0;
    return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  }

  function getCartTotal() {
    const sub = getCartSubtotal();
    return sub + getShippingCost(sub);
  }

  /* ==================== WISHLIST ==================== */
  function isInWishlist(bookId) {
    return state.wishlist.includes(String(bookId));
  }

  function toggleWishlist(bookId) {
    const id = String(bookId);
    const book = getBookById(id);
    const exists = state.wishlist.includes(id);
    const added = !exists;

    if (exists) {
      state.wishlist = state.wishlist.filter((item) => item !== id);
    } else {
      state.wishlist.unshift(id);
    }

    persistGuestWishlist();
    emit("wishlist:updated", getWishlistBooks());
    if (state.activeUserId) {
      persistWishlistItemToSupabase(state.activeUserId, id, added);
    }
    return { added, book };
  }

  function getWishlistBooks() {
    return state.wishlist.map(getBookById).filter(Boolean);
  }

  function getWishlistCount() {
    return state.wishlist.length;
  }

  /* ==================== RECENTLY VIEWED ==================== */
  function trackRecentlyViewed(bookId) {
    const id = String(bookId);
    if (!id) return;
    state.recentlyViewed = [
      id,
      ...state.recentlyViewed.filter((item) => item !== id),
    ].slice(0, MAX_RECENT_BOOKS);
    saveJSON(STORAGE_KEYS.RECENT, state.recentlyViewed);
    emit("recent:updated", getRecentlyViewedBooks());
  }

  function getRecentlyViewedBooks(excludeId = null) {
    const ex = excludeId ? String(excludeId) : null;
    return state.recentlyViewed
      .filter((id) => id !== ex)
      .map(getBookById)
      .filter(Boolean);
  }

  /* ==================== AUTHENTICATED SUPABASE SYNC ==================== */
  async function syncCartWithSupabase(userId) {
    if (!userId || !global.supabaseClient) return false;

    const guestCartRaw = loadJSON(STORAGE_KEYS.CART, []);
    const { data, error } = await global.supabaseClient
      .from("cart_items")
      .select("book_id, quantity")
      .eq("user_id", userId);

    if (error) {
      console.warn("[BookStore] Cart fetch failed:", error.message);
      return false;
    }

    const merged = new Map();

    // Load existing account cart items (validate against catalog if loaded)
    (data || []).forEach((row) => {
      const id = String(row.book_id);
      const qty = Math.max(1, parseInt(row.quantity, 10) || 1);
      const book = getBookById(id);
      if (state.books.length > 0) {
        if (!book || book.stock <= 0) return;
        merged.set(id, Math.min(qty, book.stock));
      } else {
        merged.set(id, qty);
      }
    });

    // Merge guest cart items if present
    const rowsToUpsert = [];
    if (guestCartRaw.length > 0) {
      guestCartRaw.forEach((guestItem) => {
        const id = String(guestItem?.id || "");
        const guestQty = parseInt(guestItem?.quantity, 10) || 0;
        if (!id || guestQty <= 0) return;

        const book = getBookById(id);
        // Ignore invalid/deleted or out-of-stock books
        if (!book || book.stock <= 0) return;

        const existingQty = merged.get(id) || 0;
        const clampedQty = Math.min(existingQty + guestQty, book.stock);
        if (clampedQty <= 0) return;

        merged.set(id, clampedQty);
        rowsToUpsert.push({
          user_id: userId,
          book_id: id,
          quantity: clampedQty,
        });
      });

      if (rowsToUpsert.length > 0) {
        const { error: upsertError } = await global.supabaseClient
          .from("cart_items")
          .upsert(rowsToUpsert, { onConflict: "user_id,book_id" });

        if (upsertError) {
          console.warn("[BookStore] Cart merge upsert failed:", upsertError.message);
          return false;
        }
      }

      // Clear guest cart only after Supabase merge succeeds
      removeStorageKey(STORAGE_KEYS.CART);
    }

    if (state.activeUserId !== userId) return false;

    state.cart = Array.from(merged.entries()).map(([id, quantity]) => ({
      id,
      quantity,
    }));
    emit("cart:updated", getCartItemsDetailed());
    return true;
  }

  async function syncWishlistWithSupabase(userId) {
    if (!userId || !global.supabaseClient) return false;

    const guestWishlistRaw = loadJSON(STORAGE_KEYS.WISHLIST, []);
    const { data, error } = await global.supabaseClient
      .from("wishlist_items")
      .select("book_id")
      .eq("user_id", userId);

    if (error) {
      console.warn("[BookStore] Wishlist fetch failed:", error.message);
      return false;
    }

    const accountIds = (data || [])
      .map((row) => String(row.book_id))
      .filter((id) => (state.books.length > 0 ? Boolean(getBookById(id)) : true));

    const mergedSet = new Set(accountIds);
    const newRowsToInsert = [];

    if (guestWishlistRaw.length > 0) {
      guestWishlistRaw.forEach((rawId) => {
        const id = String(rawId || "");
        if (!id) return;
        const book = getBookById(id);
        if (!book) return; // Ignore invalid/deleted book IDs

        if (!mergedSet.has(id)) {
          mergedSet.add(id);
          newRowsToInsert.push({ user_id: userId, book_id: id });
        }
      });

      if (newRowsToInsert.length > 0) {
        const { error: upsertError } = await global.supabaseClient
          .from("wishlist_items")
          .upsert(newRowsToInsert, {
            onConflict: "user_id,book_id",
            ignoreDuplicates: true,
          });

        if (upsertError) {
          console.warn("[BookStore] Wishlist merge upsert failed:", upsertError.message);
          return false;
        }
      }

      // Clear guest wishlist only after Supabase merge succeeds
      removeStorageKey(STORAGE_KEYS.WISHLIST);
    }

    if (state.activeUserId !== userId) return false;

    state.wishlist = Array.from(mergedSet);
    emit("wishlist:updated", getWishlistBooks());
    return true;
  }

  async function setAuthenticatedUser(userId) {
    const normalizedId = userId ? String(userId) : null;

    if (!normalizedId) {
      // Logout: stop displaying account data and restore guest localStorage state
      state.activeUserId = null;
      lastSyncedUserId = null;
      syncInFlightPromise = null;
      syncInFlightUserId = null;
      state.cart = loadJSON(STORAGE_KEYS.CART, []);
      state.wishlist = loadJSON(STORAGE_KEYS.WISHLIST, []);
      emit("cart:updated", getCartItemsDetailed());
      emit("wishlist:updated", getWishlistBooks());
      return;
    }

    state.activeUserId = normalizedId;

    if (syncInFlightPromise && syncInFlightUserId === normalizedId) {
      return syncInFlightPromise;
    }
    if (lastSyncedUserId === normalizedId) {
      return;
    }

    syncInFlightUserId = normalizedId;
    syncInFlightPromise = (async () => {
      try {
        // Ensure books catalog is loaded before validating stock & book IDs
        if (state.books.length === 0) {
          await fetchBooks();
        }
        if (state.activeUserId !== normalizedId) return;

        const [cartOk, wishOk] = await Promise.all([
          syncCartWithSupabase(normalizedId),
          syncWishlistWithSupabase(normalizedId),
        ]);

        if (cartOk && wishOk && state.activeUserId === normalizedId) {
          lastSyncedUserId = normalizedId;
        }
      } catch (err) {
        console.warn("[BookStore] Account sync failed:", err?.message || err);
      } finally {
        if (syncInFlightUserId === normalizedId) {
          syncInFlightPromise = null;
          syncInFlightUserId = null;
        }
      }
    })();

    return syncInFlightPromise;
  }

  global.BookStore = {
    STORAGE_KEYS,
    FREE_SHIPPING_THRESHOLD,
    STANDARD_SHIPPING_FEE,
    state,
    on,
    emit,
    escapeHTML,
    resolveBookImage,
    formatPrice,
    renderStarsHTML,
    fetchBooks,
    getBookById,
    getFeaturedBooks,
    getNewBooks,
    getCategories,
    getRelatedBooks,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    getCartItemsDetailed,
    getCartCount,
    getCartSubtotal,
    getShippingCost,
    getCartTotal,
    isInWishlist,
    toggleWishlist,
    getWishlistBooks,
    getWishlistCount,
    trackRecentlyViewed,
    getRecentlyViewedBooks,
    syncCartWithSupabase,
    syncWishlistWithSupabase,
    setAuthenticatedUser,
  };
})(window);
