; ---------------------------------------------------------
;  这台机器 Chromium 沙箱初始化失败（双击即崩 0x80000003），
;  所以在自定义安装段里把快捷方式重建成带 --no-sandbox 的版本。
;  使用模板自带的 $newStartMenuLink / $newDesktopLink，
;  保证路径与安装器后续启动、卸载时使用的一致。
; ---------------------------------------------------------
!macro customInstall
  CreateShortCut "$newStartMenuLink" "$appExe" "--no-sandbox --disable-gpu-sandbox" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
  !ifndef DO_NOT_CREATE_DESKTOP_SHORTCUT
    CreateShortCut "$newDesktopLink" "$appExe" "--no-sandbox --disable-gpu-sandbox" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
  !endif
!macroend
