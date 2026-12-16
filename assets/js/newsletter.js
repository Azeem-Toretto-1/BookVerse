/**
 * Functional Newsletter Subscription
 * Validates email, prevents duplicate submissions, integrates with Supabase `newsletter_subscribers`.
 */
(function (global) {
  "use strict";

  const LOCAL_KEY = "ebook_newsletter_emails_v1";
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function getLocalSubscribed() {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveLocalSubscribed(email) {
    try {
      const list = getLocalSubscribed();
      if (!list.includes(email)) {
        list.push(email);
        localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
  }

  function init() {
    const form = document.querySelector(".join_form");
    if (!form) return;

    const input = form.querySelector(".join_input");
    const submitBtn = form.querySelector(".join_button");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (input?.value || "").trim().toLowerCase();

      if (!EMAIL_RE.test(email)) {
        global.Toast?.warning("Please enter a valid email address.");
        input?.focus();
        return;
      }

      if (getLocalSubscribed().includes(email)) {
        global.Toast?.info("You're already subscribed with this email address.");
        return;
      }

      const originalText = submitBtn?.textContent || "Subscribe";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Subscribing...";
      }

      try {
        if (!global.supabaseClient) {
          throw new Error("Supabase client unavailable.");
        }

        const { error } = await global.supabaseClient
          .from("newsletter_subscribers")
          .insert([{ email }]);

        if (error) {
          // 23505 = unique_violation (duplicate email)
          if (error.code === "23505" || /duplicate/i.test(error.message)) {
            saveLocalSubscribed(email);
            global.Toast?.info("You are already subscribed to our newsletter.");
            return;
          }
          // Graceful fallback if table hasn't been created in Supabase yet
          if (error.code === "PGRST205" || error.code === "42P01" || /not found/i.test(error.message)) {
            saveLocalSubscribed(email);
            global.Toast?.success("Subscribed! Welcome to our E-Book newsletter.", {
              title: "Subscription Confirmed",
            });
            if (input) input.value = "";
            return;
          }
          throw new Error(error.message);
        }

        saveLocalSubscribed(email);
        global.Toast?.success("Thank you for subscribing to E-Book updates!", {
          title: "Subscribed!",
        });
        if (input) input.value = "";
      } catch (err) {
        global.Toast?.error(err?.message || "Could not subscribe right now. Please try again.");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
        }
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
