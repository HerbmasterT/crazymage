(() => {
  "use strict";
  const taskList = document.getElementById("task-list");
  const status = document.getElementById("task-status");
  const toolbar = document.getElementById("task-toolbar");
  const search = document.getElementById("task-search");
  const filters = [...toolbar.querySelectorAll("[data-task-filter]")];
  const cardTemplate = document.getElementById("task-card-template");
  let tasks = [];
  let selected = "all";

  function issueLink(template, task, action) {
    const link = new URL("https://github.com/HerbmasterT/crazymage/issues/new");
    link.searchParams.set("template", template);
    link.searchParams.set("task_id", task.id);
    link.searchParams.set("title", action + " · " + task.title);
    return link.href;
  }

  function taskCard(task) {
    const card = cardTemplate.content.firstElementChild.cloneNode(true);
    const done = task.status === "done";
    card.dataset.status = task.status;
    card.querySelector("h2").textContent = task.title;
    card.querySelector(".task-badge").textContent = done ? "已完成" : "待完成";
    card.querySelector(".task-body").textContent = task.text;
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

  function render() {
    const query = searchable(search.value.trim());
    const matches = tasks.filter(task => searchable(task.title).includes(query) || searchable(task.text).includes(query));
    const counts = { all: matches.length, pending: 0, done: 0 };
    for (const task of matches) counts[task.status]++;
    for (const option of filters) {
      const key = option.dataset.taskFilter;
      option.setAttribute("aria-pressed", String(selected === key));
      option.querySelector("span").textContent = counts[key];
    }
    const visible = selected === "all" ? matches : matches.filter(task => task.status === selected);
    const fragment = document.createDocumentFragment();
    for (const task of visible) fragment.append(taskCard(task));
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
      tasks = data.tasks;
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
