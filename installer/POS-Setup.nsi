; POS Unified Windows Installer (NSIS)
; Produces release\POS-Setup.exe supporting Server, Biller Client, and Complete modes.
;
; Security: Installer is locked with password "Fenrora-POS-2026".
; PostgreSQL is NOT bundled - it must be installed separately.
; The installer collects the PostgreSQL password and configures the backend/.env + migrations.

!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

Name "POS Desktop Suite"
OutFile "..\release\POS-Setup.exe"
InstallDir "$PROGRAMFILES64\POS"
InstallDirRegKey HKLM "Software\POS" "InstallDir"
RequestExecutionLevel admin
BrandingText "POS Desktop Suite"

Var InstallMode ; "server" | "biller" | "complete"
Var PgPassword  ; PostgreSQL password entered during install

; Dialog controls
Var Dialog
Var Lbl
Var TxtPassword
Var TxtPgPassword
Var RbServer
Var RbBiller
Var RbComplete

; ============================================================
; Page: Installer password
; ============================================================
Function PasswordPageCreate
  !insertmacro MUI_HEADER_TEXT "Installer Lock" "Enter the installer password to continue."
  nsDialogs::Create 1018
  Pop $Dialog
  ${If} $Dialog == error
    MessageBox MB_OK|MB_ICONEXCLAMATION "Installer UI could not be created. Please contact support."
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 10u 100% 12u "Enter installer password:"
  Pop $Lbl

  ${NSD_CreatePassword} 0 28u 100% 12u ""
  Pop $TxtPassword

  ${NSD_CreateLabel} 0 50u 100% 24u "This installer is protected. Password is required before setup can continue."
  Pop $Lbl

  nsDialogs::Show
FunctionEnd

Function PasswordPageLeave
  ${NSD_GetText} $TxtPassword $0
  ${If} $0 != "Fenrora-POS-2026"
    MessageBox MB_OK|MB_ICONEXCLAMATION "Incorrect installer password."
    Abort
  ${EndIf}
FunctionEnd

; ============================================================
; Page: Installation mode
; ============================================================
Function ModePageCreate
  !insertmacro MUI_HEADER_TEXT "Installation Mode" "Select which components to install."
  nsDialogs::Create 1018
  Pop $Dialog
  ${If} $Dialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 12u "Select POS Installation Mode:"
  Pop $Lbl

  ${NSD_CreateRadioButton} 0 20u 100% 12u "Server (Admin + Biller + Backend + Services)"
  Pop $RbServer
  ${NSD_OnClick} $RbServer ModeRadioChanged

  ${NSD_CreateRadioButton} 0 36u 100% 12u "Biller Client (connects over LAN)"
  Pop $RbBiller
  ${NSD_OnClick} $RbBiller ModeRadioChanged

  ${NSD_CreateRadioButton} 0 52u 100% 12u "Complete (Single-PC shop: all components)"
  Pop $RbComplete
  ${NSD_OnClick} $RbComplete ModeRadioChanged

  ; default
  ${If} $InstallMode == "server"
    ${NSD_Check} $RbServer
  ${ElseIf} $InstallMode == "biller"
    ${NSD_Check} $RbBiller
  ${Else}
    StrCpy $InstallMode "complete"
    ${NSD_Check} $RbComplete
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function ModeRadioChanged
  Pop $0
  ${If} $0 == $RbServer
    StrCpy $InstallMode "server"
  ${ElseIf} $0 == $RbBiller
    StrCpy $InstallMode "biller"
  ${ElseIf} $0 == $RbComplete
    StrCpy $InstallMode "complete"
  ${EndIf}
FunctionEnd

Function ModePageLeave
  ${NSD_GetState} $RbServer $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $InstallMode "server"
  ${EndIf}
  ${NSD_GetState} $RbBiller $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $InstallMode "biller"
  ${EndIf}
  ${NSD_GetState} $RbComplete $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $InstallMode "complete"
  ${EndIf}
FunctionEnd

; ============================================================
; Page: PostgreSQL password (server/complete only)
; ============================================================
Function PgPasswordPageCreate
  ${If} $InstallMode == "biller"
    Abort ; skip this page for biller-only installs
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "PostgreSQL Configuration" "PostgreSQL is installed separately. Enter the postgres password."
  nsDialogs::Create 1018
  Pop $Dialog
  ${If} $Dialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "Enter the PostgreSQL 'postgres' superuser password. It will be saved to backend\.env and used to configure the database during installation."
  Pop $Lbl

  ${NSD_CreateLabel} 0 34u 100% 12u "Postgres password (leave blank to configure manually later):"
  Pop $Lbl

  ${NSD_CreatePassword} 0 48u 100% 12u "$PgPassword"
  Pop $TxtPgPassword

  nsDialogs::Show
