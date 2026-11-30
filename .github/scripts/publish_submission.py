"""Apply a public submission to the archive in a single Git commit."""

import io
import json
import os
import random
import re
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path


class InvalidSubmission(ValueError):
    """Messages from this exception are fixed, user-facing strings."""


MAX_BYTES = 10_000_000
MAX_PIXELS = 24_000_000
ATTACHMENT = re.compile(
    r"https://github\.com/user-attachments/assets/"
    r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}"
    r"(?=[\s)\"'<>]|$)"
)


class AttachmentRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        file_hosts = {
            "user-images.githubusercontent.com",
            "private-user-images.githubusercontent.com",
            "user-attachments.githubusercontent.com",
            "objects.githubusercontent.com",
            "github-production-user-asset-6210df.s3.amazonaws.com",
            "github-production-user-asset-6210df.s3.us-east-1.amazonaws.com",
        }
        if target.scheme != "https" or target.netloc not in file_hosts:
            raise InvalidSubmission("附件地址无效，请将图片文件拖入 GitHub 表单。")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def get_image(url):
    # Only the exact UUID attachment URL extracted by parse_form is requested.
    # No repository credentials are present in this HTTP client.
    opener = urllib.request.build_opener(AttachmentRedirects)
    try:
        with opener.open(url, timeout=25) as response:
            data = response.read(MAX_BYTES + 1)
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403, 404, 410):
            raise InvalidSubmission("无法公开读取附件，请重新上传图片。") from exc
        raise
    if len(data) > MAX_BYTES:
        raise InvalidSubmission("图画大小超过 10 MB。")
    return convert_image(data)


def convert_image(data):
    from PIL import Image, ImageOps

    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "GIF", "WEBP"]) as image:
            if image.width * image.height > MAX_PIXELS:
                raise InvalidSubmission("图片超过 2400 万像素，请缩小后上传。")
            frame = ImageOps.exif_transpose(image).convert("RGBA")
            frame.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
            frame.info.clear()
            output = io.BytesIO()
            frame.save(output, format="WEBP", quality=85, method=3)
            return output.getvalue()
    except InvalidSubmission:
        raise
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise InvalidSubmission("无法解码这张图片，请上传有效的 JPG、PNG、GIF 或 WebP。") from exc


def parse_form(issue):
    body = (issue.get("body") or "").replace("\r\n", "\n").strip()
    heading, _, field = body.partition("\n")
    task_actions = {
        "### 完成任务编号": "done",
        "### 重开任务编号": "pending",
        "### 删除任务编号": "delete",
    }
    if heading in task_actions:
        task_id = field.strip().lower()
        try:
            valid_id = str(uuid.UUID(task_id)) == task_id
        except ValueError:
            valid_id = False
        if not valid_id:
            raise InvalidSubmission("任务编号无效。请从网站上目标任务的操作按钮重新打开表单。")
        return "tasks", {"action": task_actions[heading], "id": task_id}, None

    if heading == "### 任务内容":
        title = issue["title"].strip()
        text = field.strip()
        if not 1 <= len(title) <= 100:
            raise InvalidSubmission("任务标题需填写 1 至 100 字。")
        if not text or text == "_No response_" or len(text) > 20_000:
            raise InvalidSubmission("任务内容需填写 1 至 20000 字。")
        return "tasks", {"action": "create", "title": title, "text": text}, None

    title = re.sub(r"^\[(?:日志|画廊)\]\s*", "", issue["title"].strip()).strip()
    if not 1 <= len(title) <= 100:
        raise InvalidSubmission("请填写 1 至 100 字的标题。")
    heading = "### 日志正文\n"
    if body.startswith(heading):
        text = body[len(heading):].strip()
        if not text or text == "_No response_" or len(text) > 20_000:
            raise InvalidSubmission("日志正文需填写 1 至 20000 字。")
        return "journal", {"title": title, "text": text}, None

    if not body.startswith("### 图画附件\n"):
        raise InvalidSubmission("请从网站对应栏目的操作按钮打开投稿表单。")
    attachment, _, caption = body.partition("\n### 图画说明\n")
    matches = ATTACHMENT.findall(attachment)
    if len(set(matches)) != 1:
        raise InvalidSubmission("请将一张图片拖入附件栏，并等待 GitHub 上传完成。")
    caption = caption.strip()
    if caption == "_No response_":
        caption = ""
    if len(caption) > 1000:
        raise InvalidSubmission("图画说明最多 1000 字。")
    return "gallery", {"title": title, "caption": caption}, matches[0]


