/**
 * Shared UI Controller
 * Manages Quick View Modal, Cart Drawer, Wishlist Drawer, Search Autocomplete,
 * Fly-to-Cart animation, and dynamic book section rendering.
 */
(function (global) {
  "use strict";

  const Store = global.BookStore;

  let activeQuickViewBookId = null;
  let searchDebounceTimer = null;

  /* ==================== HELPER RENDERERS ==================== */
  function renderBookCardHTML(book, extraClass = "") {
    const esc = Store.escapeHTML;
    const inWishlist = Store.isInWishlist(book.id);
    const hasDiscount = book.original_price && book.original_price > book.price;
    const outOfStock = book.stock <= 0;

    return `
      <article class="featured_card ${extraClass}" data-book-id="${esc(book.id)}">
        <div class="book-card__badges">
          ${book.is_new ? '<span class="book-badge book-badge--new">New</span>' : ""}
          ${outOfStock ? '<span class="book-badge book-badge--out">Out of Stock</span>' : ""}
        </div>

        <a href="book.html?id=${encodeURIComponent(book.id)}" class="book-card__img-link" aria-label="View details for ${esc(book.title)}">
          <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="featured_img" loading="lazy">
        </a>

        <span class="book-card__category">${esc(book.category)}</span>
        <h3 class="featured_title">
          <a href="book.html?id=${encodeURIComponent(book.id)}" class="book-card__title-link">${esc(book.title)}</a>
        </h3>
        <p class="book-card__author">${esc(book.author)}</p>

        <div class="book-card__rating" aria-label="Rated ${book.rating} out of 5">
          ${Store.renderStarsHTML(book.rating)}
          <span class="book-card__rating-num">(${book.rating.toFixed(1)})</span>
        </div>

        <div class="featured_prices">
          <span class="featured_discount">${Store.formatPrice(book.price)}</span>
          ${hasDiscount ? `<span class="featured_price">${Store.formatPrice(book.original_price)}</span>` : ""}
        </div>

        <div class="featured_actions">
          <button type="button" class="action-btn-details" data-action="details" data-book-id="${esc(book.id)}" title="View Book Details" aria-label="View Book Details">
            <i class="ri-search-line"></i>
          </button>
          <button type="button" class="action-btn-wishlist ${inWishlist ? "is-wishlisted" : ""}" data-action="wishlist" data-wishlist-id="${esc(book.id)}" title="${inWishlist ? "Remove from Wishlist" : "Add to Wishlist"}" aria-label="${inWishlist ? "Remove from Wishlist" : "Add to Wishlist"}">
            <i class="${inWishlist ? "ri-heart-3-fill" : "ri-heart-3-line"}"></i>
          </button>
          <button type="button" class="action-btn-quickview" data-action="quickview" data-book-id="${esc(book.id)}" title="Quick View" aria-label="Quick View">
            <i class="ri-eye-line"></i>
          </button>
        </div>
      </article>
    `;
  }

  function renderSkeletonCards(count = 4, cardClass = "swiper-slide") {
    let html = "";
    for (let i = 0; i < count; i++) {
      html += `
        <article class="featured_card skeleton-card ${cardClass}" aria-hidden="true">
          <div class="skeleton skeleton-img"></div>
          <div class="skeleton skeleton-line skeleton-line--sm"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line skeleton-line--xs"></div>
        </article>
      `;
    }
    return html;
  }

  function renderStateBox({ icon = "ri-book-open-line", title, message, showRetry = false }) {
    const esc = Store.escapeHTML;
    return `
      <div class="state-box">
        <i class="${esc(icon)} state-box__icon" aria-hidden="true"></i>
        <h3 class="state-box__title">${esc(title)}</h3>
        <p class="state-box__message">${esc(message)}</p>
        ${showRetry ? '<button type="button" class="button state-box__retry" data-action="retry-books">Try Again</button>' : ""}
      </div>
    `;
  }

  /* ==================== MODALS & DRAWERS INJECTION ==================== */
  function ensureOverlays() {
    if (!document.getElementById("quickview-modal")) {
      const qv = document.createElement("div");
      qv.id = "quickview-modal";
      qv.className = "qv-modal";
      qv.setAttribute("role", "dialog");
      qv.setAttribute("aria-modal", "true");
      qv.setAttribute("aria-labelledby", "qv-title");
      qv.innerHTML = `
        <div class="qv-modal__backdrop" data-close-qv></div>
        <div class="qv-modal__dialog">
          <button type="button" class="qv-modal__close" id="qv-close" aria-label="Close Quick View">
            <i class="ri-close-line"></i>
          </button>
          <div class="qv-modal__content" id="qv-content"></div>
        </div>
      `;
      document.body.appendChild(qv);
    }

    if (!document.getElementById("cart-drawer")) {
      const cart = document.createElement("aside");
      cart.id = "cart-drawer";
      cart.className = "side-drawer";
      cart.setAttribute("role", "dialog");
      cart.setAttribute("aria-modal", "true");
      cart.setAttribute("aria-label", "Shopping Cart");
      cart.innerHTML = `
        <div class="side-drawer__backdrop" data-close-drawer="cart"></div>
        <div class="side-drawer__panel">
          <div class="side-drawer__header">
            <h3 class="side-drawer__title"><i class="ri-shopping-bag-3-line"></i> Your Cart</h3>
            <button type="button" class="side-drawer__close" data-close-drawer="cart" aria-label="Close Cart">
              <i class="ri-close-line"></i>
            </button>
          </div>
          <div class="side-drawer__body" id="cart-drawer-body"></div>
          <div class="side-drawer__footer" id="cart-drawer-footer"></div>
        </div>
      `;
      document.body.appendChild(cart);
    }

    if (!document.getElementById("wishlist-drawer")) {
      const wish = document.createElement("aside");
      wish.id = "wishlist-drawer";
      wish.className = "side-drawer";
      wish.setAttribute("role", "dialog");
      wish.setAttribute("aria-modal", "true");
      wish.setAttribute("aria-label", "Wishlist");
      wish.innerHTML = `
        <div class="side-drawer__backdrop" data-close-drawer="wishlist"></div>
        <div class="side-drawer__panel">
          <div class="side-drawer__header">
            <h3 class="side-drawer__title"><i class="ri-heart-3-line"></i> Your Wishlist</h3>
            <button type="button" class="side-drawer__close" data-close-drawer="wishlist" aria-label="Close Wishlist">
              <i class="ri-close-line"></i>
            </button>
          </div>
          <div class="side-drawer__body" id="wishlist-drawer-body"></div>
        </div>
      `;
      document.body.appendChild(wish);
    }

    if (!document.getElementById("cart-button")) {
      const fab = document.createElement("button");
      fab.type = "button";
      fab.id = "cart-button";
      fab.className = "floating-cart-btn";
      fab.setAttribute("aria-label", "Open shopping cart");
      fab.setAttribute("title", "Shopping Cart");
      fab.innerHTML = `
        <i class="ri-shopping-bag-3-line" aria-hidden="true"></i>
        <span class="floating-cart-btn__label">Cart</span>
        <span class="nav_badge floating-cart-btn__badge" id="cart-badge">0</span>
      `;
      document.body.appendChild(fab);
    }
  }

  /* ==================== QUICK VIEW MODAL ==================== */
  function openQuickView(bookId) {
    const book = Store.getBookById(bookId);
    if (!book) return;

    ensureOverlays();
    activeQuickViewBookId = book.id;
    Store.trackRecentlyViewed(book.id);

    const esc = Store.escapeHTML;
    const hasDiscount = book.original_price && book.original_price > book.price;
    const inStock = book.stock > 0;
    const inWishlist = Store.isInWishlist(book.id);

    const content = document.getElementById("qv-content");
    content.innerHTML = `
      <div class="qv-modal__media">
        <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="qv-modal__img" id="qv-book-img">
      </div>
      <div class="qv-modal__info">
        <span class="qv-modal__category">${esc(book.category)}</span>
        <h2 class="qv-modal__title" id="qv-title">${esc(book.title)}</h2>
        <p class="qv-modal__author">by <strong>${esc(book.author)}</strong></p>

        <div class="qv-modal__rating">
          <span class="qv-modal__stars">${Store.renderStarsHTML(book.rating)}</span>
          <span class="qv-modal__rating-text">${book.rating.toFixed(1)} / 5.0</span>
        </div>

        <div class="qv-modal__prices">
          <span class="qv-modal__price">${Store.formatPrice(book.price)}</span>
          ${hasDiscount ? `<span class="qv-modal__original">${Store.formatPrice(book.original_price)}</span>` : ""}
        </div>

        <div class="qv-modal__stock ${inStock ? "in-stock" : "out-of-stock"}">
          <i class="${inStock ? "ri-checkbox-circle-line" : "ri-close-circle-line"}"></i>
          <span>${inStock ? `In Stock (${book.stock} available)` : "Out of Stock"}</span>
        </div>

        <p class="qv-modal__desc">${esc(book.description)}</p>

        <div class="qv-modal__controls">
          <div class="qty-selector" aria-label="Quantity selector">
            <button type="button" class="qty-selector__btn" id="qv-qty-dec" ${!inStock ? "disabled" : ""} aria-label="Decrease quantity">-</button>
            <input type="number" class="qty-selector__input" id="qv-qty-input" value="1" min="1" max="${Math.max(1, book.stock)}" ${!inStock ? "disabled" : ""} aria-label="Quantity">
            <button type="button" class="qty-selector__btn" id="qv-qty-inc" ${!inStock ? "disabled" : ""} aria-label="Increase quantity">+</button>
          </div>

          <button type="button" class="button qv-modal__add" id="qv-add-cart" ${!inStock ? "disabled" : ""}>
            <i class="ri-shopping-bag-3-line"></i>
            ${inStock ? "Add to Cart" : "Out of Stock"}
          </button>

          <button type="button" class="qv-modal__wish ${inWishlist ? "is-wishlisted" : ""}" data-action="wishlist" data-wishlist-id="${esc(book.id)}" aria-label="Toggle Wishlist" title="Wishlist">
            <i class="${inWishlist ? "ri-heart-3-fill" : "ri-heart-3-line"}"></i>
          </button>
        </div>

        <a href="book.html?id=${encodeURIComponent(book.id)}" class="qv-modal__details-link">
          View Full Book Details <i class="ri-arrow-right-line"></i>
        </a>
      </div>
    `;

    const qtyInput = document.getElementById("qv-qty-input");
    document.getElementById("qv-qty-dec")?.addEventListener("click", () => {
      const val = Math.max(1, (parseInt(qtyInput.value, 10) || 1) - 1);
      qtyInput.value = val;
    });
    document.getElementById("qv-qty-inc")?.addEventListener("click", () => {
      const val = Math.min(book.stock, (parseInt(qtyInput.value, 10) || 1) + 1);
      qtyInput.value = val;
    });
    qtyInput?.addEventListener("change", () => {
      let val = parseInt(qtyInput.value, 10) || 1;
      val = Math.min(Math.max(1, val), Math.max(1, book.stock));
      qtyInput.value = val;
    });

    document.getElementById("qv-add-cart")?.addEventListener("click", () => {
      const qty = Math.max(1, parseInt(qtyInput?.value, 10) || 1);
      handleAddToCart(book.id, qty, document.getElementById("qv-book-img"));
    });

    const modal = document.getElementById("quickview-modal");
    modal.classList.add("is-open");
    document.body.classList.add("modal-open");
  }

  function closeQuickView() {
    const modal = document.getElementById("quickview-modal");
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.classList.remove("modal-open");
    activeQuickViewBookId = null;
  }

  /* ==================== FLY TO CART ANIMATION ==================== */
  function flyToCart(sourceImgEl) {
    const cartBtn = document.getElementById("cart-button");
    if (!sourceImgEl || !cartBtn) return;

    const srcRect = sourceImgEl.getBoundingClientRect();
    const dstRect = cartBtn.getBoundingClientRect();
    if (srcRect.width === 0 || dstRect.width === 0) return;

    const clone = sourceImgEl.cloneNode(true);
    clone.className = "fly-to-cart-clone";
    clone.style.left = `${srcRect.left}px`;
    clone.style.top = `${srcRect.top}px`;
    clone.style.width = `${srcRect.width}px`;
    clone.style.height = `${srcRect.height}px`;
    document.body.appendChild(clone);

    requestAnimationFrame(() => {
      const targetX = dstRect.left + dstRect.width / 2 - srcRect.left - srcRect.width / 2;
      const targetY = dstRect.top + dstRect.height / 2 - srcRect.top - srcRect.height / 2;
      clone.style.transform = `translate(${targetX}px, ${targetY}px) scale(0.16)`;
      clone.style.opacity = "0.2";
    });

    setTimeout(() => {
      clone.remove();
      cartBtn.classList.add("cart-bump");
      setTimeout(() => cartBtn.classList.remove("cart-bump"), 350);
    }, 620);
  }

  function handleAddToCart(bookId, quantity = 1, sourceImgEl = null) {
    const res = Store.addToCart(bookId, quantity);
    if (!res.ok) {
      global.Toast?.error(res.reason || "Could not add book to cart.");
      return false;
    }

    if (sourceImgEl) flyToCart(sourceImgEl);
    global.SoundFX?.playCartAdd();
    global.Toast?.success(`Added to cart (${res.quantity} in cart)`, {
      title: res.book.title,
      book: res.book,
    });
    return true;
  }

  /* ==================== CART & WISHLIST DRAWERS ==================== */
  const DRAWER_TRANSITION_MS = 320;
  const drawerCloseTimers = new WeakMap();

  function setDrawerVisibility(drawer, open) {
    if (!drawer) return;
    const pendingTimer = drawerCloseTimers.get(drawer);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      drawerCloseTimers.delete(drawer);
    }

    if (open) {
      drawer.classList.remove("is-closing");
      // Ensure browser registers base state before adding .is-open
      void drawer.offsetWidth;
      drawer.classList.add("is-open");
      drawer.setAttribute("aria-hidden", "false");
    } else if (drawer.classList.contains("is-open")) {
      drawer.classList.remove("is-open");
      drawer.classList.add("is-closing");
      drawer.setAttribute("aria-hidden", "true");
      const timer = setTimeout(() => {
        drawer.classList.remove("is-closing");
        drawerCloseTimers.delete(drawer);
      }, DRAWER_TRANSITION_MS);
      drawerCloseTimers.set(drawer, timer);
    }
  }

  function openDrawer(type) {
    ensureOverlays();
    const id = type === "cart" ? "cart-drawer" : "wishlist-drawer";
    const otherId = type === "cart" ? "wishlist-drawer" : "cart-drawer";
    setDrawerVisibility(document.getElementById(otherId), false);
    setDrawerVisibility(document.getElementById(id), true);
    document.body.classList.add("modal-open");
    if (type === "cart") renderCartDrawer();
    if (type === "wishlist") renderWishlistDrawer();
  }

  function closeDrawers() {
    setDrawerVisibility(document.getElementById("cart-drawer"), false);
    setDrawerVisibility(document.getElementById("wishlist-drawer"), false);
    if (!document.getElementById("quickview-modal")?.classList.contains("is-open")) {
      document.body.classList.remove("modal-open");
    }
  }

  function renderCartDrawer() {
    const body = document.getElementById("cart-drawer-body");
    const footer = document.getElementById("cart-drawer-footer");
    if (!body || !footer) return;

    const items = Store.getCartItemsDetailed();
    const esc = Store.escapeHTML;

    if (items.length === 0) {
      body.innerHTML = renderStateBox({
        icon: "ri-shopping-bag-3-line",
        title: "Your cart is empty",
        message: "Explore our bookstore and add your favorite e-books to get started.",
      });
      footer.innerHTML = "";
      return;
    }

    body.innerHTML = items
      .map(
        ({ book, quantity, lineTotal }) => `
        <div class="drawer-item" data-cart-id="${esc(book.id)}">
          <a href="book.html?id=${encodeURIComponent(book.id)}" class="drawer-item__img-wrap">
            <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="drawer-item__img">
          </a>
          <div class="drawer-item__info">
            <a href="book.html?id=${encodeURIComponent(book.id)}" class="drawer-item__title">${esc(book.title)}</a>
            <span class="drawer-item__meta">${Store.formatPrice(book.price)} &times; ${quantity} = <strong>${Store.formatPrice(lineTotal)}</strong></span>
            <div class="drawer-item__actions">
              <div class="qty-selector qty-selector--sm">
                <button type="button" class="qty-selector__btn" data-cart-dec="${esc(book.id)}" aria-label="Decrease quantity">-</button>
                <span class="qty-selector__val">${quantity}</span>
                <button type="button" class="qty-selector__btn" data-cart-inc="${esc(book.id)}" aria-label="Increase quantity">+</button>
              </div>
              <button type="button" class="drawer-item__remove" data-cart-remove="${esc(book.id)}" aria-label="Remove item">
                <i class="ri-delete-bin-6-line"></i>
              </button>
            </div>
          </div>
        </div>
      `
      )
      .join("");

    const subtotal = Store.getCartSubtotal();
    const shipping = Store.getShippingCost(subtotal);
    const total = subtotal + shipping;

    footer.innerHTML = `
      <div class="cart-summary">
        <div class="cart-summary__row">
          <span>Subtotal</span>
          <span>${Store.formatPrice(subtotal)}</span>
        </div>
        <div class="cart-summary__row">
          <span>Shipping ${subtotal >= Store.FREE_SHIPPING_THRESHOLD ? "(Free over $100)" : ""}</span>
          <span>${shipping === 0 ? "Free" : Store.formatPrice(shipping)}</span>
        </div>
        <div class="cart-summary__row cart-summary__total">
          <span>Total</span>
          <span>${Store.formatPrice(total)}</span>
        </div>
        <a href="checkout.html" class="button cart-summary__checkout">
          Proceed to Checkout <i class="ri-arrow-right-line"></i>
        </a>
      </div>
    `;
  }

  function renderWishlistDrawer() {
    const body = document.getElementById("wishlist-drawer-body");
    if (!body) return;

    const books = Store.getWishlistBooks();
    const esc = Store.escapeHTML;

    if (books.length === 0) {
      body.innerHTML = renderStateBox({
        icon: "ri-heart-3-line",
        title: "Your wishlist is empty",
        message: "Tap the heart icon on any book to save it here for later.",
      });
      return;
    }

    body.innerHTML = books
      .map(
        (book) => `
        <div class="drawer-item" data-wish-id="${esc(book.id)}">
          <a href="book.html?id=${encodeURIComponent(book.id)}" class="drawer-item__img-wrap">
            <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="drawer-item__img">
          </a>
          <div class="drawer-item__info">
            <a href="book.html?id=${encodeURIComponent(book.id)}" class="drawer-item__title">${esc(book.title)}</a>
            <span class="drawer-item__meta">${esc(book.author)} &bull; <strong>${Store.formatPrice(book.price)}</strong></span>
            <div class="drawer-item__actions">
              <button type="button" class="button button--xs" data-wish-move-cart="${esc(book.id)}" ${book.stock <= 0 ? "disabled" : ""}>
                ${book.stock > 0 ? "Add to Cart" : "Out of Stock"}
              </button>
              <button type="button" class="drawer-item__remove" data-action="wishlist" data-wishlist-id="${esc(book.id)}" aria-label="Remove from wishlist">
                <i class="ri-delete-bin-6-line"></i>
              </button>
            </div>
          </div>
        </div>
      `
      )
      .join("");
  }

  function updateBadgesAndHearts() {
    const cartBadge = document.getElementById("cart-badge");
    if (cartBadge) {
      const count = Store.getCartCount();
      cartBadge.textContent = String(count);
      cartBadge.classList.toggle("has-items", count > 0);
    }

    const wishBadge = document.getElementById("wishlist-badge");
    if (wishBadge) {
      const count = Store.getWishlistCount();
      wishBadge.textContent = String(count);
      wishBadge.classList.toggle("has-items", count > 0);
    }

    document.querySelectorAll("[data-wishlist-id]").forEach((btn) => {
      const id = btn.getAttribute("data-wishlist-id");
      const active = Store.isInWishlist(id);
      btn.classList.toggle("is-wishlisted", active);
      const icon = btn.querySelector("i");
      if (icon) {
        icon.className = active ? "ri-heart-3-fill" : "ri-heart-3-line";
      }
      btn.setAttribute("aria-label", active ? "Remove from Wishlist" : "Add to Wishlist");
      btn.setAttribute("title", active ? "Remove from Wishlist" : "Add to Wishlist");
    });
  }

  /* ==================== SEARCH AUTOCOMPLETE ==================== */
  function initSearch() {
    const searchInput = document.getElementById("search-input") || document.querySelector(".search_input");
    const resultsBox = document.getElementById("search-results");
    const searchForm = document.querySelector(".search_form");
    if (!searchInput || !resultsBox) return;

    searchForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      renderSearchResults(searchInput.value);
    });

    searchInput.addEventListener("input", () => {
      global.SoundFX?.playSearchType();
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        renderSearchResults(searchInput.value);
      }, 120);
    });

    resultsBox.addEventListener("click", (e) => {
      const item = e.target.closest("[data-search-book-id]");
      if (!item) return;
      const id = item.getAttribute("data-search-book-id");
      document.getElementById("search-content")?.classList.remove("show-search");
      global.location.href = `book.html?id=${encodeURIComponent(id)}`;
    });
  }

  function renderSearchResults(rawQuery) {
    const resultsBox = document.getElementById("search-results");
    if (!resultsBox) return;
    const q = (rawQuery || "").trim().toLowerCase();

    if (!q) {
      resultsBox.innerHTML = "";
      resultsBox.classList.remove("has-results");
      return;
    }

    const matches = Store.state.books
      .filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
      )
      .slice(0, 8);

    const esc = Store.escapeHTML;
    resultsBox.classList.add("has-results");

    if (matches.length === 0) {
      resultsBox.innerHTML = `
        <div class="search_empty">
          <i class="ri-search-eye-line"></i>
          <p>No books found matching "<strong>${esc(rawQuery)}</strong>"</p>
        </div>
      `;
      return;
    }

    resultsBox.innerHTML = matches
      .map(
        (b) => `
        <button type="button" class="search_result-item" data-search-book-id="${esc(b.id)}">
          <img src="${esc(b.image_url)}" alt="${esc(b.title)}" class="search_result-img">
          <div class="search_result-info">
            <span class="search_result-title">${esc(b.title)}</span>
            <span class="search_result-meta">${esc(b.author)} &bull; ${esc(b.category)}</span>
          </div>
          <span class="search_result-price">${Store.formatPrice(b.price)}</span>
        </button>
      `
      )
      .join("");
  }

  /* ==================== DYNAMIC SECTIONS (INDEX.HTML) ==================== */
  function renderFeaturedSection() {
    const wrapper = document.getElementById("featured-wrapper");
    if (!wrapper) return;

    if (Store.state.loading) {
      wrapper.innerHTML = renderSkeletonCards(4, "swiper-slide");
      return;
    }

    if (Store.state.error) {
      wrapper.innerHTML = `<div class="swiper-slide state-slide">${renderStateBox({
        icon: "ri-wifi-off-line",
        title: "Unable to load featured books",
        message: Store.state.error,
        showRetry: true,
      })}</div>`;
      return;
    }

    const featured = Store.getFeaturedBooks();
    if (featured.length === 0) {
      wrapper.innerHTML = `<div class="swiper-slide state-slide">${renderStateBox({
        icon: "ri-book-2-line",
        title: "No featured books available",
        message: "Check back soon for curated featured titles.",
      })}</div>`;
      return;
    }

    wrapper.innerHTML = featured.map((book) => renderBookCardHTML(book, "swiper-slide")).join("");
    if (global.swiperFeatured?.update) {
      global.swiperFeatured.update();
    }
  }

  function renderRecentlyViewedSection() {
    const section = document.getElementById("recently-viewed");
    const grid = document.getElementById("recently-viewed-grid");
    if (!section || !grid) return;

    const books = Store.getRecentlyViewedBooks();
    if (books.length === 0) {
      section.hidden = true;
      return;
    }

    section.hidden = false;
    grid.innerHTML = books.slice(0, 4).map((b) => renderBookCardHTML(b, "catalog-card")).join("");
  }

  /* ==================== GLOBAL EVENT DELEGATION ==================== */
  function bindGlobalEvents() {
    if (document.body.dataset.uiBound) return;
    document.body.dataset.uiBound = "1";

    document.getElementById("cart-button")?.addEventListener("click", () => openDrawer("cart"));
    document.getElementById("wishlist-button")?.addEventListener("click", () => openDrawer("wishlist"));

    document.addEventListener("click", (e) => {
      // Quick View close
      if (e.target.closest("#qv-close") || e.target.hasAttribute("data-close-qv")) {
        closeQuickView();
        return;
      }

      // Drawer close
      const closeDrawerBtn = e.target.closest("[data-close-drawer]");
      if (closeDrawerBtn) {
        closeDrawers();
        return;
      }

      // Retry books fetch
      if (e.target.closest('[data-action="retry-books"]')) {
        Store.fetchBooks({ force: true });
        return;
      }

      // Book card actions
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        const action = actionBtn.getAttribute("data-action");
        const bookId = actionBtn.getAttribute("data-book-id") || actionBtn.getAttribute("data-wishlist-id");

        if (action === "quickview" && bookId) {
          e.preventDefault();
          openQuickView(bookId);
          return;
        }
        if (action === "details" && bookId) {
          e.preventDefault();
          global.location.href = `book.html?id=${encodeURIComponent(bookId)}`;
          return;
        }
        if (action === "wishlist" && bookId) {
          e.preventDefault();
          const res = Store.toggleWishlist(bookId);
          global.SoundFX?.playWishlist(res.added);
          if (res.book) {
            global.Toast?.show({
              title: res.book.title,
              message: res.added ? "Saved to your wishlist" : "Removed from your wishlist",
              type: res.added ? "success" : "info",
              book: res.book,
            });
          }
          return;
        }
      }

      // Cart drawer item controls
      const decId = e.target.closest("[data-cart-dec]")?.getAttribute("data-cart-dec");
      if (decId) {
        const item = Store.state.cart.find((i) => i.id === decId);
        if (item) {
          Store.updateCartQuantity(decId, item.quantity - 1);
          global.SoundFX?.playClick();
        }
        return;
      }

      const incId = e.target.closest("[data-cart-inc]")?.getAttribute("data-cart-inc");
      if (incId) {
        const item = Store.state.cart.find((i) => i.id === incId);
        if (item) {
          const res = Store.updateCartQuantity(incId, item.quantity + 1);
          if (!res.ok && res.reason) {
            global.Toast?.warning(res.reason);
          } else {
            global.SoundFX?.playClick();
          }
        }
        return;
      }

      const remId = e.target.closest("[data-cart-remove]")?.getAttribute("data-cart-remove");
      if (remId) {
        Store.removeFromCart(remId);
        global.SoundFX?.playCartRemove();
        return;
      }

      const moveCartId = e.target.closest("[data-wish-move-cart]")?.getAttribute("data-wish-move-cart");
      if (moveCartId) {
        const img = e.target.closest(".drawer-item")?.querySelector("img");
        handleAddToCart(moveCartId, 1, img);
      }
    });

    // Escape key closes Quick View, Drawers, Search, Login
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeQuickView();
        closeDrawers();
        document.getElementById("search-content")?.classList.remove("show-search");
        document.getElementById("login-content")?.classList.remove("show-login");
      }
    });
  }

  function initScrollRevealObserver() {
    const targets = [
      document.getElementById("catalog"),
      document.getElementById("recently-viewed"),
    ].filter(Boolean);

    if (targets.length === 0) return;

    const reducedMotion =
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || typeof global.IntersectionObserver !== "function") {
      targets.forEach((el) => el.classList.add("is-revealed"));
      return;
    }

    const observer = new global.IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            entry.target.classList.remove("reveal-pending");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    targets.forEach((el) => {
      el.classList.add("reveal-pending");
      observer.observe(el);
    });
  }

  function init() {
    ensureOverlays();
    bindGlobalEvents();
    initSearch();
    initScrollRevealObserver();
    updateBadgesAndHearts();

    Store.on("books:loading", () => {
      renderFeaturedSection();
    });
    Store.on("books:updated", () => {
      renderFeaturedSection();
      renderRecentlyViewedSection();
      updateBadgesAndHearts();
    });
    Store.on("books:error", () => {
      renderFeaturedSection();
    });
    Store.on("cart:updated", () => {
      updateBadgesAndHearts();
      if (document.getElementById("cart-drawer")?.classList.contains("is-open")) {
        renderCartDrawer();
      }
    });
    Store.on("wishlist:updated", () => {
      updateBadgesAndHearts();
      if (document.getElementById("wishlist-drawer")?.classList.contains("is-open")) {
        renderWishlistDrawer();
      }
    });
    Store.on("recent:updated", renderRecentlyViewedSection);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.StoreUI = {
    renderBookCardHTML,
    renderSkeletonCards,
    renderStateBox,
    openQuickView,
    closeQuickView,
    openDrawer,
    closeDrawers,
    handleAddToCart,
    flyToCart,
  };
})(window);
