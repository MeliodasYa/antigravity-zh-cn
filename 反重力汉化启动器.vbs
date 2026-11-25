Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
guiScript = baseDir & "\src\gui.pyw"

' Prefer pythonw.exe so no black console window pops up
pythonw = ""
On Error Resume Next
If fso.FileExists("C:\Python314\pythonw.exe") Then
    pythonw = "C:\Python314\pythonw.exe"
Else
    pythonw = "pythonw.exe"
End If
On Error GoTo 0

sh.Run """" & pythonw & """ """ & guiScript & """", 0, False
