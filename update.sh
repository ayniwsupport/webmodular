cat << 'EOF' > update_ayn.sh
#!/usr/bin/env bash
set -euo pipefail

# 1. 修改为你的项目实际根目录路径
PROJECT_DIR="/Users/zhongyi/aynweb/aynapp/webmodular"
DOWNLOAD_DIR="/Users/zhongyi/aynweb/aynapp/webmodular"

# 2. 自动查找 Downloads 中最新下载的 ayn-v2-complete*.zip（也可通过第一个参数手动指定 zip 路径）
ZIP_FILE="${1:-$(ls -t "$DOWNLOAD_DIR"/ayn-v2-complete*.zip 2>/dev/null | head -n 1)}"

if [[ -z "${ZIP_FILE:-}" || ! -f "$ZIP_FILE" ]]; then
  echo "❌ 未找到更新包（ayn-v2-complete*.zip），请确认已下载或手动传入路径：./update_ayn.sh /path/to/file.zip"
  exit 1
fi

if [[ ! -d "$PROJECT_DIR" ]]; then
  echo "❌ 项目目录不存在：$PROJECT_DIR"
  exit 1
fi

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$PROJECT_DIR/_backup/$TIMESTAMP"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "📦 更新包：$ZIP_FILE"
echo "📂 目标目录：$PROJECT_DIR"

# 3. 先解压到临时目录并列出所有将要替换的文件
unzip -oq "$ZIP_FILE" -d "$TMP_DIR"

mkdir -p "$BACKUP_DIR"
BACKED_COUNT=0

# 4. 仅备份目标目录中已存在且即将被覆盖的原文件（保留原有目录结构）
while IFS= read -r -d '' file; do
  rel_path="${file#"$TMP_DIR"/}"
  target_file="$PROJECT_DIR/$rel_path"
  if [[ -f "$target_file" ]]; then
    mkdir -p "$BACKUP_DIR/$(dirname "$rel_path")"
    cp -p "$target_file" "$BACKUP_DIR/$rel_path"
    BACKED_COUNT=$((BACKED_COUNT + 1))
  fi
done < <(find "$TMP_DIR" -type f -print0)

echo "🛡️  已备份 $BACKED_COUNT 个原文件至：$BACKUP_DIR"

# 5. 覆盖替换到项目目录
cp -R "$TMP_DIR"/. "$PROJECT_DIR"/
echo "✅ 替换完成！刷新浏览器页面即可生效。"
EOF

chmod +x update_ayn.sh