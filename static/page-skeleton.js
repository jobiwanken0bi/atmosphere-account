const skeletonId = "page-loading-skeleton";
const skeletonDelayMs = 220;
let showTimer = 0;

function isSkeletonPage(url) {
  return url.origin === globalThis.location.origin &&
    !url.pathname.startsWith("/api/");
}

function routeKind(pathname) {
  if (pathname === "/") return "home";
  if (pathname === "/developer-resources") return "developer";
  if (pathname === "/hosts") return "hosts";
  if (
    pathname === "/hosts/claim" || pathname === "/hosts/register" ||
    /^\/hosts\/[^/]+\/(?:claim|manage)(?:\/apps)?$/.test(pathname)
  ) return "form";
  if (pathname.startsWith("/hosts/")) return "host-detail";
  if (pathname === "/signin" || pathname === "/login/select") {
    return "signin";
  }
  if (pathname === "/relationships/confirm") return "form";
  if (
    pathname === "/account/apps-hosts" || pathname === "/account/products"
  ) return "apps-hosts";
  if (pathname.startsWith("/account/developer/apps")) return "form";
  if (pathname === "/account" || pathname.startsWith("/account/")) {
    return "account";
  }
  return "default";
}

function navMarkup() {
  return "";
}

function line(className = "") {
  return `<span class="page-skeleton-block ${className}"></span>`;
}

function card(className = "") {
  return `<span class="page-skeleton-card ${className}"></span>`;
}

function filledCard(className = "", inner = "") {
  return `<span class="page-skeleton-card ${className}">${inner}</span>`;
}

function hostCard() {
  return filledCard(
    "page-skeleton-card--host",
    `
      <span class="page-skeleton-host-card-top">
        <span class="page-skeleton-avatar page-skeleton-avatar--host"></span>
        <span class="page-skeleton-card-lines">
          ${line("page-skeleton-block--micro")}
          ${line("page-skeleton-block--card-title")}
        </span>
        ${line("page-skeleton-block--status")}
      </span>
      ${line("page-skeleton-block--body")}
      <span class="page-skeleton-row page-skeleton-row--chips">
        ${line("page-skeleton-block--chip")}
        ${line("page-skeleton-block--chip")}
      </span>
      ${line("page-skeleton-block--micro page-skeleton-block--wide")}
    `,
  );
}

