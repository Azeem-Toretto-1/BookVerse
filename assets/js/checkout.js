/**
 * Secure Checkout & Order System (checkout.html)
 * Submits only item IDs & quantities + customer/shipping details to Supabase `create_order` RPC.
 * Never trusts client-side prices or totals; distinguishes pending payment from completed payment.
 */
(function (global) {
  "use strict";

  const Store = global.BookStore;
  const UI = global.StoreUI;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let orderConfirmation = null;
  let celebrationLaunched = false;

  function launchOrderConfetti() {
    if (celebrationLaunched) return;
    if (
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    celebrationLaunched = true;
    const canvas = document.createElement("canvas");
    canvas.className = "confetti-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    const resize = () => {
      canvas.width = global.innerWidth;
      canvas.height = global.innerHeight;
    };
    resize();

    const colors = [
      "hsl(0, 90%, 60%)",
      "hsl(32, 95%, 58%)",
      "hsl(52, 95%, 55%)",
      "hsl(140, 75%, 50%)",
      "hsl(195, 90%, 55%)",
      "hsl(230, 85%, 62%)",
      "hsl(285, 82%, 62%)",
      "hsl(330, 88%, 62%)",
    ];

    const particles = Array.from({ length: 110 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const angle = fromLeft
        ? -Math.PI / 4 + (Math.random() - 0.5) * 0.65
        : (-3 * Math.PI) / 4 + (Math.random() - 0.5) * 0.65;
      const speed = 7 + Math.random() * 10;
      return {
        x: fromLeft ? canvas.width * 0.15 : canvas.width * 0.85,
        y: canvas.height * 0.72,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        alpha: 1,
      };
    });

    const start = performance.now();
    const duration = 3200;

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let alive = false;
      for (const p of particles) {
        p.vy += 0.24;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (elapsed > duration * 0.6) {
          p.alpha = Math.max(0, 1 - (elapsed - duration * 0.6) / (duration * 0.4));
        }

        if (p.alpha > 0.01 && p.y < canvas.height + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (alive && elapsed < duration) {
        global.requestAnimationFrame(frame);
      } else {
        canvas.remove();
      }
    }

    global.requestAnimationFrame(frame);
  }

  function renderCheckout() {
    const root = document.getElementById("checkout-root");
    if (!root) return;

    if (orderConfirmation) {
      renderOrderConfirmation(root, orderConfirmation);
      return;
    }

    if (Store.state.loading) {
      root.innerHTML = UI.renderStateBox({
        icon: "ri-loader-4-line",
        title: "Loading your order summary...",
        message: "Verifying latest book prices and availability from our store.",
      });
      return;
    }

    if (Store.state.error) {
      root.innerHTML = UI.renderStateBox({
        icon: "ri-wifi-off-line",
        title: "Unable to load store data",
        message: Store.state.error,
        showRetry: true,
      });
      return;
    }

    const items = Store.getCartItemsDetailed();
    if (items.length === 0) {
      root.innerHTML = UI.renderStateBox({
        icon: "ri-shopping-bag-3-line",
        title: "Your cart is empty",
        message: "Add some e-books to your cart before proceeding to checkout.",
      });
      return;
    }

    const esc = Store.escapeHTML;
    const subtotal = Store.getCartSubtotal();
    const shipping = Store.getShippingCost(subtotal);
    const total = subtotal + shipping;

    root.innerHTML = `
      <div class="checkout_layout grid">
        <form class="checkout_form" id="checkout-form" novalidate>
          <div class="checkout_card">
            <h2 class="checkout_heading"><i class="ri-user-3-line"></i> Customer Details</h2>
            <div class="checkout_fields grid">
              <div class="checkout_field">
                <label for="co-name" class="login_label">Full Name *</label>
                <input type="text" id="co-name" name="fullName" class="login_input" placeholder="Alex Rivera" required minlength="2">
              </div>
              <div class="checkout_field">
                <label for="co-email" class="login_label">Email Address *</label>
                <input type="email" id="co-email" name="email" class="login_input" placeholder="alex@example.com" required>
              </div>
              <div class="checkout_field">
                <label for="co-phone" class="login_label">Phone Number *</label>
                <input type="tel" id="co-phone" name="phone" class="login_input" placeholder="+1 555 234 5678" required minlength="6">
              </div>
            </div>
          </div>

          <div class="checkout_card">
            <h2 class="checkout_heading"><i class="ri-map-pin-line"></i> Shipping Information</h2>
            <div class="checkout_fields grid">
              <div class="checkout_field checkout_field--full">
                <label for="co-address" class="login_label">Street Address *</label>
                <input type="text" id="co-address" name="address" class="login_input" placeholder="123 Bookworm Lane, Apt 4B" required minlength="5">
              </div>
              <div class="checkout_field">
                <label for="co-city" class="login_label">City *</label>
                <input type="text" id="co-city" name="city" class="login_input" placeholder="New York" required minlength="2">
              </div>
              <div class="checkout_field">
                <label for="co-postal" class="login_label">Postal / ZIP Code *</label>
                <input type="text" id="co-postal" name="postalCode" class="login_input" placeholder="10001" required minlength="3">
              </div>
              <div class="checkout_field checkout_field--full">
                <label for="co-country" class="login_label">Country *</label>
                <input type="text" id="co-country" name="country" class="login_input" placeholder="United States" required minlength="2">
              </div>
            </div>
          </div>

          <div class="checkout_card">
            <h2 class="checkout_heading"><i class="ri-secure-payment-line"></i> Payment Status</h2>
            <div class="checkout_payment-note">
              <i class="ri-information-line"></i>
              <p>
                Orders are created with <strong>Payment Pending</strong> status. Online card processing is not enabled in this storefront; our team will send payment instructions upon order confirmation.
              </p>
            </div>
          </div>

          <button type="submit" class="button checkout_submit" id="checkout-submit">
            <i class="ri-lock-2-line"></i> Place Order (${Store.formatPrice(total)})
          </button>
        </form>

        <aside class="checkout_summary">
          <div class="checkout_card">
            <h2 class="checkout_heading"><i class="ri-file-list-3-line"></i> Order Summary</h2>

            <div class="checkout_items">
              ${items
                .map(
                  ({ book, quantity, lineTotal }) => `
                  <div class="checkout_item">
                    <img src="${esc(book.image_url)}" alt="${esc(book.title)}" class="checkout_item-img">
                    <div class="checkout_item-info">
                      <span class="checkout_item-title">${esc(book.title)}</span>
                      <span class="checkout_item-meta">Qty: ${quantity} &times; ${Store.formatPrice(book.price)}</span>
                    </div>
                    <strong class="checkout_item-total">${Store.formatPrice(lineTotal)}</strong>
                  </div>
                `
                )
                .join("")}
            </div>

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
                <span>Estimated Total</span>
                <span>${Store.formatPrice(total)}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    `;

    document.getElementById("checkout-form")?.addEventListener("submit", handleOrderSubmit);
  }

  function validateCheckoutForm(form) {
    const data = new FormData(form);
    const fullName = String(data.get("fullName") || "").trim();
    const email = String(data.get("email") || "").trim().toLowerCase();
    const phone = String(data.get("phone") || "").trim();
    const address = String(data.get("address") || "").trim();
    const city = String(data.get("city") || "").trim();
    const postalCode = String(data.get("postalCode") || "").trim();
    const country = String(data.get("country") || "").trim();

    if (fullName.length < 2) return { error: "Please enter your full name.", field: "co-name" };
    if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address.", field: "co-email" };
    if (phone.length < 6) return { error: "Please enter a valid phone number.", field: "co-phone" };
    if (address.length < 5) return { error: "Please enter your street address.", field: "co-address" };
    if (city.length < 2) return { error: "Please enter your city.", field: "co-city" };
    if (postalCode.length < 3) return { error: "Please enter your postal / ZIP code.", field: "co-postal" };
    if (country.length < 2) return { error: "Please enter your country.", field: "co-country" };

    return {
      payload: {
        customer_name: fullName,
        customer_email: email,
        customer_phone: phone,
        shipping_address: address,
        shipping_city: city,
        shipping_postal_code: postalCode,
        shipping_country: country,
      },
    };
  }

  async function handleOrderSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const submitBtn = document.getElementById("checkout-submit");

    const validation = validateCheckoutForm(form);
    if (validation.error) {
      global.Toast?.warning(validation.error);
      document.getElementById(validation.field)?.focus();
      return;
    }

    const items = Store.getCartItemsDetailed().map(({ book, quantity }) => ({
      book_id: book.id,
      quantity,
    }));

    if (items.length === 0) {
      global.Toast?.error("Your cart is empty.");
      return;
    }

    const originalText = submitBtn?.innerHTML || "Place Order";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="ri-loader-4-line"></i> Placing Order...';
    }

    try {
      if (!global.supabaseClient) {
        throw new Error("Supabase client is unavailable.");
      }

      // Server-side RPC validates stock, uses authoritative DB prices, and creates order with payment_status = 'pending'
      const { data, error } = await global.supabaseClient.rpc("create_order", {
        p_customer_name: validation.payload.customer_name,
        p_customer_email: validation.payload.customer_email,
        p_customer_phone: validation.payload.customer_phone,
        p_shipping_address: validation.payload.shipping_address,
        p_shipping_city: validation.payload.shipping_city,
        p_shipping_postal_code: validation.payload.shipping_postal_code,
        p_shipping_country: validation.payload.shipping_country,
        p_items: items,
      });

      if (error) {
        if (/could not find the function/i.test(error.message) || error.code === "PGRST202") {
          throw new Error(
            "Order service (create_order RPC) is not yet deployed on Supabase. Run the migration in supabase/migrations/001_ecommerce_rpc_and_newsletter.sql."
          );
        }
        if (error.code === "42501" || /permission denied/i.test(error.message)) {
          throw new Error(
            "Please sign in to place an order (anonymous checkout is disabled by server security policy)."
          );
        }
        throw new Error(error.message || "Order could not be completed.");
      }

      orderConfirmation = {
        orderId: data?.order_id || data?.id || "Confirmed",
        subtotal: data?.subtotal ?? Store.getCartSubtotal(),
        shipping: data?.shipping_cost ?? Store.getShippingCost(),
        total: data?.total_amount ?? Store.getCartTotal(),
        paymentStatus: data?.payment_status || "pending",
        customerEmail: validation.payload.customer_email,
      };

      Store.clearCart();
      await Store.fetchBooks({ force: true });

      renderCheckout();

      try {
        launchOrderConfetti();
      } catch (confettiErr) {
        console.warn("[Checkout] Confetti animation skipped:", confettiErr);
      }

      try {
        if (typeof global.SoundFX?.playCelebration === "function") {
          global.SoundFX.playCelebration();
        } else if (typeof global.SoundFX?.playCartAdd === "function") {
          global.SoundFX.playCartAdd();
        }
      } catch (soundErr) {
        console.warn("[Checkout] Celebration sound skipped:", soundErr);
      }

      global.Toast?.success("Your order has been placed!", {
        title: "Order Confirmed (Payment Pending)",
      });
    } catch (err) {
      global.Toast?.error(err?.message || "Order submission failed.");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    }
  }

  function renderOrderConfirmation(root, info) {
    const esc = Store.escapeHTML;
    root.innerHTML = `
      <div class="checkout_confirmation">
        <i class="ri-checkbox-circle-fill checkout_confirmation-icon"></i>
        <h2>Order Placed Successfully</h2>
        <p>
          Thank you! A confirmation for order <strong>#${esc(info.orderId)}</strong> has been recorded for <strong>${esc(info.customerEmail)}</strong>.
        </p>
        <div class="checkout_status-badge checkout_status-badge--pending">
          <i class="ri-time-line"></i> Payment Status: ${esc(info.paymentStatus.toUpperCase())}
        </div>
        <div class="checkout_confirmation-totals">
          <span>Subtotal: <strong>${Store.formatPrice(info.subtotal)}</strong></span>
          <span>Shipping: <strong>${info.shipping === 0 ? "Free" : Store.formatPrice(info.shipping)}</strong></span>
          <span>Total: <strong>${Store.formatPrice(info.total)}</strong></span>
        </div>
        <a href="index.html#catalog" class="button">Return to Bookstore</a>
      </div>
    `;
  }

  function init() {
    Store.on("books:loading", renderCheckout);
    Store.on("books:updated", renderCheckout);
    Store.on("books:error", renderCheckout);
    Store.on("cart:updated", renderCheckout);
    renderCheckout();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
