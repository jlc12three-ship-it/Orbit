!include "FileFunc.nsh"

!ifndef BUILD_UNINSTALLER
  Var OrbitOldTemp
  Var OrbitOldTmp
  Var OrbitUpdateTemp
!endif

!macro customInit
  # Earlier Orbit uninstallers use Rename to stage installed files under
  # their plugin temp directory. Windows cannot rename across volumes.
  ${If} ${isUpdated}
    ${GetRoot} "$INSTDIR" $R0
    ${GetRoot} "$TEMP" $R1
    ${If} $R0 != $R1
      ${GetParent} "$INSTDIR" $R1
      ClearErrors
      GetTempFileName $R2 "$R1"
      ${IfNot} ${Errors}
        Delete "$R2"
        ClearErrors
        CreateDirectory "$R2"
        ${IfNot} ${Errors}
          StrCpy $OrbitUpdateTemp "$R2"
          ReadEnvStr $OrbitOldTemp "TEMP"
          ReadEnvStr $OrbitOldTmp "TMP"
          System::Call 'kernel32::SetEnvironmentVariableW(w "TEMP", w "$OrbitUpdateTemp")'
          System::Call 'kernel32::SetEnvironmentVariableW(w "TMP", w "$OrbitUpdateTemp")'
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${If} ${isUpdated}
        StrCpy $1 "--updated"
      ${Else}
        StrCpy $1 ""
      ${EndIf}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !endif

  Function OrbitChooseDefaults
    ${If} $installMode == "all"
      StrCpy $1 "ms-settings:defaultapps?registeredAppMachine=Orbit%20Desktop"
    ${Else}
      StrCpy $1 "ms-settings:defaultapps?registeredAppUser=Orbit%20Desktop"
    ${EndIf}
    ${StdUtils.ExecShellAsUser} $0 "$1" "open" ""
  FunctionEnd

  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Choose Orbit Desktop as the default app for STL, OBJ and Orbit projects"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "OrbitChooseDefaults"
  !insertmacro MUI_PAGE_FINISH
!macroend

!macro customInstall
  ${If} $OrbitUpdateTemp != ""
    System::Call 'kernel32::SetEnvironmentVariableW(w "TEMP", w "$OrbitOldTemp")'
    System::Call 'kernel32::SetEnvironmentVariableW(w "TMP", w "$OrbitOldTmp")'
    RMDir "$OrbitUpdateTemp"
  ${EndIf}

  WriteRegStr SHELL_CONTEXT "Software\RegisteredApplications" "Orbit Desktop" "Software\Orbit Desktop\Capabilities"
  WriteRegStr SHELL_CONTEXT "Software\Orbit Desktop\Capabilities" "ApplicationName" "Orbit Desktop"
  WriteRegStr SHELL_CONTEXT "Software\Orbit Desktop\Capabilities" "ApplicationDescription" "Open STL, OBJ and Orbit project files"
  WriteRegStr SHELL_CONTEXT "Software\Orbit Desktop\Capabilities" "ApplicationIcon" "$INSTDIR\Orbit.exe,0"
  WriteRegStr SHELL_CONTEXT "Software\Orbit Desktop\Capabilities\FileAssociations" ".stl" "Orbit.Desktop.Model"
  WriteRegStr SHELL_CONTEXT "Software\Orbit Desktop\Capabilities\FileAssociations" ".obj" "Orbit.Desktop.Model"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Model" "" "Orbit Desktop 3D Model"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Model\DefaultIcon" "" "$INSTDIR\Orbit.exe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Model\shell\open\command" "" '$\"$INSTDIR\Orbit.exe$\" $\"%1$\"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\.stl\OpenWithProgids" "Orbit.Desktop.Model" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\.obj\OpenWithProgids" "Orbit.Desktop.Model" ""
  WriteRegStr SHELL_CONTEXT "Software\Orbit Desktop\Capabilities\FileAssociations" ".orbit" "Orbit.Desktop.Project"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Project" "" "Orbit Project"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Project\DefaultIcon" "" "$INSTDIR\Orbit.exe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Project\shell\open\command" "" '$\"$INSTDIR\Orbit.exe$\" $\"%1$\"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\.orbit\OpenWithProgids" "Orbit.Desktop.Project" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  ${IfNot} ${isUpdated}
    DeleteRegValue SHELL_CONTEXT "Software\RegisteredApplications" "Orbit Desktop"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.stl\OpenWithProgids" "Orbit.Desktop.Model"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.obj\OpenWithProgids" "Orbit.Desktop.Model"
    DeleteRegKey SHELL_CONTEXT "Software\Orbit Desktop\Capabilities"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.orbit\OpenWithProgids" "Orbit.Desktop.Project"
    DeleteRegKey SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Project"
    DeleteRegKey SHELL_CONTEXT "Software\Classes\Orbit.Desktop.Model"
  ${EndIf}
!macroend

!macro customUnInstallCheck
  ${If} ${Errors}
    DetailPrint "Could not launch the previous uninstaller."
    Return
  ${EndIf}

  ${If} $R0 == 2
    ReadRegStr $R3 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    ReadRegStr $R4 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation

    # The two original desktop releases could abort while moving old app files.
    # Overwrite that registered installation after the normal process check.
    # Both releases have the same installed layout and the same app data path.
    ${If} $R4 == "$INSTDIR"
    ${AndIf} ${FileExists} "$INSTDIR\resources\app.asar"
    ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${If} $R3 == "0.36.1"
      ${OrIf} $R3 == "0.36.2"
        DetailPrint "Repairing the registered Orbit installation in place."
        ClearErrors
        Return
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ${If} $R0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(uninstallFailed): $R0" /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend
