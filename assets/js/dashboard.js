/**
 * User Dashboard Controller (dashboard.html)
 * Reuses AuthSession, BookStore, and StoreUI.
 * Sections: Overview, My Profile, My Orders (+ Order Details Modal), My Wishlist, Account Settings.
 */
(function (global) {
  "use strict";

  const Store = global.BookStore;
  const UI = global.StoreUI;
  const VALID_TABS = ["overview", "profile", "orders", "wishlist", "settings"];

  let activeUser = null;
  let profileData = null;
  let ordersList = [];
  let ordersLoading = false;
  let ordersError = null;
  let isSavingProfile = false;
  let isUpdatingPassword = false;
  let redirecting = false;

  const esc = (s) => (Store?.escapeHTML ? Store.escapeHTML(s) : String(s || ""));

  function formatDate(dateStr) {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function getInitials(name, email) {
    const src = (name || email || "U").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
  }

  function getUserDisplayName() {
    return (
      (profileData?.full_name || "").trim() ||
      (activeUser?.user_metadata?.full_name || "").trim() ||
      (activeUser?.email ? activeUser.email.split("@")[0] : "Reader")
    );
  }

  function statusBadgeHTML(status, kind = "order") {
    const val = String(status || "pending").toLowerCase();
    let modifier = "pending";
    if (val === "completed" || val === "paid" || val === "delivered") modifier = "success";
    else if (val === "cancelled" || val === "failed") modifier = "danger";
    else if (val === "processing" || val === "shipped") modifier = "info";

    return `<span class="dash_status-badge dash_status-badge--${modifier}" data-kind="${esc(kind)}">${esc(val)}</span>`;
  }

  /* ==================== TAB NAVIGATION ==================== */
  function switchTab(tabName) {
    const tab = VALID_TABS.includes(tabName) ? tabName : "overview";

    document.querySelectorAll("[data-dash-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-dash-tab") === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    VALID_TABS.forEach((name) => {
      const panel = document.getElementById(`panel-${name}`);
      if (panel) panel.hidden = name !== tab;
    });

    if (global.location.hash !== `#${tab}`) {
      history.replaceState(null, "", `#${tab}`);
    }
  }

  /* ==================== PROFILE ==================== */
  async function loadProfile(user) {
    if (!user || !global.supabaseClient) return;

    try {
      const { data, error } = await global.supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        console.warn("[Dashboard] Profile fetch warning:", error.message);
      }

      profileData = data || {
        id: user.id,
        full_name: user.user_metadata?.full_name || "",
        email: user.email || "",
        created_at: user.created_at || null,
      };
    } catch {
      profileData = {
        id: user.id,
        full_name: user.user_metadata?.full_name || "",
        email: user.email || "",
        created_at: user.created_at || null,
      };
    }

    renderUserIdentity();
    renderProfileForm();
    renderSettingsInfo();
  }

  function renderUserIdentity() {
    const name = getUserDisplayName();
    const email = activeUser?.email || "";

    const avatarEl = document.getElementById("dash-avatar");
    const sideNameEl = document.getElementById("dash-sidebar-name");
    const sideEmailEl = document.getElementById("dash-sidebar-email");
    const welcomeEl = document.getElementById("dash-welcome-title");

    if (avatarEl) avatarEl.textContent = getInitials(name, email);
    if (sideNameEl) sideNameEl.textContent = name;
    if (sideEmailEl) sideEmailEl.textContent = email;
    if (welcomeEl) welcomeEl.textContent = `Welcome back, ${name}!`;
  }

  function renderProfileForm() {
    const nameInput = document.getElementById("profile-full-name");
    const emailInput = document.getElementById("profile-email");
    const idInput = document.getElementById("profile-id");
    const createdInput = document.getElementById("profile-created");

    if (nameInput) nameInput.value = getUserDisplayName();
    if (emailInput) emailInput.value = activeUser?.email || profileData?.email || "";
    if (idInput) idInput.value = activeUser?.id || "";
    if (createdInput) {
      createdInput.value = formatDate(profileData?.created_at || activeUser?.created_at);
    }
  }

  function showAlert(boxId, type, message) {
    const box = document.getElementById(boxId);
    if (!box) return;
    const icon =
      type === "success" ? "ri-checkbox-circle-line" : "ri-error-warning-line";
    box.className = `auth_alert auth_alert--${type}`;
    box.innerHTML = `
      <i class="${icon}" aria-hidden="true"></i>
      <div><p>${esc(message)}</p></div>
    `;
    box.hidden = false;
  }

  function hideAlert(boxId) {
    const box = document.getElementById(boxId);
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
    }
  }

  async function handleProfileSubmit(e) {
    e.preventDefault();
    if (isSavingProfile || !activeUser || !global.supabaseClient) return;

    hideAlert("profile-feedback");
    const nameInput = document.getElementById("profile-full-name");
    const errEl = document.getElementById("error-profile-name");
    const submitBtn = document.getElementById("profile-submit");

    const fullName = (nameInput?.value || "").trim();
    if (errEl) errEl.textContent = "";
    nameInput?.classList.remove("is-invalid");

    if (fullName.length < 2) {
      if (errEl) errEl.textContent = "Full name must be at least 2 characters.";
      nameInput?.classList.add("is-invalid");
      nameInput?.focus();
      return;
    }

    const originalHTML = submitBtn?.innerHTML || "Save Changes";
    isSavingProfile = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="ri-loader-4-line auth_spin"></i> Saving...';
    }

    try {
      // Upsert authenticated user's profile row safely (scoped to activeUser.id)
      const { error: profileErr } = await global.supabaseClient
        .from("profiles")
        .upsert(
          { id: activeUser.id, full_name: fullName },
          { onConflict: "id" }
        );

      if (profileErr) throw profileErr;

      // Keep Supabase Auth user metadata in sync
      const { error: metaErr } = await global.supabaseClient.auth.updateUser({
        data: { full_name: fullName },
      });
      if (metaErr) {
        console.warn("[Dashboard] Metadata sync warning:", metaErr.message);
      }

      profileData = { ...(profileData || {}), id: activeUser.id, full_name: fullName };
      renderUserIdentity();
      await global.AuthSession?.refreshUser?.();

      showAlert("profile-feedback", "success", "Profile updated successfully.");
      global.Toast?.success("Profile updated!");
    } catch (err) {
      const msg = err?.message || "Could not update profile.";
      showAlert("profile-feedback", "error", msg);
      global.Toast?.error(msg);
    } finally {
      isSavingProfile = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHTML;
      }
    }
  }

  /* ==================== ORDERS & ORDER DETAILS ==================== */
  async function loadOrders(user) {
    if (!user || !global.supabaseClient) return;

    ordersLoading = true;
    ordersError = null;
    renderOrdersPanels();

    try {
      const { data, error } = await global.supabaseClient
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      ordersList = data || [];
      ordersLoading = false;
    } catch (err) {
      ordersLoading = false;
      ordersError = err?.message || "Unable to load your orders right now.";
    }

    renderOverviewStats();
    renderOrdersPanels();
  }

  function renderOverviewStats() {
    const totalEl = document.getElementById("stat-total-orders");
    const pendingEl = document.getElementById("stat-pending-orders");
    const wishEl = document.getElementById("stat-wishlist-count");

    const pendingCount = ordersList.filter(
      (o) => String(o.status || "pending").toLowerCase() === "pending"
    ).length;

    if (totalEl) totalEl.textContent = String(ordersList.length);
    if (pendingEl) pendingEl.textContent = String(pendingCount);
    if (wishEl && Store) wishEl.textContent = String(Store.getWishlistCount());
  }

  function renderOrdersTableHTML(orders) {
    return `
      <div class="dash_table-wrap">
        <table class="dash_table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Date</th>
              <th>Total</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${orders
              .map(
                (o) => `
              <tr>
                <td data-label="Order ID"><code class="dash_order-id">#${esc(String(o.id).slice(0, 8))}</code></td>
                <td data-label="Date">${esc(formatDate(o.created_at))}</td>
                <td data-label="Total"><strong>${Store.formatPrice(o.total_amount)}</strong></td>
                <td data-label="Payment">${statusBadgeHTML(o.payment_status, "payment")}</td>
                <td data-label="Status">${statusBadgeHTML(o.status, "order")}</td>
                <td data-label="Action">
                  <button type="button" class="button button--xs" data-view-order="${esc(o.id)}">
                    View Details
                  </button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderOrdersPanels() {
    const recentEl = document.getElementById("dash-recent-orders");
    const fullEl = document.getElementById("dash-orders-container");

    if (ordersLoading) {
      const loadingHTML = UI.renderStateBox({
        icon: "ri-loader-4-line",
        title: "Loading orders...",
        message: "Fetching your order history from Supabase.",
      });
      if (recentEl) recentEl.innerHTML = loadingHTML;
      if (fullEl) fullEl.innerHTML = loadingHTML;
      return;
    }

    if (ordersError) {
      const errHTML = UI.renderStateBox({
        icon: "ri-wifi-off-line",
        title: "Could not load orders",
        message: ordersError,
      });
      if (recentEl) recentEl.innerHTML = errHTML;
      if (fullEl) fullEl.innerHTML = errHTML;
      return;
    }

    if (ordersList.length === 0) {
      const emptyHTML = UI.renderStateBox({
        icon: "ri-shopping-bag-3-line",
        title: "No orders yet",
        message: "Once you place an order, it will appear here for tracking.",
      });
      if (recentEl) recentEl.innerHTML = emptyHTML;
      if (fullEl) fullEl.innerHTML = emptyHTML;
      return;
    }

    if (recentEl) recentEl.innerHTML = renderOrdersTableHTML(ordersList.slice(0, 3));
    if (fullEl) fullEl.innerHTML = renderOrdersTableHTML(ordersList);
  }

  async function openOrderDetails(orderId) {
    if (!activeUser || !global.supabaseClient) return;

    // Verify ownership against authenticated user's loaded orders
    const order = ordersList.find((o) => String(o.id) === String(orderId));
    if (!order || String(order.user_id) !== String(activeUser.id)) {
      global.Toast?.error("Order not found or access denied.");
      return;
    }

    const modal = document.getElementById("order-details-modal");
    const body = document.getElementById("order-modal-body");
    if (!modal || !body) return;

    body.innerHTML = UI.renderStateBox({
      icon: "ri-loader-4-line",
      title: "Loading order details...",
      message: "Fetching purchased books.",
    });
    modal.classList.add("is-open");
    document.body.classList.add("modal-open");

    try {
      const { data: items, error } = await global.supabaseClient
        .from("order_items")
        .select("*")
        .eq("order_id", order.id);

      if (error) throw error;

      const safeItems = items || [];
      const computedSubtotal =
        order.subtotal !== null && order.subtotal !== undefined
          ? Number(order.subtotal)
          : safeItems.reduce((sum, it) => sum + Number(it.price || 0) * (it.quantity || 1), 0);
      const shippingCost =
        order.shipping_cost !== null && order.shipping_cost !== undefined
          ? Number(order.shipping_cost)
          : Math.max(0, Number(order.total_amount || 0) - computedSubtotal);

      body.innerHTML = `
        <div class="dash_order-detail">
          <div class="dash_order-head">
            <div>
              <span class="qv-modal__category">Order Details</span>
              <h2 class="qv-modal__title" id="order-modal-title">Order #${esc(String(order.id).slice(0, 8))}</h2>
              <p class="dash_order-date">Placed on ${esc(formatDate(order.created_at))}</p>
            </div>
            <div class="dash_order-badges">
              ${statusBadgeHTML(order.payment_status, "payment")}
              ${statusBadgeHTML(order.status, "order")}
            </div>
          </div>

          <div class="dash_order-meta grid">
            <div class="dash_order-meta-box">
              <h3>Customer</h3>
              <p>${esc(order.customer_name || getUserDisplayName())}</p>
              <p>${esc(order.customer_email || activeUser.email || "-")}</p>
              ${order.customer_phone ? `<p>${esc(order.customer_phone)}</p>` : ""}
            </div>
            <div class="dash_order-meta-box">
              <h3>Shipping Address</h3>
              <p>${esc(order.shipping_address || "Not provided")}</p>
            </div>
          </div>

          <div class="dash_order-items">
            <h3>Purchased Books</h3>
            ${
              safeItems.length === 0
                ? '<p class="dash_help">No line items recorded for this order.</p>'
                : safeItems
                    .map((item) => {
                      const img = Store.resolveBookImage(item.book_image);
                      const qty = item.quantity || 1;
                      const unit = Number(item.price || 0);
                      return `
                        <div class="checkout_item">
                          <img src="${esc(img)}" alt="${esc(item.book_title || "Book")}" class="checkout_item-img">
                          <div class="checkout_item-info">
                            <span class="checkout_item-title">${esc(item.book_title || "Book")}</span>
                            <span class="checkout_item-meta">Qty: ${qty} &times; ${Store.formatPrice(unit)}</span>
                          </div>
                          <strong class="checkout_item-total">${Store.formatPrice(unit * qty)}</strong>
                        </div>
                      `;
                    })
                    .join("")
            }
          </div>

          <div class="cart-summary">
            <div class="cart-summary__row">
              <span>Subtotal</span>
              <span>${Store.formatPrice(computedSubtotal)}</span>
            </div>
            <div class="cart-summary__row">
              <span>Shipping</span>
              <span>${shippingCost === 0 ? "Free" : Store.formatPrice(shippingCost)}</span>
            </div>
            <div class="cart-summary__row cart-summary__total">
              <span>Total Amount</span>
              <span>${Store.formatPrice(order.total_amount)}</span>
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      body.innerHTML = UI.renderStateBox({
        icon: "ri-error-warning-line",
        title: "Could not load order items",
        message: err?.message || "Please try again.",
      });
    }
  }

  function closeOrderDetails() {
    const modal = document.getElementById("order-details-modal");
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.classList.remove("modal-open");
  }

  /* ==================== WISHLIST ==================== */
  function renderDashboardWishlist() {
    const grid = document.getElementById("dash-wishlist-grid");
    renderOverviewStats();
    if (!grid || !Store) return;

    const books = Store.getWishlistBooks();
    if (books.length === 0) {
      grid.innerHTML = UI.renderStateBox({
        icon: "ri-heart-3-line",
        title: "Your wishlist is empty",
        message: "Tap the heart icon on any book in the store to save it here.",
      });
      return;
    }

    grid.innerHTML = books
      .map(
        (book) => `
      <article class="dash_wish-card" data-wish-book="${esc(book.id)}">
        <a href="book.html?id=${encodeURIComponent(book.id)}" class="dash_wish-img-wrap">
          <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="dash_wish-img" loading="lazy">
        </a>
        <div class="dash_wish-body">
          <a href="book.html?id=${encodeURIComponent(book.id)}" class="dash_wish-title">${esc(book.title)}</a>
          <p class="dash_wish-author">${esc(book.author)}</p>
          <strong class="dash_wish-price">${Store.formatPrice(book.price)}</strong>
          <div class="dash_wish-actions">
            <button type="button" class="button button--xs" data-dash-add-cart="${esc(book.id)}" ${book.stock <= 0 ? "disabled" : ""}>
              ${book.stock > 0 ? "Add to Cart" : "Out of Stock"}
            </button>
            <a href="book.html?id=${encodeURIComponent(book.id)}" class="catalog_clear dash_wish-view">View</a>
            <button type="button" class="drawer-item__remove" data-action="wishlist" data-wishlist-id="${esc(book.id)}" aria-label="Remove from wishlist" title="Remove">
              <i class="ri-delete-bin-6-line"></i>
            </button>
          </div>
        </div>
      </article>
    `
      )
      .join("");
  }

  /* ==================== ACCOUNT SETTINGS ==================== */
  function renderSettingsInfo() {
    const emailEl = document.getElementById("settings-email");
    const verEl = document.getElementById("settings-verified");
    const lastEl = document.getElementById("settings-last-signin");

    if (emailEl) emailEl.textContent = activeUser?.email || "-";
    if (verEl) {
      verEl.textContent = activeUser?.email_confirmed_at ? "Verified" : "Pending Verification";
    }
    if (lastEl) {
      lastEl.textContent = formatDate(activeUser?.last_sign_in_at);
    }
  }

  function evaluatePassword(password) {
    return {
      length: password.length >= 8,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      number: /[0-9]/.test(password),
      special: /[^A-Za-z0-9\s]/.test(password),
    };
  }

  function updatePasswordChecklist(password) {
    const list = document.getElementById("settings-password-rules");
    if (!list) return;
    const checks = evaluatePassword(password);
    Object.entries(checks).forEach(([rule, passed]) => {
      const item = list.querySelector(`[data-rule="${rule}"]`);
      if (!item) return;
      item.classList.toggle("is-valid", passed);
      const icon = item.querySelector("i");
      if (icon) {
        icon.className = passed
          ? "ri-checkbox-circle-fill"
          : "ri-checkbox-blank-circle-line";
      }
    });
  }

  async function handlePasswordChange(e) {
    e.preventDefault();
    if (isUpdatingPassword || !activeUser || !global.supabaseClient) return;

    hideAlert("settings-password-feedback");
    const passInput = document.getElementById("settings-new-password");
    const confirmInput = document.getElementById("settings-confirm-password");
    const errPass = document.getElementById("error-settings-new-password");
    const errConfirm = document.getElementById("error-settings-confirm-password");
    const submitBtn = document.getElementById("settings-password-submit");

    const pw = passInput?.value || "";
    const confirm = confirmInput?.value || "";
    const checks = evaluatePassword(pw);
    const strong = checks.length && checks.upper && checks.lower && checks.number && checks.special;

    if (errPass) errPass.textContent = "";
    if (errConfirm) errConfirm.textContent = "";
    passInput?.classList.remove("is-invalid");
    confirmInput?.classList.remove("is-invalid");

    if (!strong) {
      if (errPass) {
        errPass.textContent =
          "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.";
      }
      passInput?.classList.add("is-invalid");
      passInput?.focus();
      return;
    }

    if (pw !== confirm) {
      if (errConfirm) errConfirm.textContent = "Passwords do not match.";
      confirmInput?.classList.add("is-invalid");
      confirmInput?.focus();
      return;
    }

    const originalHTML = submitBtn?.innerHTML || "Update Password";
    isUpdatingPassword = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="ri-loader-4-line auth_spin"></i> Updating...';
    }

    try {
      const { error } = await global.supabaseClient.auth.updateUser({ password: pw });
      if (error) throw error;

      document.getElementById("settings-password-form")?.reset();
      updatePasswordChecklist("");
      showAlert("settings-password-feedback", "success", "Your password has been updated.");
      global.Toast?.success("Password updated successfully!");
    } catch (err) {
      const msg = err?.message || "Could not update password.";
      showAlert("settings-password-feedback", "error", msg);
      global.Toast?.error(msg);
    } finally {
      isUpdatingPassword = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHTML;
      }
    }
  }

  /* ==================== INIT & EVENT BINDING ==================== */
  function bindEvents() {
    if (document.body.dataset.dashboardBound) return;
    document.body.dataset.dashboardBound = "1";

    document.addEventListener("click", (e) => {
      const tabBtn = e.target.closest("[data-dash-tab]");
      if (tabBtn) {
        switchTab(tabBtn.getAttribute("data-dash-tab"));
        return;
      }

      const jumpBtn = e.target.closest("[data-dash-jump]");
      if (jumpBtn) {
        switchTab(jumpBtn.getAttribute("data-dash-jump"));
        return;
      }

      const viewOrderBtn = e.target.closest("[data-view-order]");
      if (viewOrderBtn) {
        openOrderDetails(viewOrderBtn.getAttribute("data-view-order"));
        return;
      }

      if (e.target.closest("#order-modal-close") || e.target.hasAttribute("data-close-order-modal")) {
        closeOrderDetails();
        return;
      }

      const addCartId = e.target.closest("[data-dash-add-cart]")?.getAttribute("data-dash-add-cart");
      if (addCartId) {
        const img = e.target.closest(".dash_wish-card")?.querySelector("img");
        UI.handleAddToCart(addCartId, 1, img);
        return;
      }

      const toggleBtn = e.target.closest("[data-toggle-dash-password]");
      if (toggleBtn) {
        const targetId = toggleBtn.getAttribute("data-toggle-dash-password");
        const input = document.getElementById(targetId);
        if (!input) return;
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        toggleBtn.setAttribute("aria-pressed", show ? "true" : "false");
        const icon = toggleBtn.querySelector("i");
        if (icon) icon.className = show ? "ri-eye-off-line" : "ri-eye-line";
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeOrderDetails();
    });

    document.getElementById("dash-logout-btn")?.addEventListener("click", () => {
      global.AuthSession?.logout?.();
    });
    document.getElementById("settings-logout-btn")?.addEventListener("click", () => {
      global.AuthSession?.logout?.();
    });
    document.getElementById("orders-refresh-btn")?.addEventListener("click", () => {
      if (activeUser) loadOrders(activeUser);
    });

    document.getElementById("profile-form")?.addEventListener("submit", handleProfileSubmit);
    document.getElementById("settings-password-form")?.addEventListener("submit", handlePasswordChange);
    document.getElementById("settings-new-password")?.addEventListener("input", (e) => {
      updatePasswordChecklist(e.target.value);
    });

    Store?.on("wishlist:updated", renderDashboardWishlist);
    Store?.on("books:updated", renderDashboardWishlist);
  }

  function handleAuthState(user) {
    const loadingEl = document.getElementById("dashboard-loading");
    const shellEl = document.getElementById("dashboard-shell");

    if (!user) {
      activeUser = null;
      if (!redirecting) {
        redirecting = true;
        global.location.replace("index.html?login=1");
      }
      return;
    }

    const isNewUser = activeUser?.id !== user.id;
    activeUser = user;

    if (loadingEl) loadingEl.hidden = true;
    if (shellEl) shellEl.hidden = false;

    if (isNewUser) {
      const initialTab = (global.location.hash || "").replace("#", "");
      switchTab(initialTab || "overview");
      loadProfile(user);
      loadOrders(user);
      renderDashboardWishlist();
    } else {
      renderUserIdentity();
      renderSettingsInfo();
    }
  }

  function init() {
    bindEvents();
    if (global.AuthSession?.onChange) {
      global.AuthSession.onChange(handleAuthState);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
