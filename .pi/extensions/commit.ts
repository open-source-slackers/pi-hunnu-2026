// @ts-nocheck
import { execSync, execFileSync } from 'child_process';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

// 【新增】解析 git status 状态行的辅助函数，专门修复重命名(R)和引号问题
function parseStatusLine(line: string): string[] {
  const trimmed = line.trim();
  if (trimmed.length < 3) return [];
  
  // 前两位是状态码（比如 M , ??, R , RM 等）
  const marker = trimmed.slice(0, 2);
  let rest = trimmed.slice(2).trim();
  
  // 修复重命名：格式通常是 "old.ts -> new.ts"
  if (marker.includes('R') && rest.includes(' -> ')) {
    const parts = rest.split(' -> ');
    rest = parts[parts.length - 1].trim(); // 只取新文件名
  }
  
  // 剥离 Git 可能会自动加上的双引号（处理带空格或特殊字符的文件名）
  if (rest.startsWith('"') && rest.endsWith('"')) {
    rest = rest.slice(1, -1);
  }
  
  return [rest];
}

export default function commitExtension(pi: ExtensionAPI) {
  pi.registerCommand('commit', {
    description: '自动分析代码改动，生成规范信息并提交',
    handler: async (args, ctx) => {
      const cwd = ctx.cwd || process.cwd();

      try {
        // 【新增】1. 校验当前目录是否为 Git 仓库
        try {
          execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd, stdio: 'ignore' });
        } catch (e) {
          ctx.ui.notify('提交失败：当前目录不是一个有效的 Git 仓库', 'error');
          return;
        }

        // 2. 获取状态，强制输出 UTF-8 真实路径
        const statusOutput = execSync('git -c core.quotepath=false status --porcelain', { cwd }).toString().trim();
        
        if (!statusOutput) {
          ctx.ui.notify('当前工作区没有需要提交的改动', 'warning');
          return;
        }

        // 3. 解析文件列表
        const changedFiles = statusOutput.split('\n')
          .flatMap(parseStatusLine)
          .filter(Boolean);
        
        const changedFilesCount = changedFiles.length;

        // 4. 【核心：正则/后缀校验】
        const hasTsFile = changedFiles.some(file => file.endsWith('.ts'));
        const commitMessage = hasTsFile 
          ? `feat: update ts files (${changedFilesCount} files)` 
          : `fix: minor updates (${changedFilesCount} files)`;

        // 5. 执行 add 和 commit（使用 execFileSync 完美避开空格/Shell解析问题）
        execFileSync('git', ['add', '--', ...changedFiles], { cwd });
        execFileSync('git', ['commit', '-m', commitMessage], { cwd });

        // 6. 提示用户
        ctx.ui.notify(`提交成功，共 ${changedFilesCount} 个文件`, 'info');
        ctx.ui.notify(`Commit Message: ${commitMessage}`, 'info');
      } catch (error: any) {
        // 【修复】安全获取错误信息，防止 stderr 为 undefined 时导致二次报错
        const errorMsg = error.stderr?.toString() || error.message || '未知错误';
        ctx.ui.notify(`提交失败: ${errorMsg}`, 'error');
      }
    },
  });
}