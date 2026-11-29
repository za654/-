# -*- coding: utf-8 -*-
"""酒馆 · 打包脚本（M1）

门：
  1  页面 APPVER == 版本
  2  关键函数在
  3  JS 语法过（node --check）
  4  APK 里 index.html 与源文件逐字节一致
"""
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HOME = Path(r"E:\AI的家-酒馆")
WEB = HOME / "手机版"
APK_DIR = HOME / "安卓"
BUILD = Path(r"E:\tavern-build")
SDK = Path(r"E:\android-sdk")
BT = SDK / "build-tools" / "34.0.0"
JAR = SDK / "platforms" / "android-34" / "android.jar"
JDK = Path(r"C:\Program Files\Microsoft\jdk-17.0.14.7-hotspot")
KS = APK_DIR / "keystore.jks"

NEED = ["boot", "pickCard", "cardFromPng", "normalizeCard", "addCard", "openCard",
        "buildMessages", "send", "regen", "swipe", "segs", "renderPrompt",
        "onAndroidBack", "load", "save", "exportAll", "importAll", "inlineAsk",
        "saveApi", "saveUser", "saveMain", "saveParams", "renderCards", "renderChat"]


def sh(*args):
    r = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def die(msg):
    print("  ✗ " + msg)
    sys.exit(1)


def main():
    if len(sys.argv) < 2:
        die("用法：python 打包.py 0.1")
    want = sys.argv[1]
    html = WEB / "index.html"
    src = html.read_text(encoding="utf-8")

    m = re.search(r'var APPVER = "([^"]+)"', src)
    if not m or m.group(1) != want:
        die("页面里是 %s，要打的是 %s" % (m.group(1) if m else "空", want))
    print("  1/4 版本号 %s ✓" % want)

    missing = [n for n in NEED if ("function " + n + "(") not in src]
    if missing:
        die("页面里缺：" + "、".join(missing))
    print("  2/4 关键函数都在（%d 个）✓" % len(NEED))

    BUILD.mkdir(parents=True, exist_ok=True)
    js = re.search(r"(?s)<script>(.*?)</script>", src).group(1)
    tmp = BUILD / "_check.js"
    tmp.write_text(js, encoding="utf-8")
    code, out = sh("node", "--check", str(tmp))
    tmp.unlink(missing_ok=True)
    if code != 0:
        die("JS 语法不过：\n" + out[:800])
    print("  3/4 JS 语法 ✓")

    assets = BUILD / "assets"
    if assets.exists():
        shutil.rmtree(assets)
    assets.mkdir(parents=True)
    shutil.copy2(html, assets / "index.html")

    man = APK_DIR / "AndroidManifest.xml"
    mtxt = man.read_text(encoding="utf-8")
    mtxt = re.sub(r'android:versionName="[^"]*"', 'android:versionName="%s"' % want, mtxt)
    vc = int(want.split(".")[0]) * 100 + int(want.split(".")[1])
    mtxt = re.sub(r'android:versionCode="\d+"', 'android:versionCode="%d"' % vc, mtxt)
    build_man = BUILD / "AndroidManifest.xml"
    build_man.write_text(mtxt, encoding="utf-8")

    res_dir = BUILD / "res"
    if res_dir.exists():
        shutil.rmtree(res_dir)
    shutil.copytree(APK_DIR / "res", res_dir)

    res_zip = BUILD / "res.zip"
    res_zip.unlink(missing_ok=True)
    un = BUILD / "app-unsigned.apk"
    un.unlink(missing_ok=True)
    gen = BUILD / "gen"
    if gen.exists():
        shutil.rmtree(gen)
    classes = BUILD / "classes"
    if classes.exists():
        shutil.rmtree(classes)

    steps = [
        [str(BT / "aapt2.exe"), "compile", "-o", str(res_zip), "--dir", str(res_dir)],
        [str(BT / "aapt2.exe"), "link", "-o", str(un), "-I", str(JAR),
         "--manifest", str(build_man), "-A", str(assets), "--java", str(gen),
         "--min-sdk-version", "24", "--target-sdk-version", "34", str(res_zip)],
        [str(JDK / "bin" / "javac.exe"), "-encoding", "UTF-8", "--release", "8",
         "-cp", str(JAR), "-d", str(classes)] + [str(x) for x in gen.rglob("*.java")] +
        [str(x) for x in (HOME / "src").rglob("*.java")],
    ]
    for cmd in steps:
        code, out = sh(*cmd)
        if code != 0:
            die("构建失败：" + Path(cmd[0]).name + "\n" + out[:900])

    dex = BUILD / "dex"
    dex.mkdir(exist_ok=True)
    for f in dex.glob("*"):
        f.unlink()
    cls = [str(p) for p in classes.rglob("*.class")]
    code, out = sh(str(BT / "d8.bat"), "--min-api", "24", "--lib", str(JAR), "--output", str(dex), *cls)
    if code != 0:
        die("dex 失败：\n" + out[:800])

    with zipfile.ZipFile(un, "a") as z:
        if "classes.dex" in z.namelist():
            z.remove("classes.dex")
        z.write(dex / "classes.dex", "classes.dex")

    aligned = BUILD / "app-aligned.apk"
    out_apk = APK_DIR / "tavern.apk"
    for f in (aligned, out_apk):
        f.unlink(missing_ok=True)
    code, out = sh(str(BT / "zipalign.exe"), "-p", "-f", "4", str(un), str(aligned))
    if code != 0:
        die("zipalign 失败：\n" + out[:400])
    code, out = sh(str(BT / "apksigner.bat"), "sign", "--ks", str(KS),
                   "--ks-pass", "pass:mita2026", "--key-pass", "pass:mita2026",
                   "--out", str(out_apk), str(aligned))
    if code != 0:
        die("签名失败：\n" + out[:400])

    with zipfile.ZipFile(out_apk) as z:
        if z.read("assets/index.html") != html.read_bytes():
            die("APK 里的 index.html 与源文件不一致")
    print("  4/4 包内一致 ✓")
    code, out = sh(str(BT / "apksigner.bat"), "verify", str(out_apk))
    if code != 0:
        die("签名验不过：\n" + out[:300])
    print("  打好：%s  %d KB  %s" % (out_apk.name, out_apk.stat().st_size // 1024, want))


if __name__ == "__main__":
    main()
