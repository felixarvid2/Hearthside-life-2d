Target amd64-unicode
Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define PRODUCT "Hearthside Life"
!define HERE "Software\Microsoft\Windows\CurrentVersion\Uninstall\HearthsideLifePixel"
Name "${PRODUCT} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Hearthside Life"
InstallDirRegKey HKCU "${HERE}" "InstallLocation"
Icon "game.ico"
UninstallIcon "game.ico"
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Hearthside Life"
VIAddVersionKey "FileDescription" "Hearthside Life Pixel Edition"
VIAddVersionKey "LegalCopyright" "Hearthside Life"
VIAddVersionKey "FileVersion" "${VERSION}"

DirText "Install Hearthside Life for your Windows account. The game runs offline in your browser. Export a save from the household book before moving to another computer."
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section
    SetShellVarContext current
    SetOutPath "$INSTDIR"
    File "Hearthside-Life.html"
    File "game.ico"
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    WriteRegStr HKCU "${HERE}" "DisplayName" "Hearthside Life"
    WriteRegStr HKCU "${HERE}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${HERE}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${HERE}" "DisplayIcon" "$INSTDIR\game.ico"
    WriteRegStr HKCU "${HERE}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "${HERE}" "NoModify" 1
    WriteRegDWORD HKCU "${HERE}" "NoRepair" 1
    ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
    IfFileExists "$0" 0 default_browser
    CreateShortcut "$SMPROGRAMS\Hearthside Life.lnk" "$0" '--app="file:///$INSTDIR\Hearthside-Life.html"' "$INSTDIR\game.ico"
    CreateShortcut "$DESKTOP\Hearthside Life.lnk" "$0" '--app="file:///$INSTDIR\Hearthside-Life.html"' "$INSTDIR\game.ico"
    Goto done
default_browser:
    CreateShortcut "$SMPROGRAMS\Hearthside Life.lnk" "$INSTDIR\Hearthside-Life.html" "" "$INSTDIR\game.ico"
    CreateShortcut "$DESKTOP\Hearthside Life.lnk" "$INSTDIR\Hearthside-Life.html" "" "$INSTDIR\game.ico"
done:
SectionEnd

Section "Uninstall"
    SetShellVarContext current
    Delete "$SMPROGRAMS\Hearthside Life.lnk"
    Delete "$DESKTOP\Hearthside Life.lnk"
    Delete "$INSTDIR\Hearthside-Life.html"
    Delete "$INSTDIR\game.ico"
    Delete "$INSTDIR\Uninstall.exe"
    RMDir "$INSTDIR"
    DeleteRegKey HKCU "${HERE}"
SectionEnd
