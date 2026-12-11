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

!macro customInstall
  ${If} $OrbitUpdateTemp != ""
    System::Call 'kernel32::SetEnvironmentVariableW(w "TEMP", w "$OrbitOldTemp")'
    System::Call 'kernel32::SetEnvironmentVariableW(w "TMP", w "$OrbitOldTmp")'
    RMDir "$OrbitUpdateTemp"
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
