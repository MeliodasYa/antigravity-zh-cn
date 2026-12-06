Option Explicit

Dim fso, sh, baseDir, guiScript, pythonw
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
guiScript = baseDir & "\src\gui.pyw"

Function FindPythonwExe()
    Dim envPath, parts, dirItem, cand, pyRoots, rootEnv, rootPath, folder, subFolder
    envPath = sh.ExpandEnvironmentStrings("%PATH%")
    If envPath <> "" And envPath <> "%PATH%" Then
        parts = Split(envPath, ";")
        For Each dirItem In parts
            dirItem = Trim(Replace(dirItem, """", ""))
            If dirItem <> "" And InStr(1, dirItem, "\WindowsApps", 1) = 0 Then
                If Right(dirItem, 1) = "\" Then dirItem = Left(dirItem, Len(dirItem) - 1)
                cand = dirItem & "\pythonw.exe"
                If fso.FileExists(cand) Then
                    FindPythonwExe = cand
                    Exit Function
                End If
            End If
        Next
    End If

    pyRoots = Array("%LOCALAPPDATA%\Programs\Python", "%ProgramFiles%")
    For Each rootEnv In pyRoots
        rootPath = sh.ExpandEnvironmentStrings(rootEnv)
        If InStr(rootPath, "%") = 0 And fso.FolderExists(rootPath) Then
            Set folder = fso.GetFolder(rootPath)
            For Each subFolder In folder.SubFolders
                If LCase(Left(subFolder.Name, 6)) = "python" Then
                    cand = subFolder.Path & "\pythonw.exe"
                    If fso.FileExists(cand) Then
                        FindPythonwExe = cand
                        Exit Function
                    End If
                End If
            Next
        End If
    Next

    FindPythonwExe = "pythonw.exe"
End Function

' Prefer pythonw.exe so no black console window pops up
pythonw = FindPythonwExe()
sh.Run """" & pythonw & """ """ & guiScript & """", 0, False
