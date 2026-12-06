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

Function FindNodeExe()
    Dim envPath, parts, dirItem, cand, envKeys, envKey, baseDir
    envPath = sh.ExpandEnvironmentStrings("%PATH%")
    If envPath <> "" And envPath <> "%PATH%" Then
        parts = Split(envPath, ";")
        For Each dirItem In parts
            dirItem = Trim(Replace(dirItem, """", ""))
            If dirItem <> "" Then
                If Right(dirItem, 1) = "\" Then dirItem = Left(dirItem, Len(dirItem) - 1)
                cand = dirItem & "\node.exe"
                If fso.FileExists(cand) Then
                    FindNodeExe = cand
                    Exit Function
                End If
            End If
        Next
    End If

    envKeys = Array( _
        "%ProgramFiles%\nodejs\node.exe", _
        "%ProgramFiles(x86)%\nodejs\node.exe", _
        "%LOCALAPPDATA%\Programs\nodejs\node.exe", _
        "%NVM_SYMLINK%\node.exe" _
    )
    For Each envKey In envKeys
        cand = sh.ExpandEnvironmentStrings(envKey)
        If InStr(cand, "%") = 0 And fso.FileExists(cand) Then
            FindNodeExe = cand
            Exit Function
        End If
    Next

    FindNodeExe = "node.exe"
End Function

nodeExe = FindNodeExe()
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
