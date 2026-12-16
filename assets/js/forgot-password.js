/**
 * Phase 3 Authentication: Forgot Password (forgot-password.html)
 * Sends password recovery email using Supabase resetPasswordForEmail().
 */
(function (global) {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let isSubmitting = false;

  function setFieldError(inputEl, errorId, message) {
    const errEl = document.getElementById(errorId);
    if (errEl) errEl.textContent = message || "";
    if (inputEl) {
      inputEl.classList.toggle("is-invalid", Boolean(message));
      inputEl.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function showFeedback(type, title, message) {
    const box = document.getElementById("forgot-feedback");
    if (!box) return;
    const esc = global.BookStore?.escapeHTML || ((s) => String(s || ""));
    const icon = type === "success" ? "ri-mail-check-line" : "ri-error-warning-line";
    box.className = `auth_alert auth_alert--${type}`;
    box.innerHTML = `
      <i class="${icon}" aria-hidden="true"></i>
      <div>
        <strong>${esc(title)}</strong>
        <p>${esc(message)}</p>
      </div>
    `;
    box.hidden = false;
  }

  function hideFeedback() {
    const box = document.getElementById("forgot-feedback");
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
    }
  }

  function mapError(error) {
    const msg = (error?.message || "").toLowerCase();
    if (msg.includes("rate limit") || error?.status === 429) {
      return "Too many reset requests. Please wait a moment and try again.";
    }
    if (msg.includes("invalid email") || msg.includes("unable to validate email")) {
      return "Please enter a valid email address.";
    }
    if (msg.includes("failed to fetch") || msg.includes("network")) {
      return "Network error. Please check your internet connection and try again.";
    }
    return error?.message || "Unable to send password reset email right now.";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;

    hideFeedback();
    const emailInput = document.getElementById("forgot-email");
    const submitBtn = document.getElementById("forgot-submit");
    const email = (emailInput?.value || "").trim().toLowerCase();

    setFieldError(emailInput, "error-forgot-email", "");

    if (!email) {
      setFieldError(emailInput, "error-forgot-email", "Email address is required.");
      emailInput?.focus();
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setFieldError(emailInput, "error-forgot-email", "Please enter a valid email address.");
      emailInput?.focus();
      return;
    }

    const originalHTML = submitBtn?.innerHTML || "Send Reset Link";
    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="ri-loader-4-line auth_spin"></i> Sending Link...';
    }

    try {
      if (!global.supabaseClient?.auth) {
        throw new Error("Supabase authentication client is not initialized.");
      }

      const redirectUrl = new URL("reset-password.html", global.location.href).href;

      const { error } = await global.supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl,
      });

      if (error) throw error;

      document.getElementById("forgot-form")?.reset();
      showFeedback(
        "success",
        "Check Your Email",
        `If an account exists for ${email}, we have sent a password reset link. Please open the link in your inbox to set a new password.`
      );
      global.Toast?.success("Password reset link sent!", { title: "Check Your Inbox" });
    } catch (err) {
      const friendly = mapError(err);
      showFeedback("error", "Request Failed", friendly);
      global.Toast?.error(friendly);
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHTML;
      }
    }
  }

  function init() {
    const form = document.getElementById("forgot-form");
    if (!form || form.dataset.bound) return;
    form.dataset.bound = "1";
    form.addEventListener("submit", handleSubmit);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
