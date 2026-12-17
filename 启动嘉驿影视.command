#!/bin/zsh
cd -- "${0:A:h}" || exit 1
if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))'; then
  print '请安装 Python 3.9 或更高版本，然后重新打开嘉驿影视。'
  print 'Python 官方下载页面 https://www.python.org/downloads/macos/'
  exit 1
fi
exec python3 -E -s -B server.py
