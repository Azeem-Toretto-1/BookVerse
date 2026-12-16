/**
 * Phase 3 Authentication: Reset Password (reset-password.html)
 * Handles Supabase PASSWORD_RECOVERY session via onAuthStateChange() and updateUser().
 */
(function (global) {
  "use strict";

  let recoveryReady = false;
  let isSubmitting = false;
  let authSubscription = null;
  let expiryTimer = null;

  function evaluatePassword(password) {
    return {
      length: password.length >= 8,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      number: /[0-9]/.test(password),
      special: /[^A-Za-z0-9\s]/.test(password),
    };
  }

  function isStrongPassword(password) {
    const c = evaluatePassword(password);
    return c.length && c.upper && c.lower && c.number && c.special;
  }

  function updatePasswordChecklist(password) {
    const list = document.getElementById("reset-password-rules");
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

  function showPanel(panel) {
    const loadingEl = document.getElementById("reset-loading");
    const invalidEl = document.getElementById("reset-invalid");
    const formEl = document.getElementById("reset-form");

    if (loadingEl) loadingEl.hidden = panel !== "loading";
    if (invalidEl) invalidEl.hidden = panel !== "invalid";
    if (formEl) formEl.hidden = panel !== "form";
  }

  function showInvalidState(message) {
    clearTimeout(expiryTimer);
    const msgEl = document.getElementById("reset-invalid-msg");
    if (msgEl && message) {
      msgEl.textContent = message;
    }
    showPanel("invalid");
  }

  function activateRecoveryForm() {
    if (recoveryReady) return;
    recoveryReady = true;
    clearTimeout(expiryTimer);
    showPanel("form");
  }

  function setFieldError(inputEl, errorId, message) {
    const errEl = document.getElementById(errorId);
    if (errEl) errEl.textContent = message || "";
    if (inputEl) {
      inputEl.classList.toggle("is-invalid", Boolean(message));
      inputEl.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function showFeedback(type, title, message) {
    const box = document.getElementById("reset-feedback");
    if (!box) return;
    const esc = global.BookStore?.escapeHTML || ((s) => String(s || ""));
    const icon = type === "success" ? "ri-checkbox-circle-line" : "ri-error-warning-line";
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

  function parseUrlError() {
    const hashParams = new URLSearchParams((global.location.hash || "").replace(/^#/, ""));
    const searchParams = new URLSearchParams(global.location.search || "");
    const errorDesc =
      hashParams.get("error_description") ||
      searchParams.get("error_description") ||
      hashParams.get("error") ||
      searchParams.get("error");
    return errorDesc ? errorDesc.replace(/\+/g, " ") : null;
  }

  function bindPasswordToggles() {
    document.querySelectorAll("[data-toggle-reset-password]").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-toggle-reset-password");
        const input = document.getElementById(targetId);
        if (!input) return;
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.setAttribute("aria-pressed", show ? "true" : "false");
        btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
        const icon = btn.querySelector("i");
        if (icon) icon.className = show ? "ri-eye-off-line" : "ri-eye-line";
      });
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting || !recoveryReady) return;

    const passInput = document.getElementById("reset-password");
    const confirmInput = document.getElementById("reset-confirm-password");
    const submitBtn = document.getElementById("reset-submit");

    const newPassword = passInput?.value || "";
    const confirmPassword = confirmInput?.value || "";

    setFieldError(passInput, "error-reset-password", "");
    setFieldError(confirmInput, "error-reset-confirm-password", "");

    let firstInvalid = null;
    if (!newPassword) {
      setFieldError(passInput, "error-reset-password", "New password is required.");
      firstInvalid = firstInvalid || passInput;
    } else if (!isStrongPassword(newPassword)) {
      setFieldError(
        passInput,
        "error-reset-password",
        "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
      );
      firstInvalid = firstInvalid || passInput;
    }

    if (!confirmPassword) {
      setFieldError(confirmInput, "error-reset-confirm-password", "Please confirm your new password.");
      firstInvalid = firstInvalid || confirmInput;
    } else if (newPassword !== confirmPassword) {
      setFieldError(confirmInput, "error-reset-confirm-password", "Passwords do not match.");
      firstInvalid = firstInvalid || confirmInput;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const originalHTML = submitBtn?.innerHTML || "Update Password";
    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="ri-loader-4-line auth_spin"></i> Updating Password...';
    }

    try {
      if (!global.supabaseClient?.auth) {
        throw new Error("Supabase authentication client is not initialized.");
      }

      const { error } = await global.supabaseClient.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      document.getElementById("reset-form")?.reset();
      updatePasswordChecklist("");

      showFeedback(
        "success",
        "Password Updated",
        "Your password has been reset successfully. Redirecting you to login..."
      );
      global.Toast?.success("Password updated! Redirecting to login...", {
        title: "Success",
      });

      // Sign out temporary recovery session so user signs in cleanly with new password
      await global.supabaseClient.auth.signOut().catch(() => {});

      setTimeout(() => {
        global.location.href = "index.html?login=1";
      }, 2000);
    } catch (err) {
      const msg = (err?.message || "").toLowerCase();
      if (msg.includes("session") || msg.includes("expired") || msg.includes("jwt")) {
        showInvalidState("Your recovery session has expired. Please request a new password reset link.");
      } else {
        const friendly = err?.message || "Unable to update password right now.";
        showFeedback("error", "Update Failed", friendly);
        global.Toast?.error(friendly);
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHTML;
      }
    } finally {
      isSubmitting = false;
    }
  }

  async function init() {
    showPanel("loading");
    bindPasswordToggles();

    const urlErr = parseUrlError();
    if (urlErr) {
      showInvalidState(urlErr);
      return;
    }

    if (!global.supabaseClient?.auth) {
      showInvalidState("Supabase client is unavailable.");
      return;
    }

    const passInput = document.getElementById("reset-password");
    passInput?.addEventListener("input", () => {
      updatePasswordChecklist(passInput.value);
    });

    const form = document.getElementById("reset-form");
    if (form && !form.dataset.bound) {
      form.dataset.bound = "1";
      form.addEventListener("submit", handleSubmit);
    }

    // Listen for PASSWORD_RECOVERY event from Supabase Auth
    if (!authSubscription) {
      const { data } = global.supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
          activateRecoveryForm();
        }
      });
      authSubscription = data?.subscription || null;
    }

    // Also check if Supabase already established the recovery session from URL hash/code
    try {
      const { data } = await global.supabaseClient.auth.getSession();
      if (data?.session) {
        activateRecoveryForm();
        return;
      }
    } catch {
      // Wait briefly for onAuthStateChange or fall through to expiry timer
    }

    // If no recovery session arrives within 2.5s, treat link as invalid or expired
    expiryTimer = setTimeout(() => {
      if (!recoveryReady) {
        showInvalidState(
          "This password reset link is invalid or has expired. Please request a new reset link."
        );
      }
    }, 2500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