def git(*args, check=True):
    return subprocess.run(["git", *args], check=check, timeout=45)


def apply_task(tasks, entry, issue_number):
    action = entry["action"]
    if action == "create":
        issue_url = f"https://github.com/HerbmasterT/crazymage/issues/{issue_number}"
        task_id = str(uuid.uuid5(uuid.NAMESPACE_URL, issue_url))
        if any(task["id"] == task_id for task in tasks):
            raise RuntimeError("任务编号已占用，请维护者核对。")
        tasks.append({"id": task_id, "title": entry["title"], "text": entry["text"], "status": "pending"})
        return

    for index, task in enumerate(tasks):
        if task["id"].lower() != entry["id"]:
            continue
        if action == "delete":
            del tasks[index]
        else:
            task["status"] = action
        return
    if action != "delete":
        raise InvalidSubmission("此任务已不存在，请刷新任务列表。")


def publish(issue, issue_number):
    receipt = Path(".github/published", f"{issue_number}.txt")
    submission = None
    for attempt in range(8):
        # Rebuild the change against the current public branch on each retry.
        # A normal (non-force) push protects edits by the CMS and other posters.
        git("fetch", "--no-tags", "--depth=1", "origin", "refs/heads/main")
        git("checkout", "--detach", "FETCH_HEAD")
        if receipt.is_file():
            return
        if submission is None:
            kind, entry, url = parse_form(issue)
            image = get_image(url) if url else None
            submission = kind, entry, image
        kind, entry, image = submission
        public_data = Path("data", kind + ".json")
        content = json.loads(public_data.read_text(encoding="utf-8"))
        paths = [str(public_data), str(receipt)]
        if image is not None:
            destination = Path("assets/uploads", f"issue-{issue_number}.webp")
            if destination.exists():
                raise RuntimeError("投稿图片路径已占用，请维护者核对。")
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(image)
            entry["src"] = destination.as_posix()
            paths.append(str(destination))
        if kind == "tasks":
            apply_task(content["tasks"], entry, issue_number)
        else:
            entry["issue"] = issue_number
            key = "items" if kind == "gallery" else "entries"
            content[key].append(entry)
        public_data.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        receipt.parent.mkdir(parents=True, exist_ok=True)
        receipt.write_text(kind + "\n", encoding="ascii")
        git("add", "--", *paths)
        git("-c", "user.name=github-actions[bot]", "-c",
            "user.email=41898282+github-actions[bot]@users.noreply.github.com",
            "commit", "-m", f"Publish {kind} submission #{issue_number}")
        push = git("push", "origin", "HEAD:refs/heads/main", check=False)
        if push.returncode == 0:
            return
        if attempt < 7:
            time.sleep(random.uniform(1, 2 + attempt))
    raise RuntimeError("无法将投稿提交到 main，请维护者检查分支权限并重试。")


def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
    issue = event["issue"]
    issue_number = issue["number"]
    if type(issue_number) is not int or issue_number < 1:
        raise ValueError("Invalid issue number")
    try:
        publish(issue, issue_number)
        output = "result=published\n"
    except InvalidSubmission as exc:
        output = f"result=invalid\nreason={exc}\n"
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
        stream.write(output)


if __name__ == "__main__":
    main()
