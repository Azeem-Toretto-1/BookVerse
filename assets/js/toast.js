/**
 * Premium Bottom-Entering Toast Notification System
 * Supports success, error, warning, info, optional book thumbnail, stacking without overlap.
 */
(function (global) {
  "use strict";

  const MAX_TOASTS = 3;
  const DEFAULT_DURATION = 3800;
  let container = null;

  function ensureContainer() {
    if (container && document.body.contains(container)) return container;
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "false");
    document.body.appendChild(container);
    return container;
  }

  function getIconClass(type) {
    switch (type) {
      case "success":
        return "ri-checkbox-circle-fill";
      case "error":
        return "ri-error-warning-fill";
      case "warning":
        return "ri-alert-fill";
      default:
        return "ri-information-fill";
    }
  }

  function escapeText(str) {
    if (global.BookStore?.escapeHTML) return global.BookStore.escapeHTML(str);
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function show({
    title = "",
    message = "",
    type = "info",
    book = null,
    duration = DEFAULT_DURATION,
    silent = false,
  } = {}) {
    const host = ensureContainer();

    // Prevent overlap / overflow by dismissing oldest if at limit
    const existing = host.querySelectorAll(".toast:not(.toast--leaving)");
    if (existing.length >= MAX_TOASTS) {
      dismiss(existing[0]);
    }

    const toast = document.createElement("div");
    toast.className = `toast toast--${type}`;
    toast.setAttribute("role", type === "error" ? "alert" : "status");

    const thumbHTML = book
      ? `<img src="${escapeText(book.image_url)}" alt="${escapeText(book.title)}" class="toast__thumb">`
      : `<div class="toast__icon"><i class="${getIconClass(type)}"></i></div>`;

    const titleHTML = title
      ? `<div class="toast__title">${escapeText(title)}</div>`
      : "";
    const msgHTML = message
      ? `<div class="toast__message">${escapeText(message)}</div>`
      : "";

    toast.innerHTML = `
      ${thumbHTML}
      <div class="toast__body">
        ${titleHTML}
        ${msgHTML}
      </div>
      <button type="button" class="toast__close" aria-label="Dismiss notification">
        <i class="ri-close-line"></i>
      </button>
    `;

    host.appendChild(toast);

    // Trigger entrance animation on next frame
    requestAnimationFrame(() => {
      toast.classList.add("toast--visible");
    });

    if (!silent && global.SoundFX?.playToast) {
      global.SoundFX.playToast(type);
    }

    let timer = null;
    let remaining = duration;
    let startTime = Date.now();

    function startTimer() {
      if (remaining <= 0) return;
      startTime = Date.now();
      timer = setTimeout(() => dismiss(toast), remaining);
    }

    function pauseTimer() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
        remaining -= Date.now() - startTime;
      }
    }

    toast.addEventListener("mouseenter", pauseTimer);
    toast.addEventListener("mouseleave", startTimer);
    toast.querySelector(".toast__close")?.addEventListener("click", () => {
      clearTimeout(timer);
      dismiss(toast);
    });

    startTimer();
    return toast;
  }

  function dismiss(toast) {
    if (!toast || toast.classList.contains("toast--leaving")) return;
    toast.classList.remove("toast--visible");
    toast.classList.add("toast--leaving");
    setTimeout(() => {
      toast.remove();
    }, 320);
  }

  global.Toast = {
    show,
    success: (message, opts = {}) => show({ ...opts, message, type: "success" }),
    error: (message, opts = {}) => show({ ...opts, message, type: "error" }),
    warning: (message, opts = {}) => show({ ...opts, message, type: "warning" }),
    info: (message, opts = {}) => show({ ...opts, message, type: "info" }),
  };
})(window);
