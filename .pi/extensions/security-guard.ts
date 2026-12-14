// @ts-nocheck
// 敏感词匹配正则库，由李韵怡维护整理并抽离为独立配置
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";

type SensitivePattern = {
  label: string;
  regex: RegExp;
};

// ---------- 配置区：将黑名单和正则规则抽离，方便后续扩展维护 ----------
export const SENSITIVE_PATHS = [
  ".env",
  ".git/",
  "id_rsa",
  "credentials",
  ".ssh/",
  ".aws/",
  ".pem",
];

export const SENSITIVE_PATTERNS: SensitivePattern[] = [
  { label: "OpenAI/DeepSeek Key", regex: /sk-[a-zA-Z0-9]{20,}/ },
  { label: "密码硬编码", regex: /(password|passwd|pwd)\s*[:=]\s*['"][^'"]{6,}['"]/i },
  { label: "AWS Access Key", regex: /AKIA[0-9A-Z]{16}/ },
  // 新增：常见的安全凭证拦截规则
  {
    label: "GitHub Token",
    regex: /(gh[pousr]_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{20,})/,
  },
  {
    label: "RSA/OpenSSH 私钥",
    regex: /-----BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY-----/,
  },
];

function getToolPayload(event: any): { targetPath: string; content: string } {
  let targetPath = "";
  let content = "";

  if (isToolCallEventType("bash", event)) {
    content = event.input.command || "";
  } else if (isToolCallEventType("write", event)) {
    targetPath = event.input.path || "";
    content = event.input.content || "";
  } else if (isToolCallEventType("edit", event)) {
    targetPath = event.input.path || "";
    content = event.input.new_string || event.input.content || "";
  }

  return { targetPath, content };
}

export default function securityGuard(pi: ExtensionAPI) {
  // ✅ 正确：pi.on("tool_call", ...)，不是 pi.onToolCall
  pi.on("tool_call", async (event, ctx) => {
    // 只关注可能写入文件或执行命令的工具
    if (!["write", "edit", "bash"].includes(event.toolName)) return;

    const { targetPath, content } = getToolPayload(event);
    // 统一路径分隔符，避免 Windows 反斜杠导致 .git/ 等规则漏判
    const normalizedPath = targetPath.replace(/\\/g, "/");

    // ---------- 策略一：敏感路径黑名单 ----------
    if (SENSITIVE_PATHS.some((p) => normalizedPath.includes(p))) {
      return {
        block: true,
        reason: `[🛡️ Pi-Guardian] 拦截！禁止触碰敏感路径：${targetPath}`,
      };
    }

    // ---------- 策略二：敏感内容正则（使用抽离后的配置） ----------
    for (const { label, regex } of SENSITIVE_PATTERNS) {
      if (regex.test(content) || regex.test(normalizedPath)) {
        return {
          block: true,
          reason: `[🛡️ Pi-Guardian] 拦截！检测到疑似【${label}】，已阻断操作。`,
        };
      }
    }

    // 未命中任何规则，放行
    return;
  });
}