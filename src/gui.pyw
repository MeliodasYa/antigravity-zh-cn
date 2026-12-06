# -*- coding: utf-8 -*-
"""
Antigravity 2.0 外置汉化插件 - Windows 图形控制面板 (零第三方依赖)
"""
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import messagebox
import urllib.request
import urllib.error

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
CONFIG_PATH = os.path.join(ROOT_DIR, "config.json")
CUSTOM_DICT_PATH = os.path.join(ROOT_DIR, "dict", "custom.json")
UNTRANSLATED_PATH = os.path.join(ROOT_DIR, "dict", "untranslated.json")
DAEMON_SCRIPT = os.path.join(SCRIPT_DIR, "daemon.mjs")
INSTALL_PS1 = os.path.join(SCRIPT_DIR, "install-shortcuts.ps1")


def load_config():
    cfg = {"debugPort": 19222, "controlPort": 19223}
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            cfg.update(json.load(f))
    except Exception:
        pass
    return cfg


def find_node_exe():
    found = shutil.which("node")
    if found:
        return found
    for raw_candidate in [
        r"%ProgramFiles%\nodejs\node.exe",
        r"%ProgramFiles(x86)%\nodejs\node.exe",
        r"%LOCALAPPDATA%\Programs\nodejs\node.exe",
        r"%NVM_SYMLINK%\node.exe",
    ]:
        candidate = os.path.expandvars(raw_candidate)
        if "%" not in candidate and os.path.exists(candidate):
            return candidate
    return None


class AntigravityZhApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.cfg = load_config()
        self.control_url = f"http://127.0.0.1:{self.cfg.get('controlPort', 19223)}"
        self.daemon_proc = None
        self.spawned_daemon = False
        self.closing = False
        self.last_status = {}
        self.permanent_installed = False

        self._setup_window()
        self._build_ui()
        self._refresh_install_status()
        self._ensure_daemon()
        self._schedule_poll()

    def _setup_window(self):
        self.root.title("反重力 (Antigravity) 外置汉化启动器")
        self.root.geometry("580x600")
        self.root.minsize(540, 540)
        self.root.configure(bg="#111216")
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)

    def _build_ui(self):
        bg = "#111216"
        card_bg = "#1a1c23"
        border = "#2a2d38"
        fg = "#f4f4f5"
        muted = "#9ca3af"
        accent = "#3b82f6"

        # Header
        header = tk.Frame(self.root, bg=bg)
        header.pack(fill="x", padx=20, pady=(18, 10))

        tk.Label(
            header,
            text="反重力外置汉化插件",
            font=("Microsoft YaHei UI", 16, "bold"),
            fg=fg,
            bg=bg,
        ).pack(side="left")

        tk.Label(
            header,
            text="非侵入式 · 实时热重载",
            font=("Microsoft YaHei UI", 9),
            fg="#60a5fa",
            bg="#172554",
            padx=8,
            pady=3,
        ).pack(side="right", pady=4)

        # Status Card
        card = tk.Frame(
            self.root,
            bg=card_bg,
            highlightbackground=border,
            highlightthickness=1,
            padx=16,
            pady=14,
        )
        card.pack(fill="x", padx=20, pady=(0, 12))

        status_row = tk.Frame(card, bg=card_bg)
        status_row.pack(fill="x")

        self.dot_canvas = tk.Canvas(
            status_row, width=14, height=14, bg=card_bg, highlightthickness=0
        )
        self.dot_canvas.pack(side="left", padx=(0, 8), pady=2)
        self.dot_id = self.dot_canvas.create_oval(2, 2, 12, 12, fill="#6b7280", outline="")

        self.status_title = tk.Label(
            status_row,
            text="正在初始化外置汉化服务...",
            font=("Microsoft YaHei UI", 11, "bold"),
            fg=fg,
            bg=card_bg,
        )
        self.status_title.pack(side="left")

        self.status_detail = tk.Label(
            card,
            text="调试端口: --  |  已连接窗口: 0  |  词典词条: --",
            font=("Microsoft YaHei UI", 9),
            fg=muted,
            bg=card_bg,
            anchor="w",
            justify="left",
        )
        self.status_detail.pack(fill="x", pady=(8, 0))

        # Primary Launch Button
        self.launch_btn = tk.Button(
            self.root,
            text="🚀 一键启动汉化版反重力",
            font=("Microsoft YaHei UI", 11, "bold"),
            fg="#ffffff",
            bg=accent,
            activebackground="#2563eb",
            activeforeground="#ffffff",
            relief="flat",
            cursor="hand2",
            pady=10,
            command=self._on_launch_click,
        )
        self.launch_btn.pack(fill="x", padx=20, pady=(0, 8))

        # Permanent Auto-Lifecycle Install Bar
        perm_card = tk.Frame(
            self.root,
            bg=card_bg,
            highlightbackground=border,
            highlightthickness=1,
            padx=12,
            pady=8,
        )
        perm_card.pack(fill="x", padx=20, pady=(0, 10))

        self.perm_label = tk.Label(
            perm_card,
            text="永久随行模式：检测中...（仅在打开反重力时运行，关闭即自动退出）",
            font=("Microsoft YaHei UI", 9),
            fg=muted,
            bg=card_bg,
            anchor="w",
        )
        self.perm_label.pack(side="left", fill="x", expand=True)

        self.perm_btn = tk.Button(
            perm_card,
            text="一键永久安装",
            font=("Microsoft YaHei UI", 9, "bold"),
            fg="#ffffff",
            bg="#059669",
            activebackground="#047857",
            activeforeground="#ffffff",
            relief="flat",
            cursor="hand2",
            padx=12,
            pady=4,
            command=self._on_perm_toggle_click,
        )
        self.perm_btn.pack(side="right", padx=(8, 0))

        # Close-to-Tray Bar
        tray_card = tk.Frame(
            self.root,
            bg=card_bg,
            highlightbackground=border,
            highlightthickness=1,
            padx=12,
            pady=8,
        )
        tray_card.pack(fill="x", padx=20, pady=(0, 10))

        self.tray_label = tk.Label(
            tray_card,
            text="点右上角 × 保留后台：已开启（仅留本体托盘图标，Win+Shift+A 呼出）",
            font=("Microsoft YaHei UI", 9),
            fg=muted,
            bg=card_bg,
            anchor="w",
        )
        self.tray_label.pack(side="left", fill="x", expand=True)

        self.tray_btn = tk.Button(
            tray_card,
            text="关闭该功能",
            font=("Microsoft YaHei UI", 9, "bold"),
            fg="#ffffff",
            bg="#374151",
            activebackground="#4b5563",
            activeforeground="#ffffff",
            relief="flat",
            cursor="hand2",
            padx=10,
            pady=4,
            command=self._on_close_to_tray_click,
        )
        self.tray_btn.pack(side="right", padx=(8, 0))

        # Secondary Action Grid (2x2)
        grid = tk.Frame(self.root, bg=bg)
        grid.pack(fill="x", padx=20, pady=(0, 12))
        grid.columnconfigure(0, weight=1, uniform="btn")
        grid.columnconfigure(1, weight=1, uniform="btn")

        def make_btn(parent, text, cmd):
            return tk.Button(
                parent,
                text=text,
                font=("Microsoft YaHei UI", 9),
                fg=fg,
                bg="#232631",
                activebackground="#2f3342",
                activeforeground="#ffffff",
                relief="flat",
                cursor="hand2",
                pady=8,
                command=cmd,
            )

        self.toggle_btn = make_btn(grid, "🌐 切换中 / EN", self._on_toggle_click)
        self.toggle_btn.grid(row=0, column=0, sticky="ew", padx=(0, 6), pady=(0, 8))

        self.reload_btn = make_btn(grid, "🔄 热重载词典", self._on_reload_click)
        self.reload_btn.grid(row=0, column=1, sticky="ew", padx=(6, 0), pady=(0, 8))

        self.edit_btn = make_btn(grid, "✏️ 编辑自定义词典", self._on_edit_custom_click)
        self.edit_btn.grid(row=1, column=0, sticky="ew", padx=(0, 6))

        self.collect_btn = make_btn(grid, "🔍 导出未汉化词条", self._on_collect_click)
        self.collect_btn.grid(row=1, column=1, sticky="ew", padx=(6, 0))

        # Logs Panel
        log_header = tk.Frame(self.root, bg=bg)
        log_header.pack(fill="x", padx=20, pady=(2, 4))
        tk.Label(
            log_header,
            text="实时运行日志",
            font=("Microsoft YaHei UI", 9, "bold"),
            fg=muted,
            bg=bg,
        ).pack(side="left")
        tk.Label(
            log_header,
            text="提示：不修改反重力任何本体文件，关闭本工具即停止外置注入",
            font=("Microsoft YaHei UI", 8),
            fg="#6b7280",
            bg=bg,
        ).pack(side="right")

        log_frame = tk.Frame(
            self.root,
            bg="#0b0c10",
            highlightbackground=border,
            highlightthickness=1,
        )
        log_frame.pack(fill="both", expand=True, padx=20, pady=(0, 16))

        self.log_text = tk.Text(
            log_frame,
            bg="#0b0c10",
            fg="#d1d5db",
            font=("Consolas", 9),
            relief="flat",
            state="disabled",
            wrap="word",
            padx=10,
            pady=8,
        )
        self.log_text.pack(fill="both", expand=True)

    def _api(self, method, path, payload=None, timeout=2.5):
        data = None
        headers = {}
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            self.control_url + path, data=data, headers=headers, method=method
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def _ensure_daemon(self):
        def worker():
            try:
                self._api("GET", "/api/status", timeout=0.8)
                return  # Already running
            except Exception:
                pass

            node_exe = find_node_exe()
            if not node_exe:
                self.root.after(
                    0,
                    lambda: messagebox.showerror(
                        "未找到 Node.js",
                        "请先安装 Node.js (v20+) 后再启动本工具。",
                    ),
                )
                return

            creation_flags = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
            self.daemon_proc = subprocess.Popen(
                [node_exe, DAEMON_SCRIPT, "--no-launch"],
                cwd=ROOT_DIR,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creation_flags,
            )
            self.spawned_daemon = True

        threading.Thread(target=worker, daemon=True).start()

    def _schedule_poll(self):
        if self.closing:
            return
        threading.Thread(target=self._poll_status, daemon=True).start()
        self.root.after(1200, self._schedule_poll)

    def _poll_status(self):
        try:
            data = self._api("GET", "/api/status", timeout=1.2)
            self.root.after(0, lambda d=data: self._render_status(d))
        except Exception:
            self.root.after(0, self._render_offline)

    def _render_offline(self):
        self.dot_canvas.itemconfig(self.dot_id, fill="#6b7280")
        self.status_title.config(text="正在启动后台汉化守护进程...")
        self.status_detail.config(text="请稍候，正在连接本地控制服务...")

    def _render_status(self, data):
        self.last_status = data
        attached = data.get("attachedCount", 0)
        enabled = data.get("enabled", True)
        running = data.get("antigravityRunning", False)
        reachable = data.get("debugPortReachable", False)
        port = data.get("debugPort", 19222)
        dstats = data.get("dictStats", {})

        if attached > 0:
            color = "#22c55e" if enabled else "#eab308"
            state_txt = (
                f"汉化已生效（已挂载 {attached} 个反重力窗口）"
                if enabled
                else f"已暂停汉化（当前显示英文 · 已挂载 {attached} 个窗口）"
            )
            self.launch_btn.config(text="✅ 反重力汉化运行中（点击重新检测）", bg="#16a34a")
        elif reachable:
            color = "#3b82f6"
            state_txt = "已检测到调试端口，等待反重力主界面加载..."
            self.launch_btn.config(text="⏳ 正在连接反重力界面...", bg="#2563eb")
        elif running:
            color = "#f59e0b"
            state_txt = "检测到反重力正在普通模式运行（未开启外置汉化端口）"
            self.launch_btn.config(text="🔄 重启反重力并开启汉化模式", bg="#d97706")
        else:
            color = "#6b7280"
            state_txt = "就绪：点击下方按钮启动汉化版反重力"
            self.launch_btn.config(text="🚀 一键启动汉化版反重力", bg="#3b82f6")

        self.dot_canvas.itemconfig(self.dot_id, fill=color)
        self.status_title.config(text=state_txt)
        self.status_detail.config(
            text=(
                f"调试端口: {port}  |  语言: {'简体中文' if enabled else 'English'}  |  "
                f"精准词条: {dstats.get('exactCount', 0)}  |  动态规则: {dstats.get('patternCount', 0)}"
            )
        )
        self.toggle_btn.config(
            text="🌐 切换为 English" if enabled else "🌐 切换为 简体中文"
        )

        close_to_tray = data.get("closeToTray", True)
        if close_to_tray:
            self.tray_label.config(
                text="点右上角 × 保留后台：已开启（仅留本体托盘图标，Win+Shift+A 呼出）",
                fg="#86efac",
            )
            self.tray_btn.config(text="关闭", bg="#374151", activebackground="#4b5563")
        else:
            self.tray_label.config(
                text="点右上角 × 保留后台：已关闭（点 × 直接退出反重力）",
                fg="#9ca3af",
            )
            self.tray_btn.config(text="开启", bg="#059669", activebackground="#047857")

        logs = "\n".join(data.get("logs", []))
        self.log_text.config(state="normal")
        current_text = self.log_text.get("1.0", "end-1c")
        if current_text != logs:
            self.log_text.delete("1.0", "end")
            self.log_text.insert("end", logs)
            self.log_text.see("end")
        self.log_text.config(state="disabled")

    def _on_launch_click(self):
        running = self.last_status.get("antigravityRunning", False)
        reachable = self.last_status.get("debugPortReachable", False)

        restart = False
        if running and not reachable:
            ok = messagebox.askyesno(
                "重启反重力以启用外置汉化",
                "检测到 Antigravity 当前正在普通模式下运行（未附带调试端口）。\n\n"
                "是否关闭当前反重力窗口，并以「外置汉化模式」重新启动？\n"
                "（请先确认已保存未提交的工作）",
            )
            if not ok:
                return
            restart = True

        def worker():
            try:
                res = self._api("POST", "/api/launch", {"restart": restart}, timeout=6)
                if not res.get("ok") and res.get("error"):
                    self.root.after(
                        0, lambda: messagebox.showerror("启动失败", res["error"])
                    )
            except Exception as e:
                self.root.after(
                    0, lambda: messagebox.showerror("请求失败", f"无法连接本地服务: {e}")
                )

        threading.Thread(target=worker, daemon=True).start()

    def _on_toggle_click(self):
        def worker():
            try:
                self._api("POST", "/api/toggle", {})
            except Exception:
                pass

        threading.Thread(target=worker, daemon=True).start()

    def _on_close_to_tray_click(self):
        def worker():
            try:
                self._api("POST", "/api/close-to-tray", {})
            except Exception:
                pass

        threading.Thread(target=worker, daemon=True).start()

    def _on_reload_click(self):
        def worker():
            try:
                res = self._api("POST", "/api/reload-dict", {})
                if res.get("ok"):
                    self.root.after(
                        0,
                        lambda: messagebox.showinfo(
                            "词典热重载成功",
                            f"已同步最新词典到 {res.get('updatedWindows', 0)} 个窗口！\n"
                            f"精准词条：{res.get('exactCount', 0)} 条\n"
                            f"动态规则：{res.get('patternCount', 0)} 条",
                        ),
                    )
            except Exception as e:
                self.root.after(0, lambda: messagebox.showerror("重载失败", str(e)))

        threading.Thread(target=worker, daemon=True).start()

    def _on_edit_custom_click(self):
        if os.path.exists(CUSTOM_DICT_PATH):
            os.startfile(CUSTOM_DICT_PATH)
        else:
            messagebox.showwarning("未找到文件", f"自定义词典不存在：\n{CUSTOM_DICT_PATH}")

    def _on_collect_click(self):
        if self.last_status.get("attachedCount", 0) == 0:
            messagebox.showinfo("尚未连接窗口", "请先启动汉化版反重力，等待连接成功后再扫描。")
            return

        def worker():
            try:
                res = self._api("POST", "/api/collect", {}, timeout=5)
                count = res.get("count", 0)
                self.root.after(
                    0,
                    lambda: self._after_collect(count),
                )
            except Exception as e:
                self.root.after(0, lambda: messagebox.showerror("扫描失败", str(e)))

        threading.Thread(target=worker, daemon=True).start()

    def _after_collect(self, count):
        if count == 0:
            messagebox.showinfo("扫描完成", "当前界面未发现可补充的未汉化短文本！")
            return
        if messagebox.askyesno(
            "扫描完成",
            f"共发现 {count} 条未汉化候选词条，已导出到：\n{UNTRANSLATED_PATH}\n\n"
            "是否立即打开查看？\n（填写中文后复制到 dict/custom.json 保存即可实时生效）",
        ):
            os.startfile(UNTRANSLATED_PATH)

    def _run_install_ps1(self, action):
        creation_flags = 0x08000000 if os.name == "nt" else 0
        proc = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                INSTALL_PS1,
                "-Action",
                action,
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=creation_flags,
        )
        return proc.returncode, proc.stdout.strip(), proc.stderr.strip()

    def _refresh_install_status(self):
        def worker():
            try:
                code, out, _ = self._run_install_ps1("Status")
                if code == 0 and out:
                    info = json.loads(out)
                    self.root.after(0, lambda i=info: self._render_install_status(i))
            except Exception:
                pass

        threading.Thread(target=worker, daemon=True).start()

    def _render_install_status(self, info):
        installed = bool(info.get("installed"))
        patched = info.get("patchedCount", 0)
        self.permanent_installed = installed
        if installed:
            self.perm_label.config(
                text=f"永久随行模式：已安装（已接管 {patched} 个快捷方式，随反重力开关自动启停）",
                fg="#4ade80",
            )
            self.perm_btn.config(text="卸载还原", bg="#4b5563", activebackground="#374151")
        else:
            self.perm_label.config(
                text="永久随行模式：未安装（安装后直接点桌面反重力即自动汉化，关软件即退）",
                fg="#9ca3af",
            )
            self.perm_btn.config(text="一键永久安装", bg="#059669", activebackground="#047857")

    def _on_perm_toggle_click(self):
        action = "Uninstall" if self.permanent_installed else "Install"
        if action == "Install":
            ok = messagebox.askyesno(
                "安装永久随行汉化",
                "将接管桌面与开始菜单中的 Antigravity 快捷方式（保留原图标，原始快捷方式会自动备份）：\n\n"
                "• 以后直接点原桌面 Antigravity 图标即可自动开启中文界面\n"
                "• 平时完全零后台常驻，仅在打开反重力时运行\n"
                "• 关闭反重力后汉化服务自动彻底退出\n"
                "• 随时可点击「卸载还原」一键恢复原状\n\n是否立即安装？",
            )
            if not ok:
                return
        else:
            ok = messagebox.askyesno(
                "卸载并还原快捷方式",
                "确定将桌面与开始菜单中的 Antigravity 快捷方式恢复为原始状态吗？",
            )
            if not ok:
                return

        def worker():
            code, out, err = self._run_install_ps1(action)
            self._refresh_install_status()
            if code == 0:
                msg = (
                    "永久随行汉化已安装完成！\n\n如果反重力当前已开着，关闭后重新从桌面打开即可生效。"
                    if action == "Install"
                    else "已无损还原所有 Antigravity 快捷方式。"
                )
                self.root.after(0, lambda: messagebox.showinfo("操作成功", msg))
            else:
                self.root.after(
                    0, lambda: messagebox.showerror("操作失败", err or out or "未知错误")
                )

        threading.Thread(target=worker, daemon=True).start()

    def _on_close(self):
        self.closing = True
        if self.spawned_daemon:
            try:
                self._api("POST", "/api/shutdown", {}, timeout=0.6)
            except Exception:
                if self.daemon_proc and self.daemon_proc.poll() is None:
                    self.daemon_proc.terminate()
        self.root.destroy()


def main():
    root = tk.Tk()
    AntigravityZhApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()
