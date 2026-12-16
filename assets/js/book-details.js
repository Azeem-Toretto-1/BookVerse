/**
 * Dedicated Book Details Page Controller (book.html)
 */
(function (global) {
  "use strict";

  const Store = global.BookStore;
  const UI = global.StoreUI;

  function updateBookSEO(book) {
    const desc = (book.description || "").slice(0, 155);
    const setMeta = (selector, value) => {
      const el = document.querySelector(selector);
      if (el && value) el.setAttribute("content", value);
    };
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:title"]', `${book.title} | Online Bookstore`);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:image"]', book.image_url);
    setMeta('meta[name="twitter:title"]', `${book.title} | Online Bookstore`);
    setMeta('meta[name="twitter:description"]', desc);
    setMeta('meta[name="twitter:image"]', book.image_url);

    let ldEl = document.getElementById("book-jsonld");
    if (!ldEl) {
      ldEl = document.createElement("script");
      ldEl.type = "application/ld+json";
      ldEl.id = "book-jsonld";
      document.head.appendChild(ldEl);
    }

    const schema = {
      "@context": "https://schema.org",
      "@type": "Book",
      name: book.title,
      description: book.description,
      image: book.image_url,
      offers: {
        "@type": "Offer",
        price: Number(book.price).toFixed(2),
        priceCurrency: "USD",
        availability:
          book.stock > 0
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
      },
    };
    if (book.author && book.author !== "Unknown Author") {
      schema.author = { "@type": "Person", name: book.author };
    }
    ldEl.textContent = JSON.stringify(schema);
  }

  function getBookIdFromURL() {
    const params = new URLSearchParams(global.location.search);
    return params.get("id");
  }

  function renderDetails() {
    const container = document.getElementById("book-details-container");
    if (!container) return;

    const bookId = getBookIdFromURL();
    if (!bookId) {
      container.innerHTML = UI.renderStateBox({
        icon: "ri-book-2-line",
        title: "No book selected",
        message: "Please choose a book from our catalog to view its full details.",
      });
      return;
    }

    if (Store.state.loading) {
      container.innerHTML = `
        <div class="book-detail-card skeleton-detail">
          <div class="skeleton skeleton-detail-img"></div>
          <div class="book-detail__info">
            <div class="skeleton skeleton-line skeleton-line--sm"></div>
            <div class="skeleton skeleton-line"></div>
            <div class="skeleton skeleton-line"></div>
            <div class="skeleton skeleton-line skeleton-line--xs"></div>
          </div>
        </div>
      `;
      return;
    }

    if (Store.state.error) {
      container.innerHTML = UI.renderStateBox({
        icon: "ri-wifi-off-line",
        title: "Unable to load book details",
        message: Store.state.error,
        showRetry: true,
      });
      return;
    }

    const book = Store.getBookById(bookId);
    if (!book) {
      container.innerHTML = UI.renderStateBox({
        icon: "ri-search-eye-line",
        title: "Book not found",
        message: "The book you are looking for may have been removed or is unavailable.",
      });
      return;
    }

    document.title = `${book.title} | Online Bookstore`;
    updateBookSEO(book);
    Store.trackRecentlyViewed(book.id);

    const esc = Store.escapeHTML;
    const hasDiscount = book.original_price && book.original_price > book.price;
    const discountPct = hasDiscount
      ? Math.round(((book.original_price - book.price) / book.original_price) * 100)
      : 0;
    const inStock = book.stock > 0;
    const inWishlist = Store.isInWishlist(book.id);

    container.innerHTML = `
      <div class="book-detail-card">
        <div class="book-detail__media">
          ${hasDiscount ? `<span class="book-badge book-badge--discount">-${discountPct}%</span>` : ""}
          <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="book-detail__img" id="detail-book-img">
        </div>

        <div class="book-detail__info">
          <span class="qv-modal__category">${esc(book.category)}</span>
          <h1 class="book-detail__title">${esc(book.title)}</h1>
          <p class="qv-modal__author">by <strong>${esc(book.author)}</strong></p>

          <div class="qv-modal__rating">
            <span class="qv-modal__stars">${Store.renderStarsHTML(book.rating)}</span>
            <span class="qv-modal__rating-text">${book.rating.toFixed(1)} / 5.0</span>
          </div>

          <div class="qv-modal__prices">
            <span class="book-detail__price">${Store.formatPrice(book.price)}</span>
            ${hasDiscount ? `<span class="qv-modal__original">${Store.formatPrice(book.original_price)}</span>` : ""}
          </div>

          <div class="qv-modal__stock ${inStock ? "in-stock" : "out-of-stock"}">
            <i class="${inStock ? "ri-checkbox-circle-line" : "ri-close-circle-line"}"></i>
            <span>${inStock ? `In Stock (${book.stock} available)` : "Out of Stock"}</span>
          </div>

          <p class="book-detail__desc">${esc(book.description)}</p>

          <div class="qv-modal__controls">
            <div class="qty-selector" aria-label="Quantity selector">
              <button type="button" class="qty-selector__btn" id="detail-qty-dec" ${!inStock ? "disabled" : ""} aria-label="Decrease quantity">-</button>
              <input type="number" class="qty-selector__input" id="detail-qty-input" value="1" min="1" max="${Math.max(1, book.stock)}" ${!inStock ? "disabled" : ""} aria-label="Quantity">
              <button type="button" class="qty-selector__btn" id="detail-qty-inc" ${!inStock ? "disabled" : ""} aria-label="Increase quantity">+</button>
            </div>

            <button type="button" class="button qv-modal__add" id="detail-add-cart" ${!inStock ? "disabled" : ""}>
              <i class="ri-shopping-bag-3-line"></i>
              ${inStock ? "Add to Cart" : "Out of Stock"}
            </button>

            <button type="button" class="qv-modal__wish ${inWishlist ? "is-wishlisted" : ""}" data-action="wishlist" data-wishlist-id="${esc(book.id)}" aria-label="Toggle Wishlist" title="Wishlist">
              <i class="${inWishlist ? "ri-heart-3-fill" : "ri-heart-3-line"}"></i>
            </button>
          </div>
        </div>
      </div>
    `;

    const qtyInput = document.getElementById("detail-qty-input");
    document.getElementById("detail-qty-dec")?.addEventListener("click", () => {
      qtyInput.value = Math.max(1, (parseInt(qtyInput.value, 10) || 1) - 1);
    });
    document.getElementById("detail-qty-inc")?.addEventListener("click", () => {
      qtyInput.value = Math.min(book.stock, (parseInt(qtyInput.value, 10) || 1) + 1);
    });
    qtyInput?.addEventListener("change", () => {
      let val = parseInt(qtyInput.value, 10) || 1;
      qtyInput.value = Math.min(Math.max(1, val), Math.max(1, book.stock));
    });

    document.getElementById("detail-add-cart")?.addEventListener("click", () => {
      const qty = Math.max(1, parseInt(qtyInput?.value, 10) || 1);
      UI.handleAddToCart(book.id, qty, document.getElementById("detail-book-img"));
    });

    renderRelated(book.id);
    renderRecent(book.id);
  }

  function renderRelated(bookId) {
    const section = document.getElementById("related-books");
    const grid = document.getElementById("related-books-grid");
    if (!section || !grid) return;

    const related = Store.getRelatedBooks(bookId, 4);
    if (related.length === 0) {
      section.hidden = true;
      return;
    }

    section.hidden = false;
    grid.innerHTML = related.map((b) => UI.renderBookCardHTML(b, "catalog-card")).join("");
  }

  function renderRecent(excludeId) {
    const section = document.getElementById("recently-viewed");
    const grid = document.getElementById("recently-viewed-grid");
    if (!section || !grid) return;

    const recent = Store.getRecentlyViewedBooks(excludeId).slice(0, 4);
    if (recent.length === 0) {
      section.hidden = true;
      return;
    }

    section.hidden = false;
    grid.innerHTML = recent.map((b) => UI.renderBookCardHTML(b, "catalog-card")).join("");
  }

  function init() {
    Store.on("books:loading", renderDetails);
    Store.on("books:updated", renderDetails);
    Store.on("books:error", renderDetails);
    renderDetails();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
