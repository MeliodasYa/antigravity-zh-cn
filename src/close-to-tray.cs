using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace AntigravityCloseToTray
{
    static class Program
    {
        private const string TargetProcessName = "Antigravity";
        private const string MutexName = @"Local\AntigravityZhCloseToTray_SingleInstance";

        [STAThread]
        static void Main(string[] args)
        {
            // Enable Per-Monitor DPI awareness so cursor and window bounds match physical pixels
            try
            {
                NativeMethods.SetProcessDpiAwarenessContext(new IntPtr(-4)); // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
            }
            catch
            {
                try { NativeMethods.SetProcessDPIAware(); } catch { }
            }

            int parentPid = 0;
            for (int i = 0; i < args.Length - 1; i++)
            {
                if (string.Equals(args[i], "--parent-pid", StringComparison.OrdinalIgnoreCase))
                {
                    int.TryParse(args[i + 1], out parentPid);
                    break;
                }
            }

            bool createdNew;
            using (var mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew)
                {
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new CloseToTrayContext(parentPid));
            }
        }

        private class CloseToTrayContext : ApplicationContext
        {
            private readonly int _parentPid;
            private readonly HotkeyMessageWindow _hotkeyWindow;
            private readonly HashSet<IntPtr> _hiddenWindows = new HashSet<IntPtr>();
            private readonly System.Windows.Forms.Timer _parentWatchTimer;

            private IntPtr _mouseHookId = IntPtr.Zero;
            private IntPtr _keyboardHookId = IntPtr.Zero;
            private NativeMethods.LowLevelHookProc _mouseProc;
            private NativeMethods.LowLevelHookProc _keyboardProc;

            private bool _swallowNextLButtonUp = false;
            private long _swallowUntilTick = 0;

            private const int HOTKEY_ID = 0x51A0;
            private const uint MOD_SHIFT = 0x0004;
            private const uint MOD_WIN = 0x0008;
            private const uint MOD_NOREPEAT = 0x4000;
            private const uint VK_A = 0x41;

            public CloseToTrayContext(int parentPid)
            {
                _parentPid = parentPid;

                _hotkeyWindow = new HotkeyMessageWindow(() => ToggleAntigravity());
                NativeMethods.RegisterHotKey(
                    _hotkeyWindow.Handle,
                    HOTKEY_ID,
                    MOD_WIN | MOD_SHIFT | MOD_NOREPEAT,
                    VK_A);

                InstallHooks();

                if (_parentPid > 0)
                {
                    _parentWatchTimer = new System.Windows.Forms.Timer { Interval = 2000 };
                    _parentWatchTimer.Tick += (s, e) =>
                    {
                        if (!IsProcessAlive(_parentPid))
                        {
                            ShutdownCleanly();
                        }
                    };
                    _parentWatchTimer.Start();
                }

                Application.ApplicationExit += (s, e) => CleanupResources();
            }

            private static bool IsProcessAlive(int pid)
            {
                try
                {
                    using (var proc = Process.GetProcessById(pid))
                    {
                        return !proc.HasExited;
                    }
                }
                catch
                {
                    return false;
                }
            }

            private void InstallHooks()
            {
                _mouseProc = MouseHookCallback;
                _keyboardProc = KeyboardHookCallback;

                using (var curProcess = Process.GetCurrentProcess())
                using (var curModule = curProcess.MainModule)
                {
                    IntPtr hMod = NativeMethods.GetModuleHandle(curModule.ModuleName);
                    _mouseHookId = NativeMethods.SetWindowsHookEx(NativeMethods.WH_MOUSE_LL, _mouseProc, hMod, 0);
                    _keyboardHookId = NativeMethods.SetWindowsHookEx(NativeMethods.WH_KEYBOARD_LL, _keyboardProc, hMod, 0);
                }
            }

            private void UninstallHooks()
            {
                if (_mouseHookId != IntPtr.Zero)
                {
                    NativeMethods.UnhookWindowsHookEx(_mouseHookId);
                    _mouseHookId = IntPtr.Zero;
                }
                if (_keyboardHookId != IntPtr.Zero)
                {
                    NativeMethods.UnhookWindowsHookEx(_keyboardHookId);
                    _keyboardHookId = IntPtr.Zero;
                }
            }

            private IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
            {
                if (nCode >= 0)
                {
                    int msg = wParam.ToInt32();
                    if (msg == NativeMethods.WM_LBUTTONUP && _swallowNextLButtonUp)
                    {
                        _swallowNextLButtonUp = false;
                        if (Environment.TickCount <= _swallowUntilTick)
                        {
                            return (IntPtr)1;
                        }
                    }
                    else if (msg == NativeMethods.WM_LBUTTONDOWN)
                    {
                        var hookStruct = (NativeMethods.MSLLHOOKSTRUCT)Marshal.PtrToStructure(
                            lParam, typeof(NativeMethods.MSLLHOOKSTRUCT));
                        IntPtr targetWnd;
                        if (IsPointOnAntigravityCloseButton(hookStruct.pt, out targetWnd))
                        {
                            _swallowNextLButtonUp = true;
                            _swallowUntilTick = Environment.TickCount + 1500;
                            IntPtr hwndToHide = targetWnd;
                            _hotkeyWindow.BeginInvoke((Action)(() => HideWindow(hwndToHide)));
                            return (IntPtr)1;
                        }
                    }
                }
                return NativeMethods.CallNextHookEx(_mouseHookId, nCode, wParam, lParam);
            }

            private IntPtr KeyboardHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
            {
                if (nCode >= 0)
                {
                    int msg = wParam.ToInt32();
                    if (msg == NativeMethods.WM_SYSKEYDOWN || msg == NativeMethods.WM_KEYDOWN)
                    {
                        var kb = (NativeMethods.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(
                            lParam, typeof(NativeMethods.KBDLLHOOKSTRUCT));
                        bool altDown = (kb.flags & 0x20) != 0 ||
                                       (NativeMethods.GetAsyncKeyState(NativeMethods.VK_MENU) & 0x8000) != 0;
                        if (kb.vkCode == NativeMethods.VK_F4 && altDown)
                        {
                            IntPtr fg = NativeMethods.GetForegroundWindow();
                            if (IsAntigravityMainWindow(fg))
                            {
                                IntPtr hwndToHide = fg;
                                _hotkeyWindow.BeginInvoke((Action)(() => HideWindow(hwndToHide)));
                                return (IntPtr)1;
                            }
                        }
                    }
                }
                return NativeMethods.CallNextHookEx(_keyboardHookId, nCode, wParam, lParam);
            }

            private bool IsPointOnAntigravityCloseButton(NativeMethods.POINT pt, out IntPtr rootWnd)
            {
                rootWnd = IntPtr.Zero;
                IntPtr hUnder = NativeMethods.WindowFromPoint(pt);
                if (hUnder == IntPtr.Zero) return false;

                IntPtr root = NativeMethods.GetAncestor(hUnder, NativeMethods.GA_ROOT);
                if (root == IntPtr.Zero) root = hUnder;

                if (!IsAntigravityMainWindow(root)) return false;

                NativeMethods.RECT rect;
                if (!GetVisibleWindowRect(root, out rect)) return false;

                if ((rect.Right - rect.Left) < 300 || (rect.Bottom - rect.Top) < 200)
                    return false;

                uint dpi = 96;
                try { dpi = NativeMethods.GetDpiForWindow(root); } catch { }
                if (dpi == 0) dpi = 96;
                double scale = dpi / 96.0;

                // Standard Windows 10/11 Electron titleBarOverlay close button: ~46px wide x ~38px tall at top-right
                int btnWidth = (int)Math.Round(46.0 * scale);
                int btnHeight = (int)Math.Round(38.0 * scale);

                bool isMaximized = NativeMethods.IsZoomed(root);
                int padRight = isMaximized ? 10 : 2;
                int padTop = isMaximized ? 10 : 2;

                if (pt.X >= rect.Right - btnWidth && pt.X <= rect.Right + padRight &&
                    pt.Y >= rect.Top - padTop && pt.Y <= rect.Top + btnHeight)
                {
                    rootWnd = root;
                    return true;
                }

                return false;
            }

            private static bool GetVisibleWindowRect(IntPtr hwnd, out NativeMethods.RECT rect)
            {
                rect = new NativeMethods.RECT();
                try
                {
                    int hr = NativeMethods.DwmGetWindowAttribute(
                        hwnd,
                        NativeMethods.DWMWA_EXTENDED_FRAME_BOUNDS,
                        out rect,
                        Marshal.SizeOf(typeof(NativeMethods.RECT)));
                    if (hr == 0 && (rect.Right - rect.Left) > 0 && (rect.Bottom - rect.Top) > 0)
                    {
                        return true;
                    }
                }
                catch { }
                return NativeMethods.GetWindowRect(hwnd, out rect);
            }

            private static bool IsAntigravityMainWindow(IntPtr hwnd)
            {
                if (hwnd == IntPtr.Zero || !NativeMethods.IsWindow(hwnd)) return false;

                uint pid;
                NativeMethods.GetWindowThreadProcessId(hwnd, out pid);
                if (pid == 0) return false;

                try
                {
                    using (var proc = Process.GetProcessById((int)pid))
                    {
                        if (!string.Equals(proc.ProcessName, TargetProcessName, StringComparison.OrdinalIgnoreCase))
                            return false;
                    }
                }
                catch
                {
                    return false;
                }

                var sb = new StringBuilder(256);
                NativeMethods.GetClassName(hwnd, sb, sb.Capacity);
                string cls = sb.ToString();
                if (!cls.StartsWith("Chrome_WidgetWin_", StringComparison.OrdinalIgnoreCase))
                    return false;

                int exStyle = NativeMethods.GetWindowLong(hwnd, NativeMethods.GWL_EXSTYLE);
                if ((exStyle & NativeMethods.WS_EX_TOOLWINDOW) != 0)
                    return false;

                return true;
            }

            private List<IntPtr> FindVisibleAntigravityWindows()
            {
                var list = new List<IntPtr>();
                NativeMethods.EnumWindows((hwnd, lParam) =>
                {
                    if (NativeMethods.IsWindowVisible(hwnd) && IsAntigravityMainWindow(hwnd))
                    {
                        NativeMethods.RECT r;
                        if (NativeMethods.GetWindowRect(hwnd, out r) && (r.Right - r.Left) > 100 && (r.Bottom - r.Top) > 100)
                        {
                            list.Add(hwnd);
                        }
                    }
                    return true;
                }, IntPtr.Zero);
                return list;
            }

            private void HideWindow(IntPtr hwnd)
            {
                if (hwnd == IntPtr.Zero || !NativeMethods.IsWindow(hwnd)) return;
                NativeMethods.ShowWindow(hwnd, NativeMethods.SW_HIDE);
                _hiddenWindows.Add(hwnd);
            }

            private void ShowHiddenWindows()
            {
                var valid = new List<IntPtr>();
                foreach (var hwnd in _hiddenWindows)
                {
                    if (NativeMethods.IsWindow(hwnd))
                    {
                        valid.Add(hwnd);
                    }
                }
                _hiddenWindows.Clear();

                foreach (var hwnd in valid)
                {
                    NativeMethods.ShowWindow(hwnd, NativeMethods.SW_SHOW);
                    if (NativeMethods.IsIconic(hwnd))
                    {
                        NativeMethods.ShowWindow(hwnd, NativeMethods.SW_RESTORE);
                    }
                    NativeMethods.SetForegroundWindow(hwnd);
                }
            }

            private void ToggleAntigravity()
            {
                _hiddenWindows.RemoveWhere(h => !NativeMethods.IsWindow(h) || NativeMethods.IsWindowVisible(h));

                if (_hiddenWindows.Count > 0)
                {
                    ShowHiddenWindows();
                    return;
                }

                var visible = FindVisibleAntigravityWindows();
                if (visible.Count > 0)
                {
                    foreach (var hwnd in visible)
                    {
                        HideWindow(hwnd);
                    }
                }
            }

            private void CleanupResources()
            {
                if (_parentWatchTimer != null)
                {
                    _parentWatchTimer.Stop();
                    _parentWatchTimer.Dispose();
                }
                UninstallHooks();
                if (_hotkeyWindow != null && _hotkeyWindow.Handle != IntPtr.Zero)
                {
                    NativeMethods.UnregisterHotKey(_hotkeyWindow.Handle, HOTKEY_ID);
                }
            }

            private void ShutdownCleanly()
            {
                ShowHiddenWindows();
                CleanupResources();
                if (_hotkeyWindow != null)
                {
                    _hotkeyWindow.DestroyHandle();
                }
                ExitThread();
            }
        }

        private class HotkeyMessageWindow : NativeWindow
        {
            private readonly Action _onHotkey;
            private readonly Control _invoker;

            public HotkeyMessageWindow(Action onHotkey)
            {
                _onHotkey = onHotkey;
                _invoker = new Control();
                var _ = _invoker.Handle;
                CreateHandle(new CreateParams());
            }

            public void BeginInvoke(Action action)
            {
                if (_invoker.IsHandleCreated)
                {
                    _invoker.BeginInvoke(action);
                }
            }

            protected override void WndProc(ref Message m)
            {
                if (m.Msg == NativeMethods.WM_HOTKEY)
                {
                    _onHotkey();
                }
                base.WndProc(ref m);
            }
        }
    }

    static class NativeMethods
    {
        public const int WH_KEYBOARD_LL = 13;
        public const int WH_MOUSE_LL = 14;
        public const int WM_LBUTTONDOWN = 0x0201;
        public const int WM_LBUTTONUP = 0x0202;
        public const int WM_KEYDOWN = 0x0100;
        public const int WM_SYSKEYDOWN = 0x0104;
        public const int WM_HOTKEY = 0x0312;

        public const int VK_MENU = 0x12;
        public const int VK_F4 = 0x73;

        public const int SW_HIDE = 0;
        public const int SW_SHOW = 5;
        public const int SW_RESTORE = 9;

        public const uint GA_ROOT = 2;
        public const int GWL_EXSTYLE = -20;
        public const int WS_EX_TOOLWINDOW = 0x00000080;
        public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;

        public delegate IntPtr LowLevelHookProc(int nCode, IntPtr wParam, IntPtr lParam);
        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [StructLayout(LayoutKind.Sequential)]
        public struct POINT
        {
            public int X;
            public int Y;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct MSLLHOOKSTRUCT
        {
            public POINT pt;
            public uint mouseData;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct KBDLLHOOKSTRUCT
        {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetProcessDpiAwarenessContext(IntPtr value);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        public static extern uint GetDpiForWindow(IntPtr hwnd);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern IntPtr SetWindowsHookEx(int idHook, LowLevelHookProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll")]
        public static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("user32.dll")]
        public static extern IntPtr WindowFromPoint(POINT Point);

        [DllImport("user32.dll")]
        public static extern IntPtr GetAncestor(IntPtr hwnd, uint gaFlags);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        public static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsZoomed(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("dwmapi.dll")]
        public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll")]
        public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool UnregisterHotKey(IntPtr hWnd, int id);
    }
}
