(() => {
  "use strict";
  const { characters, gallery } = window.ARCHIVE;
  const sectionLinks = [...document.querySelectorAll("nav [data-view]")];
  const characterGrid = document.getElementById("characters");
  const characterDialog = document.getElementById("character-dialog");
  const filters = [...document.querySelectorAll("[data-filter]")];

  function element(tag, className, text) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== undefined) result.textContent = text;
    return result;
  }
  function icon(id) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "ico");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + id);
    svg.append(use);
    return svg;
  }
  function showCharacter(character) {
    const { name, english, subtitle, group, portrait, sheet, details, page } = character;
    document.getElementById("detail-page").textContent = "角色设定集　/　第 " + page + " 页";
    const body = element("div", "detail-body");
    const art = element("div");
    const image = element("img", "detail-plate");
    image.src = portrait;
    image.alt = name + "的正面设定";
    const sheetLink = element("a", "sheet-link", "查看完整设定原页");
    sheetLink.prepend(icon("i-expand"));
    sheetLink.href = sheet;
    sheetLink.target = "_blank";
    sheetLink.rel = "noopener";
    sheetLink.setAttribute("aria-label", "在新标签页查看" + name + "的完整设定原页");
    art.append(image, sheetLink);
    const notes = element("div");
    const title = element("h2", "", name);
    title.id = "character-name";
    notes.append(title, element("div", "character-en", english), element("p", "detail-sub", [subtitle,group].filter(Boolean).join(" · ")));
    const entries = element("dl", "detail-notes");
    for (const { label, text } of details) {
      entries.append(element("dt","",label), element("dd","",text));
    }
    notes.append(entries);
    body.append(art, notes);
    document.getElementById("character-detail").replaceChildren(body);
    characterDialog.showModal();
  }
  const cards = characters.map((character) => {
    const card = element("button", "character-card");
    card.type = "button";
    card.setAttribute("aria-label", "查看" + character.name + "的角色设定");
    const plate = element("span", "plate");
    const image = element("img");
    image.src = character.portrait;
    image.alt = "";
    image.decoding = "async";
    const pageNumber = String(character.page).padStart(2, "0");
    plate.append(image, element("span", "plate-num", "P. " + pageNumber));
    const info = element("span", "card-info");
    const heading = element("span", "char-heading");
    heading.append(element("span","character-name",character.name), element("span","character-en",character.english));
    const arrow = element("span", "card-arrow");
    arrow.append(icon("i-arrow"));
    info.append(heading, element("span","char-sub",character.subtitle), arrow);
    card.append(plate, info);
    card.addEventListener("click", () => showCharacter(character));
    characterGrid.append(card);
    return { card, group: character.group === "编外成员" ? "guest" : "party" };
  });
  for (const option of filters) {
    const key = option.dataset.filter;
    option.querySelector("span").textContent = String(cards.filter(item => key === "all" || item.group === key).length);
    option.addEventListener("click", () => {
      filters.forEach(tab => tab.setAttribute("aria-pressed", String(tab === option)));
      cards.forEach(({ card, group }) => { card.hidden = key !== "all" && group !== key; });
    });
  }
  document.getElementById("detail-close").onclick = () => characterDialog.close();
  characterDialog.addEventListener("click", event => {
    if (event.target !== characterDialog) return;
    const rect = characterDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) characterDialog.close();
  });

  function activateView() {
    const link = sectionLinks.find(item => item.hash === location.hash) || sectionLinks[0];
    sectionLinks.forEach(item => {
      document.getElementById(item.dataset.view).hidden = item !== link;
      if (item === link) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    document.title = "旅团图志 · " + link.textContent.trim();
  }
  function navigate(hash) {
    if (location.hash !== hash) history.pushState(null, "", hash);
    activateView();
    window.scrollTo(0, 0);
  }
  for (const link of [...sectionLinks, document.querySelector(".brand")]) {
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(link.hash);
    });
  }
  window.addEventListener("hashchange", activateView);
  window.addEventListener("popstate", activateView);
  document.getElementById("hero-art").src = gallery[0].src;
  document.getElementById("hero-gallery").onclick = () => {
    navigate("#gallery");
    sectionLinks.find(link => link.hash === "#gallery").focus();
  };
  document.getElementById("hero-expand").onclick = () => window.openArchiveImage(gallery[0].src, gallery[0].title);
  activateView();
})();
