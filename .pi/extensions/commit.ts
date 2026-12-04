// @ts-nocheck
import { execSync } from 'child_process';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

export default function commitExtension(pi: ExtensionAPI) {
  pi.registerCommand('commit', {
    description: '自动分析代码改动，生成规范信息并提交',
    handler: async (args, ctx) => {
      const cwd = ctx.cwd || process.cwd();

      try {
        const statusOutput = execSync('git status --porcelain', { cwd }).toString().trim();
        if (!statusOutput) {
          ctx.ui.notify('当前工作区没有需要提交的改动', 'warning');
          return;
        }

        const changedFilesCount = statusOutput.split('\n').length;
        const commitMessage = `feat: auto-commit by Pi Agent (${changedFilesCount} files updated)`;

        execSync('git add .', { cwd });
        execSync(`git commit -m "${commitMessage}"`, { cwd });

        ctx.ui.notify(`提交成功，共 ${changedFilesCount} 个文件`, 'info');
        ctx.ui.notify(`Commit Message: ${commitMessage}`, 'info');
      } catch (error: any) {
        const errorMsg = error.stderr ? error.stderr.toString() : error.message;
        ctx.ui.notify(`提交失败: ${errorMsg}`, 'error');
      }
    },
  });
}