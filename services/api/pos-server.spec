# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path

from PyInstaller.utils.hooks import collect_all

datas = []
binaries = []
hiddenimports = ['app.main']

# The companion APK is served by the backend at /downloads/pos-add-product.apk.
apk_file = (Path('../..') / 'frontend' / 'public' / 'downloads' / 'pos-add-product.apk').resolve()
if apk_file.is_file():
    datas.append((str(apk_file), 'downloads'))

# Alembic metadata is needed for first-run schema setup in the packaged server.
datas.append((str(Path('alembic.ini').resolve()), '.'))
for script in (Path('alembic') / 'versions').rglob('*.py'):
    datas.append((str(script.resolve()), str(script.parent)))
for script in Path('alembic').glob('*.py'):
    datas.append((str(script.resolve()), 'alembic'))
for script in Path('alembic').glob('script.py.mako'):
    datas.append((str(script.resolve()), 'alembic'))
tmp_ret = collect_all('cryptography')
datas += tmp_ret[0]; binaries += tmp_ret[1]; hiddenimports += tmp_ret[2]
tmp_ret = collect_all('uvicorn')
datas += tmp_ret[0]; binaries += tmp_ret[1]; hiddenimports += tmp_ret[2]


a = Analysis(
    ['pos_server.py'],
    pathex=['.'],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='pos-server',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='pos-server',
)
