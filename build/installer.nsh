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
