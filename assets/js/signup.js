/**
 * Phase 1 Authentication: Signup System (signup.html)
 * Handles client-side validation, password visibility toggles, Supabase Auth signUp(),
 * user metadata (full_name), email verification redirect, loading states, and error handling.
 */
(function (global) {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let isSubmitting = false;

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
    const checks = evaluatePassword(password);
    return (
      checks.length &&
      checks.upper &&
      checks.lower &&
      checks.number &&
      checks.special
    );
  }

  function updatePasswordChecklist(password) {
    const list = document.getElementById("password-rules");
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

  function setFieldError(inputEl, errorElId, message) {
    const errEl = document.getElementById(errorElId);
    if (errEl) {
      errEl.textContent = message || "";
    }
    if (inputEl) {
      inputEl.classList.toggle("is-invalid", Boolean(message));
      inputEl.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function clearAllErrors() {
    setFieldError(document.getElementById("signup-name"), "error-signup-name", "");
    setFieldError(document.getElementById("signup-email"), "error-signup-email", "");
    setFieldError(document.getElementById("signup-password"), "error-signup-password", "");
    setFieldError(
      document.getElementById("signup-confirm-password"),
      "error-signup-confirm-password",
      ""
    );
  }

  function showFeedback(type, title, message) {
    const box = document.getElementById("signup-feedback");
    if (!box) return;

    const esc = global.BookStore?.escapeHTML || ((s) => String(s || ""));
    const icon =
      type === "success"
        ? "ri-mail-check-line"
        : type === "warning"
        ? "ri-alert-line"
        : "ri-error-warning-line";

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
    const box = document.getElementById("signup-feedback");
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
    }
  }

  function mapSignupError(error) {
    const msg = (error?.message || "").toLowerCase();
    if (
      msg.includes("already registered") ||
      msg.includes("already exists") ||
      msg.includes("user already")
    ) {
      return "An account with this email already exists. Please log in instead.";
    }
    if (msg.includes("weak password") || msg.includes("password should be")) {
      return "Your password is too weak. Please meet all password requirements.";
    }
    if (msg.includes("invalid email") || msg.includes("unable to validate email")) {
      return "Please enter a valid email address.";
    }
    if (msg.includes("rate limit") || error?.status === 429) {
      return "Too many signup attempts. Please wait a moment and try again.";
    }
    return error?.message || "Unable to create your account right now. Please try again.";
  }

  function bindPasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";

      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-toggle-password");
        const input = document.getElementById(targetId);
        if (!input) return;

        const isHidden = input.type === "password";
        input.type = isHidden ? "text" : "password";
        btn.setAttribute("aria-pressed", isHidden ? "true" : "false");
        btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");

        const icon = btn.querySelector("i");
        if (icon) {
          icon.className = isHidden ? "ri-eye-off-line" : "ri-eye-line";
        }
      });
    });
  }

  function validateForm() {
    clearAllErrors();

    const nameInput = document.getElementById("signup-name");
    const emailInput = document.getElementById("signup-email");
    const passwordInput = document.getElementById("signup-password");
    const confirmInput = document.getElementById("signup-confirm-password");

    const fullName = (nameInput?.value || "").trim();
    const email = (emailInput?.value || "").trim().toLowerCase();
    const password = passwordInput?.value || "";
    const confirmPassword = confirmInput?.value || "";

    let firstInvalid = null;

    if (!fullName) {
      setFieldError(nameInput, "error-signup-name", "Full name is required.");
      firstInvalid = firstInvalid || nameInput;
    } else if (fullName.length < 2) {
      setFieldError(
        nameInput,
        "error-signup-name",
        "Full name must be at least 2 characters."
      );
      firstInvalid = firstInvalid || nameInput;
    }

    if (!email) {
      setFieldError(emailInput, "error-signup-email", "Email address is required.");
      firstInvalid = firstInvalid || emailInput;
    } else if (!EMAIL_RE.test(email)) {
      setFieldError(
        emailInput,
        "error-signup-email",
        "Please enter a valid email address."
      );
      firstInvalid = firstInvalid || emailInput;
    }

    if (!password) {
      setFieldError(passwordInput, "error-signup-password", "Password is required.");
      firstInvalid = firstInvalid || passwordInput;
    } else if (!isStrongPassword(password)) {
      setFieldError(
        passwordInput,
        "error-signup-password",
        "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
      );
      firstInvalid = firstInvalid || passwordInput;
    }

    if (!confirmPassword) {
      setFieldError(
        confirmInput,
        "error-signup-confirm-password",
        "Please confirm your password."
      );
      firstInvalid = firstInvalid || confirmInput;
    } else if (password !== confirmPassword) {
      setFieldError(
        confirmInput,
        "error-signup-confirm-password",
        "Passwords do not match."
      );
      firstInvalid = firstInvalid || confirmInput;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return null;
    }

    return { fullName, email, password };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;

    hideFeedback();
    const payload = validateForm();
    if (!payload) return;

    const submitBtn = document.getElementById("signup-submit");
    const originalHTML = submitBtn?.innerHTML || "Create Account";

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML =
        '<i class="ri-loader-4-line auth_spin"></i> Creating Account...';
    }

    try {
      if (!global.supabaseClient?.auth) {
        throw new Error("Supabase authentication client is not initialized.");
      }

      const redirectUrl = new URL("index.html", global.location.href).href;

      const { data, error } = await global.supabaseClient.auth.signUp({
        email: payload.email,
        password: payload.password,
        options: {
          data: {
            full_name: payload.fullName,
          },
          emailRedirectTo: redirectUrl,
        },
      });

      if (error) {
        throw error;
      }

      // Supabase returns empty identities array when email already exists with confirmation enabled
      if (
        data?.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        showFeedback(
          "warning",
          "Account Already Exists",
          "An account with this email already exists. Please log in or check your inbox for a previous verification email."
        );
        global.Toast?.warning("This email is already registered.");
        return;
      }

      document.getElementById("signup-form")?.reset();
      updatePasswordChecklist("");

      showFeedback(
        "success",
        "Verify Your Email Address",
        `We sent a confirmation link to ${payload.email}. Please check your inbox and verify your email before logging in.`
      );
      global.Toast?.success("Check your email to verify your account.", {
        title: "Account Created!",
      });
    } catch (err) {
      const friendly = mapSignupError(err);
      showFeedback("error", "Signup Failed", friendly);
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
    const form = document.getElementById("signup-form");
    if (!form) return;

    bindPasswordToggles();

    const passwordInput = document.getElementById("signup-password");
    passwordInput?.addEventListener("input", () => {
      updatePasswordChecklist(passwordInput.value);
    });

    form.addEventListener("submit", handleSubmit);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
