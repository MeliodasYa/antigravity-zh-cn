' Silent auto-launcher for Antigravity Chinese Localization
' Runs with zero console window, launches Antigravity with localization attached,
' and automatically exits as soon as Antigravity is closed.
Option Explicit

Dim fso, sh, scriptDir, rootDir, daemonScript, nodeExe, cmd, i, arg
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
rootDir = fso.GetParentFolderName(scriptDir)
daemonScript = scriptDir & "\daemon.mjs"

nodeExe = ""
If fso.FileExists("D:\Program Files\nodejs\node.exe") Then
    nodeExe = "D:\Program Files\nodejs\node.exe"
ElseIf fso.FileExists("C:\Program Files\nodejs\node.exe") Then
    nodeExe = "C:\Program Files\nodejs\node.exe"
ElseIf fso.FileExists("C:\Program Files (x86)\nodejs\node.exe") Then
    nodeExe = "C:\Program Files (x86)\nodejs\node.exe"
Else
    nodeExe = "node.exe"
End If

cmd = """" & nodeExe & """ """ & daemonScript & """ --launch --exit-with-app"

If WScript.Arguments.Count > 0 Then
    cmd = cmd & " --"
    For i = 0 To WScript.Arguments.Count - 1
        arg = WScript.Arguments(i)
        arg = Replace(arg, """", "\""")
        cmd = cmd & " """ & arg & """"
    Next
End If

sh.CurrentDirectory = rootDir
sh.Run cmd, 0, False
