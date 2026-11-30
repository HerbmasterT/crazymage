(() => {
  "use strict";
  const taskList = document.getElementById("task-list");
  const status = document.getElementById("task-status");
  const toolbar = document.getElementById("task-toolbar");
  const search = document.getElementById("task-search");
  const filters = [...toolbar.querySelectorAll("[data-task-filter]")];
  const cardTemplate = document.getElementById("task-card-template");
  const expanded = new Set();
  let tasks = [];
  let selected = "all";

  function issueLink(template, task, action) {
    const link = new URL("https://github.com/HerbmasterT/crazymage/issues/new");
    link.searchParams.set("template", template);
    link.searchParams.set("task_id", task.id);
    link.searchParams.set("title", action + " · " + task.title);
    return link.href;
  }

  function taskCard(task, query) {
    const card = cardTemplate.content.firstElementChild.cloneNode(true);
    const done = task.status === "done";
    card.dataset.status = task.status;
    const disclosure = card.querySelector(".task-disclosure");
    const body = card.querySelector(".task-body");
    const actions = card.querySelector(".task-actions");
    body.id = "task-body-" + task.id;
    actions.id = "task-actions-" + task.id;
    disclosure.setAttribute("aria-controls", body.id + " " + actions.id);
    highlight(card.querySelector(".task-title"), task.titleIndex, query);
    highlight(body, task.bodyIndex, query);
    function showDetails(open) {
      card.dataset.expanded = String(open);
      disclosure.setAttribute("aria-expanded", String(open));
      body.setAttribute("aria-hidden", String(!open));
      actions.hidden = !open;
    }
    showDetails(expanded.has(task.id));
    disclosure.onclick = () => {
      const open = !expanded.has(task.id);
      if (open) expanded.add(task.id);
      else expanded.delete(task.id);
      showDetails(open);
    };
    card.querySelector(".task-badge").textContent = done ? "已完成" : "待完成";
    const toggle = card.querySelector(".task-toggle");
    const action = done ? "标记为待完成" : "标记为已完成";
    toggle.href = issueLink(done ? "task-pending.yml" : "task-done.yml", task, action);
    toggle.textContent = action;
    toggle.setAttribute("aria-label", "将《" + task.title + "》" + action);
    const remove = card.querySelector(".task-delete");
    remove.href = issueLink("task-delete.yml", task, "删除任务");
    remove.setAttribute("aria-label", "删除任务《" + task.title + "》");
    return card;
  }

  function searchable(text) {
    return text.normalize("NFKC").toLowerCase();
  }

  function indexField(text) {
    const normalized = text.normalize("NFKC");
    const value = normalized.toLowerCase();
    if (normalized === text && value.length === text.length) return { text, value };

    // Keep offsets in the original text even when a ligature expands or combining
    // characters compose. Adjacent compatibility jamo can also form one syllable.
    const boundaries = [];
    let offset = 0;
    for (const ch of text) {
      if (!offset || !/^\p{M}/u.test(ch.normalize("NFKD"))) boundaries.push(offset);
      offset += ch.length;
    }
    boundaries.push(text.length);
    const groups = [];
    for (let i = 1; i < boundaries.length; i++) {
      const start = boundaries[i - 1], end = boundaries[i];
      const group = { start, end, form: text.slice(start, end).normalize("NFKC") };
      while (groups.length) {
        const previous = groups[groups.length - 1];
        const joined = previous.form + group.form;
        const composed = joined.normalize("NFKC");
        if (composed === joined) break;
        group.start = previous.start;
        group.form = composed;
        groups.pop();
      }
      groups.push(group);
    }
    const origins = [];
    for (const group of groups) {
      for (let i = 0, n = group.form.toLowerCase().length; i < n; i++) origins.push(group);
    }
    return { text, value, origins };
  }

  function highlight(element, field, query) {
    if (!query || !field.value.includes(query)) {
      element.textContent = field.text;
      return;
    }
    const ranges = [];
    for (let i = field.value.indexOf(query); i >= 0; i = field.value.indexOf(query, i + 1)) {
      const start = field.origins ? field.origins[i].start : i;
      const end = field.origins ? field.origins[i + query.length - 1].end : i + query.length;
      const previous = ranges[ranges.length - 1];
      if (previous && previous.end > start) previous.end = Math.max(previous.end, end);
      else ranges.push({ start, end });
    }
    let cursor = 0;
    for (const { start, end } of ranges) {
      const mark = document.createElement("mark");
      mark.textContent = field.text.slice(start, end);
      element.append(field.text.slice(cursor, start), mark);
      cursor = end;
    }
    element.append(field.text.slice(cursor));
  }

  function render() {
    const query = searchable(search.value.trim());
    const matches = tasks.filter(task => task.titleIndex.value.includes(query) || task.bodyIndex.value.includes(query));
    const counts = { all: matches.length, pending: 0, done: 0 };
    for (const task of matches) counts[task.status]++;
    for (const option of filters) {
      const key = option.dataset.taskFilter;
      option.setAttribute("aria-pressed", String(selected === key));
      option.querySelector("span").textContent = counts[key];
    }
    const visible = selected === "all" ? matches : matches.filter(task => task.status === selected);
    const fragment = document.createDocumentFragment();
    for (const task of visible) fragment.append(taskCard(task, query));
    if (visible.length === 0) {
      const empty = document.createElement("p");
      empty.className = "task-empty";
      empty.textContent = tasks.length ? "没有符合当前筛选和关键词的任务。" : "暂无任务。";
      if (tasks.length) {
        const reset = document.createElement("button");
        reset.type = "button";
        reset.textContent = "显示所有任务";
        reset.onclick = () => {
          search.value = "";
          selected = "all";
          render();
          search.focus();
        };
        empty.append(reset);
      }
      fragment.append(empty);
    }
    taskList.replaceChildren(fragment);
    status.className = "sr-only";
    status.textContent = "显示 " + visible.length + " 项任务。";
  }

  async function loadTasks() {
    status.className = "";
    status.textContent = "正在读取任务…";
    try {
      const response = await fetch("data/tasks.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("Task list unavailable");
      const data = await response.json();
      if (!Array.isArray(data.tasks) || !data.tasks.every(task =>
        typeof task?.id === "string" && task.id.length > 0 &&
        typeof task.title === "string" && typeof task.text === "string" &&
        (task.status === "pending" || task.status === "done")
      )) throw new Error("Invalid task list");
      tasks = data.tasks.map(task => ({
        ...task, titleIndex: indexField(task.title), bodyIndex: indexField(task.text)
      }));
      toolbar.hidden = false;
      render();
    } catch {
      status.textContent = "暂时无法读取最新任务。";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "重试";
      retry.onclick = loadTasks;
      status.append(retry);
    }
  }
  search.addEventListener("input", render);
  for (const option of filters) {
    option.addEventListener("click", () => {
      selected = option.dataset.taskFilter;
      render();
    });
  }
  if (location.protocol === "file:") {
    const link = document.createElement("a");
    link.href = "https://herbmastert.github.io/crazymage/#tasks";
    link.textContent = "打开在线任务列表";
    status.append("当前为本地预览。", link);
  } else {
    loadTasks();
    window.addEventListener("pageshow", event => {
      if (event.persisted) loadTasks();
    });
  }
})();
