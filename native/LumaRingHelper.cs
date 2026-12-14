using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace LumaRingHelper
{
    internal static class Program
    {
        // Win32 Constants
        private const int WH_KEYBOARD_LL = 13;
        private const int WH_MOUSE_LL = 14;
        private const int WM_KEYDOWN = 0x0100;
        private const int WM_KEYUP = 0x0101;
        private const int WM_SYSKEYDOWN = 0x0104;
        private const int WM_SYSKEYUP = 0x0105;

        private const int WM_LBUTTONDOWN = 0x0201;
        private const int WM_LBUTTONUP = 0x0202;
        private const int WM_RBUTTONDOWN = 0x0204;
        private const int WM_RBUTTONUP = 0x0205;
        private const int WM_MBUTTONDOWN = 0x0207;
        private const int WM_MBUTTONUP = 0x0208;
        private const int WM_MOUSEWHEEL = 0x020A;
        private const int WM_MOUSEHWHEEL = 0x020E;
        private const int WM_XBUTTONDOWN = 0x020B;
        private const int WM_XBUTTONUP = 0x020C;

        private const int VK_LBUTTON = 0x01;
        private const int VK_LMENU = 0xA4;
        private const int VK_RMENU = 0xA5;
        private const int VK_LCONTROL = 0xA2;
        private const int VK_RCONTROL = 0xA3;
        private const int VK_ESCAPE = 0x1B;
        private const int VK_LWIN = 0x5B;
        private const int VK_TAB = 0x09;
        private const int VK_OEM_PERIOD = 0xBE;
        private const int VK_CONTROL = 0x11;
        private const int VK_V = 0x56;

        private const byte VK_MEDIA_NEXT_TRACK = 0xB0;
        private const byte VK_MEDIA_PREV_TRACK = 0xB1;
        private const byte VK_MEDIA_PLAY_PAUSE = 0xB3;
        private const byte VK_VOLUME_MUTE = 0xAD;

        private const uint ES_CONTINUOUS = 0x80000000;
        private const uint ES_DISPLAY_REQUIRED = 0x00000002;
        private const uint ES_SYSTEM_REQUIRED = 0x00000001;

        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_SHOWWINDOW = 0x0040;

        private const uint KEYEVENTF_KEYUP = 0x0002;
        private const int INPUT_KEYBOARD = 1;

        private static readonly IntPtr HWND_BROADCAST = new IntPtr(0xffff);
        private const uint WM_SETTINGCHANGE = 0x001A;
        private const uint SMTO_ABORTIFHUNG = 0x0002;

        // Delegates & Hooks
        private delegate IntPtr LowLevelProc(int nCode, IntPtr wParam, IntPtr lParam);
        private static LowLevelProc _kbProc;
        private static LowLevelProc _mouseProc;
        private static IntPtr _kbHook = IntPtr.Zero;
        private static IntPtr _mouseHook = IntPtr.Zero;

        // Threading & Sync
        private static readonly object _stdoutLock = new object();
        private static readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
        private static readonly BlockingCollection<Action> _staQueue = new BlockingCollection<Action>();
        private static Control _uiMarshaller;

        // Config & State
        private static volatile bool _dragAltEnabled = true;
        private static volatile bool _doubleAltEnabled = false;
        private static volatile bool _keepAwakeActive = false;

        // Alt tracking for Drag+Alt and Double-Tap Alt
        private static bool _altIsDown = false;
        private static bool _otherKeyPressedWithAlt = false;
        private static long _lastAltTapTicks = 0;

        // Clean Keyboard State
        private static volatile bool _cleanKbActive = false;
        private static volatile bool _cleanKbLockMouse = false;
        private static DateTime _cleanKbExpiresAt = DateTime.MinValue;
        private static bool _ctrlHoldDown = false;
        private static bool _altHoldDown = false;
        private static DateTime _ctrlAltHoldStart = DateTime.MinValue;
        private static readonly Queue<DateTime> _escPresses = new Queue<DateTime>();
        private static System.Windows.Forms.Timer _safetyTimer;

        // Focus mode tracking
        private static IntPtr _focusHwnd = IntPtr.Zero;
        private static volatile bool _focusTracking = false;
        private static System.Windows.Forms.Timer _focusTimer;

        [STAThread]
        private static void Main()
        {
            Console.InputEncoding = Encoding.UTF8;
            Console.OutputEncoding = Encoding.UTF8;

            Application.EnableVisualStyles();
            _uiMarshaller = new Control();
            var dummy = _uiMarshaller.Handle;

            // Start dedicated STA worker for Shell COM & non-blocking hook reactions
            var staThread = new Thread(StaWorkerLoop)
            {
                IsBackground = true
            };
            staThread.SetApartmentState(ApartmentState.STA);
            staThread.Start();

            // Install Low-Level Keyboard Hook
            _kbProc = KeyboardHookCallback;
            _mouseProc = MouseHookCallback;
            using (var curProcess = Process.GetCurrentProcess())
            using (var curModule = curProcess.MainModule)
            {
                IntPtr modHandle = GetModuleHandle(curModule.ModuleName);
                _kbHook = SetWindowsHookEx(WH_KEYBOARD_LL, _kbProc, modHandle, 0);
            }

            // Safety timer for Clean Keyboard auto-unlock & Ctrl+Alt hold unlock
            _safetyTimer = new System.Windows.Forms.Timer { Interval = 100 };
            _safetyTimer.Tick += (s, e) => CheckCleanKeyboardSafety();
            _safetyTimer.Start();

            // Focus window tracking timer
            _focusTimer = new System.Windows.Forms.Timer { Interval = 180 };
            _focusTimer.Tick += (s, e) => UpdateFocusZOrder();

            // Stdin reader thread
            var stdinThread = new Thread(StdinLoop) { IsBackground = true };
            stdinThread.Start();

            Emit(new { @event = "ready", pid = Process.GetCurrentProcess().Id });
            Application.Run();

            CleanupHooks();
        }

        private static void CleanupHooks()
        {
            if (_kbHook != IntPtr.Zero)
            {
                UnhookWindowsHookEx(_kbHook);
                _kbHook = IntPtr.Zero;
            }
            if (_mouseHook != IntPtr.Zero)
            {
                UnhookWindowsHookEx(_mouseHook);
                _mouseHook = IntPtr.Zero;
            }
            if (_keepAwakeActive)
            {
                SetThreadExecutionState(ES_CONTINUOUS);
            }
        }

        private static void StaWorkerLoop()
        {
            foreach (var action in _staQueue.GetConsumingEnumerable())
            {
                try
                {
                    action();
                }
                catch (Exception ex)
                {
                    Emit(new { @event = "error", message = ex.Message });
                }
            }
        }

        private static void StdinLoop()
        {
            try
            {
                string line;
                while ((line = Console.ReadLine()) != null)
                {
                    if (string.IsNullOrWhiteSpace(line)) continue;
                    try
                    {
                        var dict = _json.Deserialize<Dictionary<string, object>>(line);
                        if (dict != null)
                        {
                            HandleCommand(dict);
                        }
                    }
                    catch (Exception ex)
                    {
                        Emit(new { @event = "command_error", message = ex.Message });
                    }
                }
            }
            catch
            {
                // stdin closed
            }
            finally
            {
                try
                {
                    if (_uiMarshaller != null && !_uiMarshaller.IsDisposed)
                    {
                        _uiMarshaller.BeginInvoke(new Action(Application.ExitThread));
                    }
                }
                catch { }
            }
        }

        private static void HandleCommand(Dictionary<string, object> cmd)
        {
            string id = cmd.ContainsKey("id") && cmd["id"] != null ? cmd["id"].ToString() : "";
            string type = cmd.ContainsKey("type") && cmd["type"] != null ? cmd["type"].ToString() : "";

            switch (type)
            {
                case "ping":
                    Emit(new { id = id, ok = true });
                    break;

                case "set_config":
                    if (cmd.ContainsKey("dragAltEnabled")) _dragAltEnabled = Convert.ToBoolean(cmd["dragAltEnabled"]);
                    if (cmd.ContainsKey("doubleAltEnabled")) _doubleAltEnabled = Convert.ToBoolean(cmd["doubleAltEnabled"]);
                    Emit(new { id = id, ok = true });
                    break;

                case "get_explorer_selection":
                    _staQueue.Add(() =>
                    {
                        POINT pt;
                        GetCursorPos(out pt);
                        bool isExplorer;
                        var files = QueryActiveExplorerSelection(out isExplorer);
                        Emit(new
                        {
                            id = id,
                            files = files,
                            cursor = new { x = pt.X, y = pt.Y },
                            isExplorerForeground = isExplorer
                        });
                    });
                    break;

                case "set_keep_awake":
                    {
                        bool active = cmd.ContainsKey("active") && Convert.ToBoolean(cmd["active"]);
                        _keepAwakeActive = active;
                        if (active)
                        {
                            SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED);
                        }
                        else
                        {
                            SetThreadExecutionState(ES_CONTINUOUS);
                        }
                        SYSTEM_POWER_STATUS pwr;
                        GetSystemPowerStatus(out pwr);
                        int pct = pwr.BatteryLifePercent <= 100 ? (int)pwr.BatteryLifePercent : 100;
                        bool onAc = pwr.ACLineStatus == 1;
                        Emit(new { id = id, active = _keepAwakeActive, batteryPercent = pct, onAcPower = onAc });
                    }
                    break;

                case "get_power_status":
                    {
                        SYSTEM_POWER_STATUS pwr;
                        GetSystemPowerStatus(out pwr);
                        int pct = pwr.BatteryLifePercent <= 100 ? (int)pwr.BatteryLifePercent : 100;
                        bool onAc = pwr.ACLineStatus == 1;
                        Emit(new { id = id, active = _keepAwakeActive, batteryPercent = pct, onAcPower = onAc });
                    }
                    break;

                case "set_clean_keyboard":
                    {
                        bool active = cmd.ContainsKey("active") && Convert.ToBoolean(cmd["active"]);
                        int durationSec = cmd.ContainsKey("durationSec") ? Convert.ToInt32(cmd["durationSec"]) : 60;
                        bool lockMouse = cmd.ContainsKey("lockMouse") && Convert.ToBoolean(cmd["lockMouse"]);
                        _uiMarshaller.BeginInvoke(new Action(() =>
                        {
                            SetCleanKeyboardState(active, durationSec, lockMouse, "command");
                            Emit(new { id = id, active = _cleanKbActive, lockMouse = _cleanKbLockMouse });
                        }));
                    }
                    break;

                case "get_dark_mode":
                    {
                        bool isDark = IsWindowsDarkMode();
                        Emit(new { id = id, isDark = isDark });
                    }
                    break;

                case "toggle_dark_mode":
                    {
                        bool isDark = ToggleWindowsDarkMode();
                        Emit(new { id = id, isDark = isDark });
                    }
                    break;

                case "media_command":
                    {
                        string action = cmd.ContainsKey("action") && cmd["action"] != null ? cmd["action"].ToString() : "play_pause";
                        byte vk = VK_MEDIA_PLAY_PAUSE;
                        if (action == "next") vk = VK_MEDIA_NEXT_TRACK;
                        else if (action == "prev") vk = VK_MEDIA_PREV_TRACK;
                        else if (action == "mute") vk = VK_VOLUME_MUTE;
                        keybd_event(vk, 0, 0, UIntPtr.Zero);
                        keybd_event(vk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                        Emit(new { id = id, ok = true, action = action });
                    }
                    break;

                case "get_now_playing":
                    {
                        var info = QueryNowPlayingFromWindows();
                        Emit(new
                        {
                            id = id,
                            title = info.Item1,
                            artist = info.Item2,
                            source = info.Item3,
                            isPlaying = info.Item4
                        });
                    }
                    break;

                case "system_action":
                    {
                        string action = cmd.ContainsKey("action") && cmd["action"] != null ? cmd["action"].ToString() : "";
                        bool ok = true;
                        if (action == "lock_screen")
                        {
                            LockWorkStation();
                        }
                        else if (action == "task_view")
                        {
                            SendChord(VK_LWIN, VK_TAB);
                        }
                        else if (action == "emoji_picker")
                        {
                            SendChord(VK_LWIN, VK_OEM_PERIOD);
                        }
                        else if (action == "paste_keys")
                        {
                            SendChord(VK_CONTROL, VK_V);
                        }
                        else
                        {
                            ok = false;
                        }
                        Emit(new { id = id, ok = ok, action = action });
                    }
                    break;

                case "get_pixel_color":
                    {
                        var data = CaptureCursorPixelAndPatch();
                        Emit(new
                        {
                            id = id,
                            x = data.X,
                            y = data.Y,
                            r = data.R,
                            g = data.G,
                            b = data.B,
                            hex = data.Hex,
                            patchBase64 = data.PatchBase64
                        });
                    }
                    break;

                case "position_behind_foreground":
                    {
                        long hwndVal = cmd.ContainsKey("hwnd") && cmd["hwnd"] != null ? Convert.ToInt64(cmd["hwnd"]) : 0;
                        bool active = !cmd.ContainsKey("active") || Convert.ToBoolean(cmd["active"]);
                        _uiMarshaller.BeginInvoke(new Action(() =>
                        {
                            _focusHwnd = new IntPtr(hwndVal);
                            _focusTracking = active && _focusHwnd != IntPtr.Zero;
                            if (_focusTracking)
                            {
                                UpdateFocusZOrder();
                                _focusTimer.Start();
                            }
                            else
                            {
                                _focusTimer.Stop();
                            }
                            Emit(new { id = id, ok = true, active = _focusTracking });
                        }));
                    }
                    break;

                case "quit":
                    _uiMarshaller.BeginInvoke(new Action(Application.ExitThread));
                    break;

                default:
                    Emit(new { id = id, error = "Unknown command: " + type });
                    break;
            }
        }

        private static IntPtr KeyboardHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0)
            {
                int msg = wParam.ToInt32();
                int vkCode = Marshal.ReadInt32(lParam);
                bool isDown = (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN);
                bool isUp = (msg == WM_KEYUP || msg == WM_SYSKEYUP);

                if (_cleanKbActive)
                {
                    if (vkCode == VK_LCONTROL || vkCode == VK_RCONTROL)
                    {
                        _ctrlHoldDown = isDown ? true : (isUp ? false : _ctrlHoldDown);
                        UpdateCtrlAltStart();
                    }
                    else if (vkCode == VK_LMENU || vkCode == VK_RMENU)
                    {
                        _altHoldDown = isDown ? true : (isUp ? false : _altHoldDown);
                        UpdateCtrlAltStart();
                    }
                    else if (vkCode == VK_ESCAPE && isDown)
                    {
                        DateTime now = DateTime.UtcNow;
                        _escPresses.Enqueue(now);
                        while (_escPresses.Count > 0 && (now - _escPresses.Peek()).TotalSeconds > 2.5)
                        {
                            _escPresses.Dequeue();
                        }
                        if (_escPresses.Count >= 5)
                        {
                            _escPresses.Clear();
                            _uiMarshaller.BeginInvoke(new Action(() => SetCleanKeyboardState(false, 0, false, "escape_5x")));
                        }
                    }
                    return (IntPtr)1;
                }

                // Normal mode: detect Drag+Alt and Double-Tap Alt
                bool isAlt = (vkCode == VK_LMENU || vkCode == VK_RMENU);
                if (isAlt)
                {
                    if (isDown && !_altIsDown)
                    {
                        _altIsDown = true;
                        _otherKeyPressedWithAlt = false;

                        bool leftMouseDown = (GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0;
                        if (leftMouseDown && _dragAltEnabled)
                        {
                            _staQueue.Add(() =>
                            {
                                POINT pt;
                                GetCursorPos(out pt);
                                bool isExplorer;
                                var files = QueryActiveExplorerSelection(out isExplorer);
                                Emit(new { @event = "drag_alt", x = pt.X, y = pt.Y, files = files, isExplorerForeground = isExplorer });
                            });
                        }
                    }
                    else if (isUp && _altIsDown)
                    {
                        _altIsDown = false;
                        bool leftMouseDown = (GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0;
                        if (!_otherKeyPressedWithAlt && !leftMouseDown && _doubleAltEnabled)
                        {
                            long nowTicks = Environment.TickCount;
                            if (_lastAltTapTicks != 0 && (nowTicks - _lastAltTapTicks) <= 320)
                            {
                                _lastAltTapTicks = 0;
                                _staQueue.Add(() =>
                                {
                                    POINT pt;
                                    GetCursorPos(out pt);
                                    bool isExplorer;
                                    var files = QueryActiveExplorerSelection(out isExplorer);
                                    Emit(new { @event = "double_alt", x = pt.X, y = pt.Y, files = files, isExplorerForeground = isExplorer });
                                });
                            }
                            else
                            {
                                _lastAltTapTicks = nowTicks;
                            }
                        }
                        else
                        {
                            _lastAltTapTicks = 0;
                        }
                    }
                }
                else if (isDown && _altIsDown)
                {
                    _otherKeyPressedWithAlt = true;
                }
            }

            return CallNextHookEx(_kbHook, nCode, wParam, lParam);
        }

        private static IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0 && _cleanKbActive && _cleanKbLockMouse)
            {
                int msg = wParam.ToInt32();
                if (msg == WM_LBUTTONDOWN || msg == WM_LBUTTONUP ||
                    msg == WM_RBUTTONDOWN || msg == WM_RBUTTONUP ||
                    msg == WM_MBUTTONDOWN || msg == WM_MBUTTONUP ||
                    msg == WM_MOUSEWHEEL || msg == WM_MOUSEHWHEEL ||
                    msg == WM_XBUTTONDOWN || msg == WM_XBUTTONUP)
                {
                    return (IntPtr)1;
                }
            }
            return CallNextHookEx(_mouseHook, nCode, wParam, lParam);
        }

        private static void UpdateCtrlAltStart()
        {
            if (_ctrlHoldDown && _altHoldDown)
            {
                if (_ctrlAltHoldStart == DateTime.MinValue)
                {
                    _ctrlAltHoldStart = DateTime.UtcNow;
                }
            }
            else
            {
                _ctrlAltHoldStart = DateTime.MinValue;
            }
        }

        private static void CheckCleanKeyboardSafety()
        {
            if (!_cleanKbActive) return;

            if (DateTime.UtcNow >= _cleanKbExpiresAt)
            {
                SetCleanKeyboardState(false, 0, false, "timeout");
                return;
            }

            if (_ctrlHoldDown && _altHoldDown && _ctrlAltHoldStart != DateTime.MinValue)
            {
                if ((DateTime.UtcNow - _ctrlAltHoldStart).TotalMilliseconds >= 1400)
                {
                    SetCleanKeyboardState(false, 0, false, "ctrl_alt_hold");
                }
            }
        }

        private static void SetCleanKeyboardState(bool active, int durationSec, bool lockMouse, string reason)
        {
            if (active)
            {
                if (durationSec < 10) durationSec = 10;
                if (durationSec > 900) durationSec = 900; // hard 15-min max cap
                _cleanKbActive = true;
                _cleanKbLockMouse = lockMouse;
                _cleanKbExpiresAt = DateTime.UtcNow.AddSeconds(durationSec);
                _ctrlHoldDown = false;
                _altHoldDown = false;
                _ctrlAltHoldStart = DateTime.MinValue;
                _escPresses.Clear();

                if (lockMouse && _mouseHook == IntPtr.Zero)
                {
                    using (var curProcess = Process.GetCurrentProcess())
                    using (var curModule = curProcess.MainModule)
                    {
                        _mouseHook = SetWindowsHookEx(WH_MOUSE_LL, _mouseProc, GetModuleHandle(curModule.ModuleName), 0);
                    }
                }
            }
            else
            {
                bool wasActive = _cleanKbActive;
                _cleanKbActive = false;
                _cleanKbLockMouse = false;
                _ctrlHoldDown = false;
                _altHoldDown = false;
                _ctrlAltHoldStart = DateTime.MinValue;
                _escPresses.Clear();

                if (_mouseHook != IntPtr.Zero)
                {
                    UnhookWindowsHookEx(_mouseHook);
                    _mouseHook = IntPtr.Zero;
                }

                if (wasActive)
                {
                    Emit(new { @event = "clean_keyboard_unlocked", reason = reason });
                }
            }
        }

        private static List<string> QueryActiveExplorerSelection(out bool isExplorerForeground)
        {
            var result = new List<string>();
            isExplorerForeground = false;

            try
            {
                IntPtr fg = GetForegroundWindow();
                var sbClass = new StringBuilder(256);
                GetClassName(fg, sbClass, sbClass.Capacity);
                string cls = sbClass.ToString();

                bool isDesktop = (cls == "Progman" || cls == "WorkerW");
                bool isCabinet = (cls == "CabinetWClass" || cls == "ExploreWClass");
                isExplorerForeground = isDesktop || isCabinet;

                Type shellType = Type.GetTypeFromProgID("Shell.Application");
                if (shellType == null) return result;

                dynamic shell = Activator.CreateInstance(shellType);
                dynamic windows = shell.Windows();
                int count = windows.Count;

                // Try matching active Explorer window first
                if (isCabinet)
                {
                    for (int i = 0; i < count; i++)
                    {
                        try
                        {
                            dynamic win = windows.Item(i);
                            if (win == null) continue;
                            long hwnd = (long)win.HWND;
                            if (hwnd == fg.ToInt64())
                            {
                                dynamic items = win.Document.SelectedItems();
                                int itemCount = items.Count;
                                for (int j = 0; j < itemCount; j++)
                                {
                                    string p = items.Item(j).Path;
                                    if (!string.IsNullOrEmpty(p)) result.Add(p);
                                }
                                return result;
                            }
                        }
                        catch { }
                    }
                }

                // If Desktop is foreground, check ShellWindowSW desktop (FindWindowSW 8 = SWC_DESKTOP, 1 = SWFO_NEEDDISPATCH)
                if (isDesktop)
                {
                    try
                    {
                        object pvarLoc = new object();
                        object pvarLocRoot = new object();
                        int hwndOut = 0;
                        dynamic desktopWin = windows.FindWindowSW(ref pvarLoc, ref pvarLocRoot, 8, out hwndOut, 1);
                        if (desktopWin != null)
                        {
                            dynamic items = desktopWin.Document.SelectedItems();
                            int itemCount = items.Count;
                            for (int j = 0; j < itemCount; j++)
                            {
                                string p = items.Item(j).Path;
                                if (!string.IsNullOrEmpty(p)) result.Add(p);
                            }
                        }
                    }
                    catch { }
                }
            }
            catch { }

            return result;
        }

        private static bool IsWindowsDarkMode()
        {
            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", false))
                {
                    if (key != null)
                    {
                        object val = key.GetValue("AppsUseLightTheme");
                        if (val != null)
                        {
                            return Convert.ToInt32(val) == 0;
                        }
                    }
                }
            }
            catch { }
            return false;
        }

        private static bool ToggleWindowsDarkMode()
        {
            bool currentlyDark = IsWindowsDarkMode();
            int newLightVal = currentlyDark ? 1 : 0;
            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", true))
                {
                    if (key != null)
                    {
                        key.SetValue("AppsUseLightTheme", newLightVal, RegistryValueKind.DWord);
                        key.SetValue("SystemUsesLightTheme", newLightVal, RegistryValueKind.DWord);
                    }
                }
                IntPtr res;
                SendMessageTimeout(HWND_BROADCAST, WM_SETTINGCHANGE, IntPtr.Zero, "ImmersiveColorSet", SMTO_ABORTIFHUNG, 1000, out res);
            }
            catch { }
            return !currentlyDark;
        }

        private static Tuple<string, string, string, bool> QueryNowPlayingFromWindows()
        {
            string[] targetProcs = new[] { "Spotify", "AppleMusic", "Music.UI", "Microsoft.Media.Player", "vlc", "PotPlayerMini64", "foobar2000" };
            try
            {
                foreach (var procName in targetProcs)
                {
                    var procs = Process.GetProcessesByName(procName);
                    foreach (var p in procs)
                    {
                        string title = p.MainWindowTitle;
                        if (string.IsNullOrWhiteSpace(title)) continue;

                        if (procName == "Spotify")
                        {
                            if (title == "Spotify" || title == "Spotify Free" || title == "Spotify Premium")
                            {
                                return Tuple.Create("Spotify Paused", "Spotify", "Spotify", false);
                            }
                            int sep = title.IndexOf(" - ");
                            if (sep > 0)
                            {
                                string artist = title.Substring(0, sep).Trim();
                                string track = title.Substring(sep + 3).Trim();
                                return Tuple.Create(track, artist, "Spotify", true);
                            }
                            return Tuple.Create(title, "Spotify", "Spotify", true);
                        }

                        if (title != procName && title.Length > 2)
                        {
                            return Tuple.Create(title, procName, procName, true);
                        }
                    }
                }
            }
            catch { }
            return Tuple.Create("No Media Playing", "Play music in Spotify or Media Player", "System", false);
        }

        private struct PixelSample
        {
            public int X, Y, R, G, B;
            public string Hex;
            public string PatchBase64;
        }

        private static PixelSample CaptureCursorPixelAndPatch()
        {
            POINT pt;
            GetCursorPos(out pt);
            const int size = 11;
            const int half = 5;

            using (var bmp = new Bitmap(size, size, PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(bmp))
                {
                    g.CopyFromScreen(pt.X - half, pt.Y - half, 0, 0, new Size(size, size), CopyPixelOperation.SourceCopy);
                }
                Color center = bmp.GetPixel(half, half);
                string hex = string.Format("#{0:X2}{1:X2}{2:X2}", center.R, center.G, center.B);

                string b64;
                using (var ms = new MemoryStream())
                {
                    bmp.Save(ms, ImageFormat.Png);
                    b64 = Convert.ToBase64String(ms.ToArray());
                }

                return new PixelSample
                {
                    X = pt.X,
                    Y = pt.Y,
                    R = center.R,
                    G = center.G,
                    B = center.B,
                    Hex = hex,
                    PatchBase64 = b64
                };
            }
        }

        private static void UpdateFocusZOrder()
        {
            if (!_focusTracking || _focusHwnd == IntPtr.Zero) return;
            IntPtr fg = GetForegroundWindow();
            if (fg == IntPtr.Zero || fg == _focusHwnd) return;
            SetWindowPos(_focusHwnd, fg, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }

        private static void SendChord(ushort modVk, ushort keyVk)
        {
            var inputs = new INPUT[4];
            inputs[0] = MakeKeyInput(modVk, false);
            inputs[1] = MakeKeyInput(keyVk, false);
            inputs[2] = MakeKeyInput(keyVk, true);
            inputs[3] = MakeKeyInput(modVk, true);
            SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT)));
        }

        private static INPUT MakeKeyInput(ushort vk, bool keyUp)
        {
            return new INPUT
            {
                type = INPUT_KEYBOARD,
                U = new InputUnion
                {
                    ki = new KEYBDINPUT
                    {
                        wVk = vk,
                        wScan = 0,
                        dwFlags = keyUp ? KEYEVENTF_KEYUP : 0,
                        time = 0,
                        dwExtraInfo = IntPtr.Zero
                    }
                }
            };
        }

        private static void Emit(object payload)
        {
            string s = _json.Serialize(payload);
            lock (_stdoutLock)
            {
                Console.WriteLine(s);
                Console.Out.Flush();
            }
        }

        // P/Invoke Signatures
        [StructLayout(LayoutKind.Sequential)]
        private struct POINT { public int X; public int Y; }

        [StructLayout(LayoutKind.Sequential)]
        private struct SYSTEM_POWER_STATUS
        {
            public byte ACLineStatus;
            public byte BatteryFlag;
            public byte BatteryLifePercent;
            public byte SystemStatusFlag;
            public int BatteryLifeTime;
            public int BatteryFullLifeTime;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct INPUT
        {
            public int type;
            public InputUnion U;
        }

        [StructLayout(LayoutKind.Explicit)]
        private struct InputUnion
        {
            [FieldOffset(0)] public MOUSEINPUT mi;
            [FieldOffset(0)] public KEYBDINPUT ki;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MOUSEINPUT
        {
            public int dx, dy;
            public uint mouseData, dwFlags, time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KEYBDINPUT
        {
            public ushort wVk, wScan;
            public uint dwFlags, time;
            public IntPtr dwExtraInfo;
        }

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll")]
        private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("user32.dll")]
        private static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        private static extern bool GetCursorPos(out POINT lpPoint);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

        [DllImport("user32.dll")]
        private static extern bool LockWorkStation();

        [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
        private static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

        [DllImport("kernel32.dll")]
        private static extern uint SetThreadExecutionState(uint esFlags);

        [DllImport("kernel32.dll")]
        private static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS lpSystemPowerStatus);
    }
}