function templateFor(kind) {
  if (kind === "home") {
    return `
      ${navMarkup()}
      <main class="page-skeleton-main page-skeleton-main--home">
        <section class="page-skeleton-hero-center page-skeleton-hero-home">
          ${line("page-skeleton-block--eyebrow")}
          ${line("page-skeleton-block--title page-skeleton-block--wide")}
          ${line("page-skeleton-block--body")}
          ${line("page-skeleton-block--body page-skeleton-block--short")}
        </section>
        <section class="page-skeleton-home-visual">
          ${card("page-skeleton-card--orbit")}
          ${line("page-skeleton-block--button")}
        </section>
        <section class="page-skeleton-grid page-skeleton-grid--feature">
          ${card()}${card()}${card()}
        </section>
      </main>
    `;
  }

  if (kind === "hosts") {
    return `
      ${navMarkup()}
      <main class="page-skeleton-main page-skeleton-main--hosts">
        <section class="page-skeleton-hero-center page-skeleton-hero-center--compact">
          ${line("page-skeleton-block--eyebrow")}
          ${line("page-skeleton-block--title page-skeleton-block--wide")}
          ${line("page-skeleton-block--body")}
          <span class="page-skeleton-search"></span>
          <span class="page-skeleton-tabs">
            ${line("page-skeleton-block--tab")}
            ${line("page-skeleton-block--tab")}
            ${line("page-skeleton-block--tab")}
          </span>
        </section>
        <section class="page-skeleton-grid page-skeleton-grid--hosts">
          ${hostCard()}
          ${hostCard()}
          ${hostCard()}
          ${hostCard()}
        </section>
      </main>
    `;
  }

  if (kind === "user" || kind === "host-detail") {
    return `
      ${navMarkup()}
      <main class="page-skeleton-main page-skeleton-main--profile">
        <section class="page-skeleton-toolbar">
          ${
      line("page-skeleton-block--button page-skeleton-block--button-small")
    }
          ${
      line("page-skeleton-block--button page-skeleton-block--button-small")
    }
        </section>
        <section class="page-skeleton-card page-skeleton-profile-card">
          <span class="page-skeleton-avatar"></span>
          <div class="page-skeleton-profile-lines">
            ${line("page-skeleton-block--title")}
            ${line("page-skeleton-block--short")}
            ${line("page-skeleton-block--body")}
            <span class="page-skeleton-row page-skeleton-row--chips">
              ${line("page-skeleton-block--chip")}
              ${line("page-skeleton-block--chip")}
            </span>
          </div>
          ${kind === "user" ? "" : card("page-skeleton-card--actions")}
        </section>
        ${
      kind === "host-detail"
        ? `
          <section class="page-skeleton-grid page-skeleton-grid--host-detail">
            ${card("page-skeleton-card--detail")}
            ${card("page-skeleton-card--detail")}
          </section>
          ${card("page-skeleton-card--details")}
        `
        : card("page-skeleton-card--reviews")
    }
      </main>
    `;
  }

  if (kind === "signin" || kind === "account" || kind === "apps-hosts") {
    return `
      ${navMarkup()}
      <main class="page-skeleton-main page-skeleton-main--account">
        <section class="page-skeleton-account-heading">
          ${line("page-skeleton-block--eyebrow")}
          ${line("page-skeleton-block--title page-skeleton-block--wide")}
          ${line("page-skeleton-block--body")}
        </section>
        ${
      kind === "signin"
        ? filledCard(
          "page-skeleton-card--signin",
          `
            ${line("page-skeleton-block--title page-skeleton-block--heading")}
            ${line("page-skeleton-block--body")}
            ${line("page-skeleton-block--input")}
            ${line("page-skeleton-block--button")}
          `,
        )
        : kind === "apps-hosts"
        ? `
          ${
          filledCard(
            "page-skeleton-card--account",
            `
              ${line("page-skeleton-block--title page-skeleton-block--heading")}
              ${line("page-skeleton-block--body")}
              ${card("page-skeleton-card--app")}
            `,
          )
        }
          ${
          filledCard(
            "page-skeleton-card--account",
            `
              ${line("page-skeleton-block--title page-skeleton-block--heading")}
              ${line("page-skeleton-block--body")}
              ${card("page-skeleton-card--host")}
            `,
          )
        }
        `
        : `
          ${
          filledCard(
            "page-skeleton-card--account-profile",
            `
              <span class="page-skeleton-avatar page-skeleton-avatar--round"></span>
              <span class="page-skeleton-card-lines">
                ${
              line("page-skeleton-block--title page-skeleton-block--heading")
            }
                ${line("page-skeleton-block--short")}
                ${line("page-skeleton-block--body")}
                <span class="page-skeleton-row">
                  ${line("page-skeleton-block--button")}
                  ${
              line(
                "page-skeleton-block--button page-skeleton-block--button-secondary",
              )
            }
                </span>
              </span>
            `,
          )
        }
          ${
          filledCard(
            "page-skeleton-card--account",
            `
              ${line("page-skeleton-block--title page-skeleton-block--heading")}
              ${line("page-skeleton-block--body")}
            `,
          )
        }
        `
    }
      </main>
    `;
  }

  if (kind === "form") {
    return `
      ${navMarkup()}
      <main class="page-skeleton-main page-skeleton-main--account">
        <section class="page-skeleton-account-heading">
          ${line("page-skeleton-block--eyebrow")}
          ${line("page-skeleton-block--title page-skeleton-block--wide")}
          ${line("page-skeleton-block--body")}
        </section>
        ${
      filledCard(
        "page-skeleton-card--form",
        `
          ${line("page-skeleton-block--input")}
          ${line("page-skeleton-block--input")}
          ${line("page-skeleton-block--input page-skeleton-block--input-tall")}
          <span class="page-skeleton-row">
            ${line("page-skeleton-block--button")}
            ${
          line(
            "page-skeleton-block--button page-skeleton-block--button-secondary",
          )
        }
          </span>
        `,
      )
    }
      </main>
    `;
  }

  if (kind === "developer") {
    return `
      ${navMarkup()}
      <main class="page-skeleton-main page-skeleton-main--developer">
        <section class="page-skeleton-card page-skeleton-card--resource">
          ${line("page-skeleton-block--title")}
          ${line("page-skeleton-block--body")}
          ${line("page-skeleton-block--badge")}
          <div class="page-skeleton-row">
            ${line("page-skeleton-block--button")}
            ${line("page-skeleton-block--button")}
          </div>
        </section>
        <section class="page-skeleton-grid page-skeleton-grid--resources">
          ${card("page-skeleton-card--resource-small")}
          ${card("page-skeleton-card--resource-small")}
          ${card("page-skeleton-card--resource-small")}
        </section>
      </main>
    `;
  }

  return `
    ${navMarkup()}
    <main class="page-skeleton-main">
      <section class="page-skeleton-card page-skeleton-card--hero">
        ${line("page-skeleton-block--title")}
        ${line("page-skeleton-block--body")}
        ${line("page-skeleton-block--short")}
      </section>
      <section class="page-skeleton-grid">
        ${card()}${card()}${card()}
      </section>
    </main>
  `;
}

function ensureSkeleton(kind) {
  let skeleton = document.getElementById(skeletonId);
  if (!skeleton) {
    skeleton = document.createElement("div");
    skeleton.id = skeletonId;
    skeleton.className = "page-skeleton";
    skeleton.setAttribute("aria-hidden", "true");
    document.body.appendChild(skeleton);
  }

  if (skeleton.dataset.kind !== kind) {
    skeleton.dataset.kind = kind;
    skeleton.innerHTML = templateFor(kind);
  }
  return skeleton;
}

function showSkeleton(kind) {
  ensureSkeleton(kind).classList.add("page-skeleton--visible");
}

function scheduleSkeleton(url) {
  clearTimeout(showTimer);
  const kind = routeKind(url.pathname);
  showTimer = globalThis.setTimeout(() => showSkeleton(kind), skeletonDelayMs);
}

function hideSkeleton() {
  clearTimeout(showTimer);
  document.getElementById(skeletonId)?.classList.remove(
    "page-skeleton--visible",
  );
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("a[href]");
    if (!(link instanceof HTMLAnchorElement)) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download") || link.hasAttribute("data-opening")) {
      return;
    }

    const url = new URL(link.href, globalThis.location.href);
    if (url.hash && url.pathname === globalThis.location.pathname) return;
    if (!isSkeletonPage(url)) return;

    scheduleSkeleton(url);
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    globalThis.setTimeout(() => {
      if (event.defaultPrevented) return;
      const rawAction = form.getAttribute("action")?.trim();
      if (!rawAction) return;
      let url;
      try {
        url = new URL(rawAction, `${globalThis.location.origin}/`);
      } catch {
        return;
      }
      if (!isSkeletonPage(url)) return;
      scheduleSkeleton(url);
    }, 0);
  });

  globalThis.addEventListener("pageshow", hideSkeleton);
  document.addEventListener("atmo:hide-page-skeleton", hideSkeleton);
}

export { routeKind };
