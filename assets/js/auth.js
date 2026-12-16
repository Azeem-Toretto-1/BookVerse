/**
 * Phase 2 Authentication: Login & Session Management
 * - Handles Supabase signInWithPassword(), signOut(), getSession(), and onAuthStateChange()
 * - Prevents duplicate auth listeners and duplicate form submissions
 * - Updates navbar/account UI across all pages
 */
(function (global) {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let currentUser = null;
  let authReady = false;
  let authSubscription = null;
  let isLoggingIn = false;
  let isLoggingOut = false;
  const authChangeListeners = new Set();

  function escapeHTML(str) {
    if (global.BookStore?.escapeHTML) return global.BookStore.escapeHTML(str);
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getDisplayName(user) {
    if (!user) return "";
    const metaName = (user.user_metadata?.full_name || "").trim();
    if (metaName) return metaName;
    if (user.email) return user.email.split("@")[0];
    return "Account";
  }

  /* ==================== BOTTOM-LEFT AUTH DOCK ==================== */
  function ensureAuthDock() {
    let dock = document.getElementById("floating-auth-dock");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "floating-auth-dock";
      dock.className = "floating-auth-dock";
      dock.setAttribute("aria-label", "Account controls");
      document.body.appendChild(dock);
    }
    return dock;
  }

  function renderNavAuth() {
    const container = ensureAuthDock();

    if (currentUser) {
      const name = escapeHTML(getDisplayName(currentUser));
      container.innerHTML = `
        <div class="auth-dock__group">
          <a href="dashboard.html" class="auth-dock__user" title="Open Dashboard (${escapeHTML(currentUser.email || name)})">
            <i class="ri-dashboard-line" aria-hidden="true"></i>
            <span class="auth-dock__name">${name}</span>
          </a>
          <button type="button" class="auth-dock__logout" id="logout-button" aria-label="Log out" title="Log out">
            <i class="ri-logout-box-r-line" aria-hidden="true"></i>
            <span class="auth-dock__text">Logout</span>
          </button>
        </div>
      `;
    } else {
      const hasOverlay = Boolean(document.getElementById("login-content"));
      const loginControl = hasOverlay
        ? `<button type="button" class="auth-dock__login" id="login-button" aria-label="Log in" title="Log in">
             <i class="ri-user-line" aria-hidden="true"></i>
             <span class="auth-dock__text">Login</span>
           </button>`
        : `<a href="index.html?login=1" class="auth-dock__login" id="login-button" aria-label="Log in" title="Log in">
             <i class="ri-user-line" aria-hidden="true"></i>
             <span class="auth-dock__text">Login</span>
           </a>`;

      container.innerHTML = `
        <div class="auth-dock__group">
          ${loginControl}
          <a href="signup.html" class="auth-dock__signup" title="Create an account">Sign Up</a>
        </div>
      `;
    }
  }

  /* ==================== LOGIN OVERLAY HELPERS ==================== */
  function openLoginOverlay() {
    const overlay = document.getElementById("login-content");
    if (!overlay) return;
    overlay.classList.add("show-login");
    setTimeout(() => {
      document.getElementById("login-email")?.focus();
    }, 150);
  }

  function closeLoginOverlay() {
    const overlay = document.getElementById("login-content");
    if (!overlay) return;
    overlay.classList.remove("show-login");
  }

  function setFieldError(inputEl, errorId, message) {
    const errEl = document.getElementById(errorId);
    if (errEl) errEl.textContent = message || "";
    if (inputEl) {
      inputEl.classList.toggle("is-invalid", Boolean(message));
      inputEl.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function showLoginFeedback(type, message) {
    const box = document.getElementById("login-feedback");
    if (!box) return;
    const icon =
      type === "warning"
        ? "ri-mail-unread-line"
        : "ri-error-warning-line";
    box.className = `auth_alert auth_alert--${type}`;
    box.innerHTML = `
      <i class="${icon}" aria-hidden="true"></i>
      <div><p>${escapeHTML(message)}</p></div>
    `;
    box.hidden = false;
  }

  function hideLoginFeedback() {
    const box = document.getElementById("login-feedback");
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
    }
  }

  function mapLoginError(error) {
    const msg = (error?.message || "").toLowerCase();
    if (msg.includes("invalid login credentials")) {
      return {
        type: "error",
        text: "Invalid email or password. Please check your credentials and try again.",
      };
    }
    if (msg.includes("email not confirmed")) {
      return {
        type: "warning",
        text: "Please verify your email address before logging in. Check your inbox for the confirmation link.",
      };
    }
    if (msg.includes("rate limit") || error?.status === 429) {
      return {
        type: "error",
        text: "Too many login attempts. Please wait a moment and try again.",
      };
    }
    if (msg.includes("failed to fetch") || msg.includes("network")) {
      return {
        type: "error",
        text: "Network error. Please check your internet connection and try again.",
      };
    }
    return {
      type: "error",
      text: error?.message || "Unable to log in right now. Please try again.",
    };
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    if (isLoggingIn) return;

    hideLoginFeedback();
    const emailInput = document.getElementById("login-email");
    const passInput = document.getElementById("login-pass");
    const submitBtn = document.getElementById("login-submit") || document.querySelector(".login_button");

    const email = (emailInput?.value || "").trim().toLowerCase();
    const password = passInput?.value || "";

    setFieldError(emailInput, "error-login-email", "");
    setFieldError(passInput, "error-login-pass", "");

    let firstInvalid = null;
    if (!email) {
      setFieldError(emailInput, "error-login-email", "Email address is required.");
      firstInvalid = firstInvalid || emailInput;
    } else if (!EMAIL_RE.test(email)) {
      setFieldError(emailInput, "error-login-email", "Please enter a valid email address.");
      firstInvalid = firstInvalid || emailInput;
    }

    if (!password) {
      setFieldError(passInput, "error-login-pass", "Password is required.");
      firstInvalid = firstInvalid || passInput;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const originalHTML = submitBtn?.innerHTML || "Log In";
    isLoggingIn = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="ri-loader-4-line auth_spin"></i> Logging In...';
    }

    try {
      if (!global.supabaseClient?.auth) {
        throw new Error("Supabase authentication client is not initialized.");
      }

      const { data, error } = await global.supabaseClient.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      document.getElementById("login-form")?.reset();
      closeLoginOverlay();

      const name = getDisplayName(data?.user);
      global.Toast?.success(`Signed in as ${name}`, { title: "Welcome Back!" });
    } catch (err) {
      const mapped = mapLoginError(err);
      showLoginFeedback(mapped.type, mapped.text);
      global.Toast?.error(mapped.text);
    } finally {
      isLoggingIn = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHTML;
      }
    }
  }

  async function handleLogout() {
    if (isLoggingOut || !global.supabaseClient?.auth) return;
    isLoggingOut = true;

    const btn = document.getElementById("logout-button");
    if (btn) btn.disabled = true;

    try {
      const { error } = await global.supabaseClient.auth.signOut();
      if (error) throw error;
      global.Toast?.info("You have been logged out.");
    } catch (err) {
      global.Toast?.error(err?.message || "Failed to log out. Please try again.");
      if (btn) btn.disabled = false;
    } finally {
      isLoggingOut = false;
    }
  }

  function bindDelegatedEvents() {
    if (document.body.dataset.authDelegated) return;
    document.body.dataset.authDelegated = "1";

    document.addEventListener("click", (e) => {
      // Open login overlay when clicking #login-button (if overlay exists on this page)
      const loginTrigger = e.target.closest("#login-button");
      if (loginTrigger && document.getElementById("login-content")) {
        e.preventDefault();
        openLoginOverlay();
        return;
      }

      if (e.target.closest("#login-close")) {
        closeLoginOverlay();
        return;
      }

      if (e.target.closest("#logout-button")) {
        e.preventDefault();
        handleLogout();
        return;
      }

      // Show/hide password toggle for login overlay
      const toggleBtn = e.target.closest("[data-toggle-login-password]");
      if (toggleBtn) {
        const targetId = toggleBtn.getAttribute("data-toggle-login-password");
        const input = document.getElementById(targetId);
        if (!input) return;
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        toggleBtn.setAttribute("aria-pressed", show ? "true" : "false");
        toggleBtn.setAttribute("aria-label", show ? "Hide password" : "Show password");
        const icon = toggleBtn.querySelector("i");
        if (icon) icon.className = show ? "ri-eye-off-line" : "ri-eye-line";
      }
    });

    const loginForm = document.getElementById("login-form") || document.querySelector(".login_form");
    if (loginForm && !loginForm.dataset.authSubmitBound) {
      loginForm.dataset.authSubmitBound = "1";
      loginForm.addEventListener("submit", handleLoginSubmit);
    }
  }

  function notifyAuthListeners() {
    authChangeListeners.forEach((fn) => {
      try {
        fn(currentUser);
      } catch (err) {
        console.error("[AuthSession] Listener error:", err);
      }
    });
  }

  function applySession(session) {
    const nextUser = session?.user || null;
    const prevUserId = currentUser?.id || null;
    const nextUserId = nextUser?.id || null;
    const changed = nextUserId !== prevUserId;

    currentUser = nextUser;
    authReady = true;
    renderNavAuth();
    notifyAuthListeners();

    if (changed && global.BookStore?.setAuthenticatedUser) {
      // Defer outside onAuthStateChange callback to avoid auth-lock deadlocks
      setTimeout(() => {
        global.BookStore.setAuthenticatedUser(nextUserId);
      }, 0);
    }
  }

  async function init() {
    bindDelegatedEvents();
    renderNavAuth();

    if (!global.supabaseClient?.auth) return;

    // Restore persistent session on load/refresh
    try {
      const { data, error } = await global.supabaseClient.auth.getSession();
      if (!error) {
        applySession(data?.session || null);
      } else {
        authReady = true;
        notifyAuthListeners();
      }
    } catch {
      authReady = true;
      notifyAuthListeners();
    }

    // Subscribe to auth state changes once (prevent duplicate listeners)
    if (!authSubscription) {
      const { data } = global.supabaseClient.auth.onAuthStateChange((_event, session) => {
        applySession(session || null);
      });
      authSubscription = data?.subscription || null;
    }

    // Open login overlay automatically if ?login=1 and user is not already signed in
    if (
      !currentUser &&
      document.getElementById("login-content") &&
      new URLSearchParams(global.location.search).get("login") === "1"
    ) {
      openLoginOverlay();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.AuthSession = {
    getUser: () => currentUser,
    isReady: () => authReady,
    onChange: (fn) => {
      authChangeListeners.add(fn);
      if (authReady) {
        try {
          fn(currentUser);
        } catch (err) {
          console.error("[AuthSession] Listener error:", err);
        }
      }
      return () => authChangeListeners.delete(fn);
    },
    refreshUser: async () => {
      if (!global.supabaseClient?.auth) return null;
      const { data } = await global.supabaseClient.auth.getUser();
      if (data?.user) {
        currentUser = data.user;
        renderNavAuth();
        notifyAuthListeners();
      }
      return currentUser;
    },
    openLoginOverlay,
    closeLoginOverlay,
    logout: handleLogout,
  };
})(window);
