(() => {
  "use strict";

  const archive = window.ARCHIVE || {};
  const archiveKey = "adventure-archive:" + new URL(".", location.href).pathname;
  const journalKey = archiveKey + ":journal";
  const journalText = document.getElementById("journal-text");
  const journalStatus = document.getElementById("journal-status");
  const galleryGrid = document.getElementById("gallery-grid");
  const galleryStatus = document.getElementById("gallery-status");
  const uploadButton = document.getElementById("upload-art");
  const fileInput = document.getElementById("art-files");
  const initialJournal = typeof archive.journal === "string" ? archive.journal : "待上传";

  // Keep all dialog content local and insert user-authored strings as plain text.
  const dialogStyles = document.createElement("style");
  dialogStyles.textContent = `
    .archive-dialog { box-sizing:border-box; position:fixed; inset:0; margin:auto;
      width:min(32rem,calc(100% - 2rem)); max-width:none; max-height:90vh;
      max-height:90dvh; padding:0; border:1px solid #a99670; background:#fbf6e9;
      color:#342d23; box-shadow:0 20px 80px #130e0a55; border-radius:4px;
      font:inherit; color-scheme:light; }
    .archive-dialog::backdrop { background:rgb(20 20 17 / 80%); }
    .archive-dialog form { margin:0; padding:clamp(1.25rem,4vw,2rem); }
    .archive-dialog h2 { font:600 1.5rem/1.4 "Songti SC","SimSun",serif; margin:0 0 1.2rem; color:#302b20; }
    .archive-dialog label { display:block; margin:.5rem 0; font-size:.94rem; color:#423924; }
    .archive-dialog input,.archive-dialog textarea { box-sizing:border-box; width:100%;
      font:inherit; font-size:1rem; line-height:1.6; border:1px solid #9e927c;
      border-radius:2px; background:#fffdf7; color:#211d19; padding:.55rem .7rem; }
    .archive-dialog textarea { min-height:9rem; height:min(32vh,18rem); resize:vertical; }
    .archive-dialog .archive-actions { display:flex; justify-content:flex-end; gap:.65rem; margin-top:1.2rem; }
    .archive-dialog button { font:inherit; line-height:1.45; padding:.45rem 1rem; font-size:.92rem;
      min-height:2.5rem; border:1px solid #aa9a7e; border-radius:2px;
      cursor:pointer; background:#fbf6e9; color:#3c3328; }
    .archive-dialog button[type=submit] { color:#fff; background:#483c2f; border-color:#483c2f; }
    .archive-dialog :focus-visible { outline:2px solid #965626; outline-offset:2px; }
    .archive-dialog .archive-error { margin:.55rem 0 0; font-size:.88rem; color:#852e23; }
    .archive-dialog .archive-error:empty { display:none; }
    .archive-lightbox { width:max-content; max-width:calc(100% - 1.5rem); background:#211f1a; color:#f8f3e6; }
    .archive-lightbox figure { margin:0; }
    .archive-lightbox img { display:block; margin:auto; max-width:100%; width:auto; height:auto;
      max-height:calc(88vh - 5rem); max-height:calc(88dvh - 5rem); object-fit:contain; }
    .archive-lightbox figcaption { display:flex; align-items:center; gap:1rem; justify-content:space-between; padding:.5rem .7rem .5rem 1rem; }
    .archive-lightbox figcaption span { overflow-wrap:anywhere; color:#faf2df; }
    .archive-lightbox button { flex:none; color:#faf2df; background:#332f26; border-color:#897a61; }
  `;
  document.head.append(dialogStyles);

  const lightbox = document.createElement("dialog");
  lightbox.className = "archive-dialog archive-lightbox";
  lightbox.setAttribute("aria-labelledby", "archive-image-caption");
  lightbox.innerHTML = `<figure><img alt=""><figcaption><span id="archive-image-caption"></span>
    <button type="button" autofocus>关闭</button></figcaption></figure>`;
  document.body.append(lightbox);
  lightbox.querySelector("button").onclick = () => lightbox.close();
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener("close", () => lightbox.querySelector("img").removeAttribute("src"));
  window.openArchiveImage = (src, title) => {
    const caption = title || "插画";
    const image = lightbox.querySelector("img");
    image.src = src;
    image.alt = caption;
    lightbox.querySelector("span").textContent = caption;
    lightbox.showModal();
  };

  function addGalleryCard(src, title, description = "") {
    const card = document.createElement("figure");
    card.className = "art-card";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "art-open";
    open.setAttribute("aria-label", "放大查看：" + title);
    open.onclick = () => window.openArchiveImage(src, title);
    const image = document.createElement("img");
    image.src = src;
    image.alt = description || title;
    image.loading = "lazy";
    image.decoding = "async";
    open.append(image);
    const caption = document.createElement("figcaption");
    caption.className = "art-caption";
    caption.textContent = title;
    if (description) {
      const note = document.createElement("p");
      note.className = "art-note";
      note.textContent = description;
      caption.append(note);
    }
    card.append(open, caption);
    galleryGrid.append(card);
  }

  (archive.gallery || []).forEach(art => addGalleryCard(art.src, art.title, art.caption));

  function openGalleryDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(archiveKey + ":gallery", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("images", { autoIncrement: true });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("图库正被其他窗口使用。"));
    });
  }

  function readImages(db) {
    return new Promise((resolve, reject) => {
      const request = db.transaction("images").objectStore("images").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function storeImage(db, record) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      tx.objectStore("images").add(record);
    });
  }

  const galleryReady = (async () => {
    try {
      const db = await openGalleryDatabase();
      const records = await readImages(db);
      for (const { blob, title } of records) {
        addGalleryCard(URL.createObjectURL(blob), title);
      }
      return db;
    } catch {
      galleryStatus.textContent = "当前浏览器无法读取本机图库。请允许网站存储后刷新。";
      return null;
    }
  })();

  uploadButton.onclick = () => fileInput.click();
  fileInput.addEventListener("change", async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = "";
    if (!files.length) return;
    uploadButton.disabled = true;
    try {
      const db = await galleryReady;
      if (!db) {
        galleryStatus.textContent = "无法保存图画。请允许网站存储后刷新。";
        return;
      }
      let saved = 0;
      let unreadable = 0;
      let unsaved = 0;
      galleryStatus.textContent = "正在读取图画…";
      for (const file of files) {
        const supported = file.type
          ? /^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type)
          : /\.(png|jpe?g|webp|gif|avif)$/i.test(file.name);
        if (!supported) {
          unreadable++;
          continue;
        }
        const url = URL.createObjectURL(file);
        const probe = new Image();
        probe.src = url;
        try {
          await probe.decode();
        } catch {
          URL.revokeObjectURL(url);
          unreadable++;
          continue;
        }
        const title = file.name.replace(/\.[^.]+$/, "") || file.name;
        try {
          await storeImage(db, { blob: file, title });
        } catch {
          URL.revokeObjectURL(url);
          unsaved++;
          continue;
        }
        addGalleryCard(url, title);
        saved++;
      }
      const messages = [];
      if (saved) messages.push(`已在此浏览器保存 ${saved} 张图画。`);
      if (unreadable) messages.push(`${unreadable} 个文件无法读取，请选择 PNG、JPEG、WebP、GIF 或 AVIF 图片。`);
      if (unsaved) messages.push(`${unsaved} 张图画保存失败，请检查可用存储空间。`);
      galleryStatus.textContent = messages.join(" ");
    } catch {
      galleryStatus.textContent = "读取图画时遇到问题，请重新选择图片。";
    } finally {
      uploadButton.disabled = false;
    }
  });

  function readJournal() {
    return localStorage.getItem(journalKey) ?? initialJournal;
  }
  try {
    journalText.textContent = readJournal();
  } catch {
    journalText.textContent = initialJournal;
    journalStatus.textContent = "浏览器存储不可用，暂时无法保存日志。";
  }
  window.addEventListener("storage", event => {
    if (event.key === journalKey || event.key === null) {
      journalText.textContent = event.newValue ?? initialJournal;
    }
  });

  const editDialog = document.createElement("dialog");
  editDialog.className = "archive-dialog";
  editDialog.setAttribute("aria-labelledby", "journal-dialog-title");
  document.body.append(editDialog);
  editDialog.addEventListener("close", () => editDialog.replaceChildren());

  function showForm(title, field, submitText, onSubmit) {
    editDialog.innerHTML = `<form><h2 id="journal-dialog-title"></h2>${field}
      <p class="archive-error" role="alert"></p><div class="archive-actions">
      <button type="button">取消</button><button type="submit"></button></div></form>`;
    editDialog.querySelector("h2").textContent = title;
    editDialog.querySelector("[type=button]").onclick = () => editDialog.close();
    editDialog.querySelector("[type=submit]").textContent = submitText;
    editDialog.querySelector("form").onsubmit = event => {
      event.preventDefault();
      onSubmit(editDialog.querySelector(".archive-error"));
    };
    if (!editDialog.open) editDialog.showModal();
    editDialog.querySelector("input,textarea").focus();
  }

  function editJournal() {
    const beforeEdit = journalText.textContent;
    showForm("编辑冒险日志", `<label for="journal-draft">日志正文</label>
      <textarea id="journal-draft" required></textarea>`, "保存日志", error => {
      const draft = editDialog.querySelector("textarea");
      if (!draft.value.trim()) {
        error.textContent = "请填写日志正文。";
        draft.focus();
        return;
      }
      try {
        if (readJournal() !== beforeEdit) {
          error.textContent = "日志已在其他窗口更新。请复制草稿，取消后重新编辑。";
          return;
        }
        localStorage.setItem(journalKey, draft.value);
      } catch {
        error.textContent = "保存失败。请检查浏览器的存储权限与可用空间，再试一次。";
        return;
      }
      journalText.textContent = draft.value;
      editDialog.close();
      journalStatus.textContent = "日志已保存在此浏览器。";
    });
    editDialog.querySelector("textarea").value = beforeEdit;
  }

  document.getElementById("edit-journal").onclick = () => {
    showForm("解锁冒险日志", `<label for="journal-password">编辑密码</label>
      <input id="journal-password" type="password" autocomplete="off" required>`,
    "解锁", error => {
      const password = editDialog.querySelector("input");
      if (password.value !== "123456") {
        error.textContent = "密码不正确，请重试。";
        password.select();
        return;
      }
      editJournal();
    });
  };
})();
