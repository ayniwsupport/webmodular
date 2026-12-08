#!/usr/bin/env bash
set -euo pipefail

# 定位到仓库根目录（脚本放在根目录执行即可）
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

OUT_DIR="$ROOT_DIR/dist"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
ZIP_NAME="ayn-cf-${TIMESTAMP}.zip"
ZIP_PATH="${OUT_DIR}/${ZIP_NAME}"

# 校验核心入口文件
for req in "index.html" "css" "js"; do
  if [[ ! -e "$req" ]]; then
    echo "❌ 缺少必要文件或目录: $req（请在项目根目录运行此脚本）" >&2
    exit 1
  fi
done

mkdir -p "$OUT_DIR"
rm -f "$ZIP_PATH"

# 组装需要打包的文件与目录（仅包含部署所需内容）
INCLUDE_ITEMS=("index.html" "css" "js")
OPTIONAL_ITEMS=("functions" "assets" "images" "icons" "favicon.ico" "robots.txt" "_headers" "_redirects" "_routes.json")

for item in "${OPTIONAL_ITEMS[@]}"; do
  if [[ -e "$item" ]]; then
    INCLUDE_ITEMS+=("$item")
  fi
done

echo "📦 正在打包以下内容到: $ZIP_PATH"
printf '   - %s
' "${INCLUDE_ITEMS[@]}"

zip -r -9 "$ZIP_PATH" "${INCLUDE_ITEMS[@]}"   -x "*.DS_Store"   -x "*/.DS_Store"   -x "__MACOSX/*"   -x "*.git*"   -x "*.map"   -x "*.log"   -x "dist/*"

# 校验压缩包完整性
unzip -t "$ZIP_PATH" >/dev/null

FILE_COUNT="$(unzip -Z1 "$ZIP_PATH" | grep -v '/$' | wc -l | tr -d ' ')"
FILE_SIZE="$(du -h "$ZIP_PATH" | awk '{print $1}')"

echo ""
echo "✅ 打包完成"
echo "   路径: $ZIP_PATH"
echo "   文件数: $FILE_COUNT"
echo "   体积: $FILE_SIZE"
echo ""
echo "💡 提示: Cloudflare Pages 的 Direct Upload (上传 ZIP) 仅部署静态资源，不会运行 functions/api/fetch.js。"
echo "   若需启用 /api/fetch 边缘代理，建议直接用 GitHub 关联部署，或执行:"
echo "   wrangler pages deploy . --project-name=ayn"
