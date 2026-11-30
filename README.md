# 旅团图志

翻阅八位冒险者的角色设定、场景插画、旅团日志和小队任务。[打开网站](https://herbmastert.github.io/crazymage/)

## 发布新图和日志

任何拥有 GitHub 账号的访客都可以投稿，无需邀请。打开网站的「画廊」或「冒险日志」，点击发布按钮，登录 GitHub 后填写表单并提交。图画可在表单的图片栏中拖入或粘贴。

每篇日志都是独立条目。自动发布程序会处理投稿，将有效的条目写入发布分支，并通知 GitHub Pages 更新。发布完成后，所有访客刷新网站即可看到。每次提交的处理结果可在对应的 GitHub Issue 中查看。

- [发布一幅图画](https://github.com/HerbmasterT/crazymage/issues/new?template=gallery.yml)
- [发布一篇日志](https://github.com/HerbmasterT/crazymage/issues/new?template=journal.yml)

## 使用任务栏

任务列表显示标题和两行正文预览。点开任务可阅读完整内容、切换状态或删除任务。按「全部」「待完成」或「已完成」筛选后，可继续搜索标题和全文，命中的关键词会高亮显示。[进入任务栏](https://herbmastert.github.io/crazymage/#tasks)

登录 GitHub 后，任何访客都可以新建任务、切换任务状态或删除任务。新建时填写标题与任务内容，发布后的初始状态为「待完成」。要修改已有任务，请从对应条目进入操作表单，保留预填的任务编号并提交。更新发布后，所有访客都能看到变更。同名任务各有独立编号。

## 用 Pages CMS 管理已发布内容

仓库所有者首次使用时，通过 GitHub 登录 Pages CMS，安装其 GitHub App，选择授权 `HerbmasterT/crazymage`。在 Pages CMS 中打开该仓库的 `main` 分支，即可整理画廊和日志。CMS 会读取根目录下的 `.pages.yml`，每次保存都会提交到仓库。普通访客使用上方投稿入口即可。[进入 Pages CMS](https://app.pagescms.org/) · [首次连接说明](https://pagescms.org/docs/quick-start/)

## 内容存放位置

| 内容 | 仓库位置 |
| --- | --- |
| 原设定集八位人物与两幅场景原画 | `content.js`、`assets/` |
| 公开画廊新增条目及图片 | `data/gallery.json`、`assets/uploads/` |
| 公开冒险日志 | `data/journal.json` |
| 任务标题、内容、状态与编号 | `data/tasks.json` |
| 投稿表单及发布程序 | `.github/` |

此站使用 GitHub Pages 从 `main` 分支的根目录发布。公开投稿需要开启 Issues 和 GitHub Actions。网页从同一站点加载公开数据，以便每位访客看到相同内容。旧版浏览器本地保存的内容仍属个人草稿，需要自行选择提交后才会公开。
