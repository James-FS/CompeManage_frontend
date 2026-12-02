# CompeManage 前端

在 `CompeManage/` 运行以下命令。源码和测试路径均相对于这个应用目录。

## 业务入口

| 任务 | 页面 | 端到端测试 |
| --- | --- | --- |
| 赛事目录、申报和审核 | `src/views/competition/` | `e2e/competition/` |
| 报名、审核和作品 | `src/views/register/` | `e2e/register/` |
| 获奖导入、填报和导出 | `src/views/award/`，统一导入从 `import.vue` 查起，导出入口在 `list.vue` | `e2e/award/` |
| 专家评审 | `src/views/review/` | `e2e/review/` |
| 角色、用户管理和菜单 | `src/views/permission/`、`src/layouts/MainLayout.vue` | `e2e/permission/` |

- 按页面文字定位时，先限定业务目录。例如 `rg -n -F -g '*.vue' -- '统一导入获奖名单' src/views/award`。已知 URL 时先看 `src/router/index.js`，已知 API 时先搜 `src/api/index.js`。
- 请求拦截和错误提示看 `src/utils/request.js`，登录状态和角色看 `src/stores/user.js`。涉及授权时核对后端接口权限与数据范围。[数据流转与权限速查](../docs/数据流转与权限速查.md)
- 源码检索限于相关的 `src/` 或 `e2e/`，需要排查构建和测试产物时再打开对应目录。启动和测试脚本查 [README](README.md)，前端或 E2E 约定查[开发规范](CompeManage/CLAUDE.md)。

## 验证

- 优先运行相关单测文件，例如 `npm run test:unit -- src/api/index.test.js`。按改动影响选择 `npm run build` 或全量 `npm run test:unit`。文档变更核对引用路径和命令。
- 跨端验证按用例路径和所需 Playwright 配置运行。真实接口用例会写入业务数据，使用独立的测试后端和数据库。
