/**
 * Seamless Continuous Marquees
 * - New Books Row 1 (moves left) & Row 2 (moves right), pause on hover
 * - Testimonials Row (smooth continuous marquee), pause on hover
 */
(function (global) {
  "use strict";

  const Store = global.BookStore;

  function renderNewBookCard(book) {
    const esc = Store.escapeHTML;
    const hasDiscount = book.original_price && book.original_price > book.price;

    return `
      <a href="book.html?id=${encodeURIComponent(book.id)}" class="new_card marquee_card" data-book-id="${esc(book.id)}">
        <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="new_img" loading="lazy">
        <div>
          <h3 class="new_title">${esc(book.title)}</h3>
          <p class="new_author">${esc(book.author)}</p>
          <div class="new_prices">
            <span class="new_discount">${Store.formatPrice(book.price)}</span>
            ${hasDiscount ? `<span class="new_price">${Store.formatPrice(book.original_price)}</span>` : ""}
          </div>
          <div class="new_stars" aria-label="Rated ${book.rating} out of 5">
            ${Store.renderStarsHTML(book.rating)}
          </div>
        </div>
      </a>
    `;
  }

  function buildSeamlessTrack(trackEl, itemsHTML, minCopies = 2) {
    if (!trackEl) return;
    // Duplicate enough times so the track never shows gaps on ultra-wide screens
    let repeated = "";
    for (let i = 0; i < minCopies; i++) {
      repeated += `<div class="marquee_group" ${i > 0 ? 'aria-hidden="true"' : ""}>${itemsHTML}</div>`;
    }
    trackEl.innerHTML = repeated;
  }

  function renderNewBooksMarquee() {
    const container = document.getElementById("new-books-marquees");
    if (!container) return;

    if (Store.state.loading) {
      container.innerHTML = `
        <div class="marquee_state">
          <div class="skeleton skeleton-line"></div>
        </div>
      `;
      return;
    }

    if (Store.state.error) {
      container.innerHTML = global.StoreUI.renderStateBox({
        icon: "ri-wifi-off-line",
        title: "Unable to load new books",
        message: Store.state.error,
        showRetry: true,
      });
      return;
    }

    const newBooks = Store.getNewBooks();
    if (newBooks.length === 0) {
      container.innerHTML = global.StoreUI.renderStateBox({
        icon: "ri-bookmark-line",
        title: "No new releases yet",
        message: "New arrivals will appear here as soon as they are added.",
      });
      return;
    }

    // Ensure enough cards per row for smooth continuous marquee even with few books
    let row1Books = [...newBooks];
    while (row1Books.length < 5) {
      row1Books = row1Books.concat(newBooks);
    }
    const row2Books = [...row1Books].reverse();

    const row1HTML = row1Books.map(renderNewBookCard).join("");
    const row2HTML = row2Books.map(renderNewBookCard).join("");

    container.innerHTML = `
      <div class="marquee_viewport" aria-label="New books row 1">
        <div class="marquee_track marquee_track--left" id="new-marquee-1"></div>
      </div>
      <div class="marquee_viewport" aria-label="New books row 2">
        <div class="marquee_track marquee_track--right" id="new-marquee-2"></div>
      </div>
    `;

    buildSeamlessTrack(document.getElementById("new-marquee-1"), row1HTML, 2);
    buildSeamlessTrack(document.getElementById("new-marquee-2"), row2HTML, 2);
  }

  function initTestimonialMarquee() {
    const wrapper = document.querySelector(".testimonial_swiper .swiper-wrapper");
    const swiperContainer = document.querySelector(".testimonial_swiper");
    if (!wrapper || !swiperContainer) return;

    const cards = Array.from(wrapper.querySelectorAll(".testimonial_card"));
    if (cards.length === 0) return;

    const cardsHTML = cards
      .map((card) => {
        card.classList.remove("swiper-slide");
        card.classList.add("marquee_card");
        return card.outerHTML;
      })
      .join("");

    swiperContainer.classList.remove("swiper");
    swiperContainer.classList.add("marquee_viewport");
    swiperContainer.innerHTML = `<div class="marquee_track marquee_track--left marquee_track--slow" id="testimonial-marquee"></div>`;
    buildSeamlessTrack(document.getElementById("testimonial-marquee"), cardsHTML, 2);
  }

  function init() {
    initTestimonialMarquee();
    Store.on("books:loading", renderNewBooksMarquee);
    Store.on("books:updated", renderNewBooksMarquee);
    Store.on("books:error", renderNewBooksMarquee);

    if (Store.state.books.length > 0 || Store.state.error) {
      renderNewBooksMarquee();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
