// src/sheet.js
//
// Modal sheets on top of the native <dialog> element: it already does
// the backdrop, focus handling and Esc. This adds a header with a close
// button, click-outside-to-close and an action row.

import { iconSvg } from "./icons.js";
import { t } from "./i18n.js";

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
}

// Close when the click lands on the backdrop (outside the panel).
function closeOnBackdrop(dialog) {
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;

    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right &&
      event.clientY >= box.top && event.clientY <= box.bottom;

    if (!inside) dialog.close();
  });
}

function closeButton(dialog) {
  const button = el("button", "sheet-close");
  button.type = "button";
  button.innerHTML = iconSvg("close");
  button.title = t("close");
  button.setAttribute("aria-label", t("close"));
  button.addEventListener("click", () => dialog.close());
  return button;
}

/** Wire up a <dialog> that is written in index.html. */
export function setupStaticSheet(dialog) {
  closeOnBackdrop(dialog);
  dialog.querySelector(".sheet-head")?.append(closeButton(dialog));
  return dialog;
}

/**
 * Open a sheet built from code.
 * @param title    heading text
 * @param subtitle optional second line
 * @param body     a node (or array of nodes)
 * @param actions  [{ label, kind: "primary" | "danger" | "", onClick }]
 *                 onClick may return false to keep the sheet open
 * @param size     "" | "wide"
 * @returns { dialog, body, close }
 */
export function openSheet({ title, subtitle = "", body, actions = [], size = "", onClose } = {}) {
  const dialog = el("dialog", `sheet ${size}`.trim());
  const head = el("header", "sheet-head");
  const heading = el("div", "sheet-title");

  heading.append(el("h2", "", title));
  if (subtitle) heading.append(el("p", "", subtitle));
  head.append(heading, closeButton(dialog));

  const content = el("div", "sheet-body");
  content.append(...[].concat(body || []));

  dialog.append(head, content);

  if (actions.length) {
    const footer = el("footer", "sheet-actions");

    for (const action of actions) {
      const button = el("button", `button ${action.kind || ""}`.trim(), action.label);
      button.type = "button";
      button.addEventListener("click", async () => {
        const keepOpen = (await action.onClick?.()) === false;
        if (!keepOpen) dialog.close();
      });
      footer.append(button);
    }

    dialog.append(footer);
  }

  closeOnBackdrop(dialog);

  dialog.addEventListener("close", () => {
    onClose?.();
    dialog.remove();
  });

  document.body.append(dialog);
  dialog.showModal();

  return { dialog, body: content, close: () => dialog.close() };
}
