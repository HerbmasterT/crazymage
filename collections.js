(() => {
  "use strict";

  const galleryGrid = document.getElementById("gallery-grid");
  const journal = document.getElementById("journal-text");
  const galleryStatus = document.getElementById("gallery-status");
  const journalStatus = document.getElementById("journal-status");
  const archive = window.ARCHIVE;
  const lightbox = document.getElementById("art-lightbox");
  const largeImage = lightbox.querySelector("img");
  const lightboxTitle = document.getElementById("archive-image-caption");
  const base = new URL(".", document.baseURI);

  window.openArchiveImage = (src, title) => {
    largeImage.src = src;
    largeImage.alt = title;
    lightboxTitle.textContent = title;
    lightbox.showModal();
  };
  lightbox.querySelector("button").onclick = () => lightbox.close();
  lightbox.addEventListener("click", event => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener("close", () => largeImage.removeAttribute("src"));

  function artCard({ src, title, caption }) {
    const card = document.createElement("figure");
    card.className = "art-card";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "art-open";
    open.setAttribute("aria-label", "放大查看《" + title + "》");
    open.addEventListener("click", () => window.openArchiveImage(src, title));
    const image = new Image();
    image.loading = "lazy";
    image.decoding = "async";
    image.src = src;
    image.alt = caption || title;
    open.append(image);
    const label = document.createElement("figcaption");
    label.className = "art-caption";
    label.textContent = title;
    if (caption) {
      const description = document.createElement("p");
      description.className = "art-note";
      description.textContent = caption;
      label.append(description);
    }
    card.append(open, label);
    return card;
  }

  function uploadSource(src) {
    if (typeof src !== "string") return null;
    // Both Pages CMS and the public form store files inside this site's uploads folder.
    let path = src;
    if (path.startsWith(base.pathname)) path = path.slice(base.pathname.length);
    path = path.replace(/^(?:\.\/|\/)/, "");
    if (!path.startsWith("assets/uploads/")) return null;
    try {
      const segments = path.split("/").map(decodeURIComponent);
      if (segments.some(s => !s || s === "." || s === ".." || /[\\/:%?#\x00-\x1f]/.test(s))) return null;
      if (!/\.(?:png|jpe?g|webp|gif|avif)$/i.test(segments.at(-1))) return null;
      return new URL(segments.map(encodeURIComponent).join("/"), base).href;
    } catch {
      return null;
    }
  }

  async function loadList(file, key) {
    const response = await fetch(new URL("data/" + file, base), { cache: "no-cache" });
    if (!response.ok) throw new Error("Could not load " + file);
    const data = await response.json();
    if (!Array.isArray(data[key])) throw new Error("Invalid list in " + file);
    return data[key];
  }

  function renderArt(items) {
    const cards = archive.gallery.map(artCard);
    for (const item of items) {
      const src = uploadSource(item?.src);
      if (!src || typeof item.title !== "string") continue;
      cards.push(artCard({ src, title: item.title, caption: typeof item.caption === "string" ? item.caption : "" }));
    }
    galleryGrid.replaceChildren(...cards);
  }

  function renderJournal(entries) {
    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      if (typeof entry?.title !== "string" || typeof entry.text !== "string") continue;
      const section = document.createElement("section");
      section.className = "journal-entry";
      const heading = document.createElement("h2");
      const body = document.createElement("p");
      heading.textContent = entry.title;
      body.textContent = entry.text;
      section.append(heading, body);
      fragment.append(section);
    }
    journal.replaceChildren(fragment.childElementCount ? fragment : "待上传");
  }

  function offlineLink(status, view) {
    const link = document.createElement("a");
    link.href = "https://herbmastert.github.io/crazymage/#" + view;
    link.textContent = "打开在线版";
    status.append("当前为本地预览。", link, "可查看最新投稿。");
  }
  async function refreshGallery() {
    try {
      renderArt(await loadList("gallery.json", "items"));
      galleryStatus.textContent = "";
    } catch {
      galleryStatus.textContent = "公开投稿暂时无法载入，请刷新重试。";
    }
  }
  async function refreshJournal() {
    try {
      renderJournal(await loadList("journal.json", "entries"));
      journalStatus.textContent = "";
    } catch {
      journalStatus.textContent = "公开日志暂时无法载入，请刷新重试。";
    }
  }
  renderArt([]);
  if (location.protocol === "file:") {
    offlineLink(galleryStatus, "gallery");
    offlineLink(journalStatus, "journal");
  } else {
    refreshGallery();
    refreshJournal();
    // Browsers may restore the same page from memory after a visitor submits a post.
    window.addEventListener("pageshow", event => {
      if (event.persisted) {
        refreshGallery();
        refreshJournal();
      }
    });
  }

  // The previous edition kept unpublished work in the visitor's browser.
  const oldKey = "adventure-archive:" + base.pathname;
  function draftDetails(view, label) {
    const details = document.createElement("details");
    details.className = "local-drafts";
    const summary = document.createElement("summary");
    summary.textContent = label;
    details.append(summary);
    document.getElementById(view).append(details);
    return details;
  }
  try {
    const oldText = localStorage.getItem(oldKey + ":journal");
    if (oldText) {
      const body = document.createElement("p");
      body.textContent = oldText;
      draftDetails("journal", "查看此浏览器的旧日志草稿（仅自己可见）").append(body);
    }
  } catch { /* Browsing public posts works even when local storage is disabled. */ }

  async function restoreOldImages() {
    if (typeof window.indexedDB?.databases !== "function") return;
    const name = oldKey + ":gallery";
    if (!(await indexedDB.databases()).some(db => db.name === name)) return;
    const open = indexedDB.open(name);
    open.onupgradeneeded = () => open.transaction.abort();
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("images")) { db.close(); return; }
      const tx = db.transaction("images");
      tx.oncomplete = tx.onabort = () => db.close();
      const query = tx.objectStore("images").getAll();
      query.onsuccess = () => {
        const list = document.createElement("ul");
        for (const record of query.result) {
          if (!(record?.blob instanceof Blob)) continue;
          const item = document.createElement("li");
          const link = document.createElement("a");
          link.href = URL.createObjectURL(record.blob);
          link.download = record.blob.name || record.title || "旧图";
          link.textContent = record.title || "下载旧图";
          item.append(link);
          list.append(item);
        }
        if (list.childElementCount) {
          draftDetails("gallery", "下载此浏览器的旧图（仅自己可见）").append(list);
        }
      };
    };
  }
  restoreOldImages().catch(() => {});
})();
