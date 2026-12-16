/**
 * Catalog Filtering & Sorting Module
 * Category pills, price/rating/newest/featured sorting, clear filters, Supabase data integration.
 */
(function (global) {
  "use strict";

  const Store = global.BookStore;
  const UI = global.StoreUI;

  const filterState = {
    category: "all",
    sort: "featured",
  };

  function getFilteredAndSortedBooks() {
    let list = [...Store.state.books];

    if (filterState.category !== "all") {
      const target = filterState.category.toLowerCase();
      list = list.filter((b) => b.category.toLowerCase() === target);
    }

    switch (filterState.sort) {
      case "price_asc":
        list.sort((a, b) => a.price - b.price);
        break;
      case "price_desc":
        list.sort((a, b) => b.price - a.price);
        break;
      case "rating_desc":
        list.sort((a, b) => b.rating - a.rating || a.price - b.price);
        break;
      case "newest":
        list.sort((a, b) => {
          if (a.is_new !== b.is_new) return a.is_new ? -1 : 1;
          return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        });
        break;
      case "featured":
      default:
        list.sort((a, b) => {
          if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
          return b.rating - a.rating;
        });
        break;
    }

    return list;
  }

  function renderCategoryPills() {
    const container = document.getElementById("catalog-categories");
    if (!container) return;

    const categories = Store.getCategories();
    const esc = Store.escapeHTML;

    const pills = [
      `<button type="button" class="cat-pill ${filterState.category === "all" ? "is-active" : ""}" data-category="all">All Books</button>`,
      ...categories.map(
        (cat) =>
          `<button type="button" class="cat-pill ${filterState.category.toLowerCase() === cat.toLowerCase() ? "is-active" : ""}" data-category="${esc(cat)}">${esc(cat)}</button>`
      ),
    ];

    container.innerHTML = pills.join("");
  }

  function renderCatalogGrid() {
    const grid = document.getElementById("catalog-grid");
    const countEl = document.getElementById("catalog-count");
    if (!grid) return;

    if (Store.state.loading) {
      grid.innerHTML = UI.renderSkeletonCards(4, "catalog-card");
      if (countEl) countEl.textContent = "Loading catalog...";
      return;
    }

    if (Store.state.error) {
      grid.innerHTML = UI.renderStateBox({
        icon: "ri-wifi-off-line",
        title: "Unable to load catalog",
        message: Store.state.error,
        showRetry: true,
      });
      if (countEl) countEl.textContent = "";
      return;
    }

    const books = getFilteredAndSortedBooks();
    if (countEl) {
      countEl.textContent = `Showing ${books.length} ${books.length === 1 ? "book" : "books"}`;
    }

    if (books.length === 0) {
      grid.innerHTML = UI.renderStateBox({
        icon: "ri-filter-off-line",
        title: "No books match your filters",
        message: "Try selecting a different category or clearing your active filters.",
      });
      return;
    }

    grid.innerHTML = books.map((b) => UI.renderBookCardHTML(b, "catalog-card")).join("");
  }

  function resetFilters() {
    filterState.category = "all";
    filterState.sort = "featured";
    const sortSelect = document.getElementById("catalog-sort");
    if (sortSelect) sortSelect.value = "featured";
    renderCategoryPills();
    renderCatalogGrid();
  }

  function init() {
    const categoriesEl = document.getElementById("catalog-categories");
    const sortSelect = document.getElementById("catalog-sort");
    const clearBtn = document.getElementById("catalog-clear");

    if (!categoriesEl) return;

    categoriesEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-category]");
      if (!btn) return;
      filterState.category = btn.getAttribute("data-category") || "all";
      renderCategoryPills();
      renderCatalogGrid();
    });

    sortSelect?.addEventListener("change", (e) => {
      filterState.sort = e.target.value;
      renderCatalogGrid();
    });

    clearBtn?.addEventListener("click", resetFilters);

    Store.on("books:loading", renderCatalogGrid);
    Store.on("books:updated", () => {
      renderCategoryPills();
      renderCatalogGrid();
    });
    Store.on("books:error", renderCatalogGrid);

    if (Store.state.books.length > 0) {
      renderCategoryPills();
      renderCatalogGrid();
    } else if (Store.state.error) {
      renderCatalogGrid();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.CatalogUI = {
    resetFilters,
    renderCatalogGrid,
  };
})(window);