FunctionEnd

Function PgPasswordPageLeave
  ${If} $InstallMode == "biller"
    Return
  ${EndIf}
  ${NSD_GetText} $TxtPgPassword $PgPassword
FunctionEnd

; ============================================================
; Pages
; ============================================================
Page custom PasswordPageCreate PasswordPageLeave
!insertmacro MUI_PAGE_WELCOME
Page custom ModePageCreate ModePageLeave
Page custom PgPasswordPageCreate PgPasswordPageLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

; ============================================================
; Install Section
; ============================================================
Section "Install"
  SetOutPath "$INSTDIR"
  WriteRegStr HKLM "Software\POS" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "Software\POS" "InstallMode" "$InstallMode"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; --- Biller Desktop (all modes) ---
  SetOutPath "$INSTDIR\biller-desktop"
  File /r "..\biller-desktop\build\pack-ui\win-unpacked\*.*"
  CreateShortCut "$DESKTOP\POS Biller.lnk" "$INSTDIR\biller-desktop\POS Biller.exe"
  CreateDirectory "$SMPROGRAMS\POS"
  CreateShortCut "$SMPROGRAMS\POS\POS Biller.lnk" "$INSTDIR\biller-desktop\POS Biller.exe"

  ${If} $InstallMode == "server"
  ${OrIf} $InstallMode == "complete"
    ; --- Admin Desktop ---
    SetOutPath "$INSTDIR\admin-desktop"
    File /r "..\admin-desktop\build\pack-ui\win-unpacked\*.*"
    CreateShortCut "$DESKTOP\POS Admin.lnk" "$INSTDIR\admin-desktop\POS Admin.exe"
    CreateShortCut "$SMPROGRAMS\POS\POS Admin.lnk" "$INSTDIR\admin-desktop\POS Admin.exe"

    ; --- FastAPI Backend ---
    SetOutPath "$INSTDIR\backend"
    File /r /x "logs" /x "setup_complete.json" /x ".env" "..\services\api\dist\pos-server\*.*"

    ; --- Scripts ---
    SetOutPath "$INSTDIR\scripts"
    File "..\services\backend-service\configure-firewall.ps1"
    File "..\services\backend-service\configure-install.ps1"
    File "..\services\backend-service\setup-database.ps1"
    File "..\services\backend-service\start-pos-services.ps1"
    File "..\services\backend-service\uninstall-services.ps1"
    File "..\services\backend-service\POSBackendService.xml"
    File "..\services\database-service\*.ps1"

    ; --- Shortcuts ---
    CreateShortCut "$DESKTOP\POS Start Services.lnk" "powershell.exe" '-ExecutionPolicy Bypass -File "$INSTDIR\scripts\start-pos-services.ps1" -BackendExe "$INSTDIR\backend\pos-server.exe"'
    CreateShortCut "$SMPROGRAMS\POS\POS Start Services.lnk" "powershell.exe" '-ExecutionPolicy Bypass -File "$INSTDIR\scripts\start-pos-services.ps1" -BackendExe "$INSTDIR\backend\pos-server.exe"'

    ; --- Configure Firewall (TCP 8000 + UDP discovery on all profiles) ---
    nsExec::ExecToLog 'powershell -ExecutionPolicy Bypass -File "$INSTDIR\scripts\configure-firewall.ps1" -Port 8000'

    ; --- Configure Database + Backend with the provided PostgreSQL password ---
    ${If} $PgPassword != ""
      nsExec::ExecToLog 'powershell -ExecutionPolicy Bypass -File "$INSTDIR\scripts\configure-install.ps1" -PgPassword "$PgPassword" -BackendExe "$INSTDIR\backend\pos-server.exe"'
    ${Else}
      DetailPrint "No PostgreSQL password provided. Run POS Start Services / setup-database after install."
    ${EndIf}
  ${EndIf}
SectionEnd

; ============================================================
; Uninstall Section
; ============================================================
Section "Uninstall"
  Delete "$DESKTOP\POS Biller.lnk"
  Delete "$DESKTOP\POS Admin.lnk"
  Delete "$DESKTOP\POS Start Services.lnk"
  RMDir /r "$SMPROGRAMS\POS"

  nsExec::ExecToLog 'powershell -ExecutionPolicy Bypass -File "$INSTDIR\scripts\uninstall-services.ps1"'

  RMDir /r "$INSTDIR\biller-desktop"
  RMDir /r "$INSTDIR\admin-desktop"
  RMDir /r "$INSTDIR\backend"
  RMDir /r "$INSTDIR\scripts"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKLM "Software\POS"
SectionEnd
