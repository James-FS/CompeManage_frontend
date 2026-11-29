import { test, expect } from 'playwright-test-coverage'

// notice/edit.vue 定向覆盖：新建发布链路、创建失败/ID缺失、上传三分支、
// 缺赛事ID、编辑模式更新与发布失败

async function setup(page, opts = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('token', 'notice-edit-test')
    localStorage.setItem('role', 'school_admin')
    localStorage.setItem('userInfo', JSON.stringify({ id: 1, name: '管理员', username: 'T2023001' }))
  })
  const state = { created: 0, updated: 0, published: 0, publishAttempts: 0 }
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request(), url = new URL(req.url())
    const p = url.pathname
    if (p === '/api/notice/comp/create') {
      if (opts.createFail) {
        await route.fulfill({ json: { code: 500, message: '创建服务不可用' } })
        return
      }
      state.created += 1
      await route.fulfill({
        json: { code: 200, message: 'success', data: opts.noId ? {} : { notice: { id: 88 } } },
      })
      return
    }
    if (p === '/api/notice/88' && req.method() === 'PUT') {
      state.updated += 1
      await route.fulfill({ json: { code: 200, message: 'success', data: {} } })
      return
    }
    if (p === '/api/notice/88/publish') {
      state.publishAttempts += 1
      if (opts.publishFailOnce && state.publishAttempts === 1) {
        await route.fulfill({ status: 503, json: { code: 503, message: '发布服务不可用' } })
        return
      }
      state.published += 1
      await route.fulfill({ json: { code: 200, message: 'success', data: {} } })
      return
    }
    if (p === '/api/notice/88' && req.method() === 'GET') {
      await route.fulfill({ json: { code: 200, message: 'success', data: { notice: {
        id: 88, status: opts.publishedNotice ? 1 : 0,
        title: '待编辑标题', content: '待编辑正文', competition_detail_id: 7, attachment: 'http://mock/a.pdf',
      } } } })
      return
    }
    if (p === '/api/upload') {
      if (opts.uploadFail) {
        await route.fulfill({ status: 500, json: { code: 500, message: '上传失败' } })
        return
      }
      if (opts.uploadBizFail) {
        await route.fulfill({ json: { code: 500, msg: '业务上传失败' } })
        return
      }
      await route.fulfill({ json: { code: 200, message: 'success', data: { url: 'http://mock/new-attach.pdf' } } })
      return
    }
    await route.fulfill({ json: { code: 200, message: 'success', data: { capabilities: {} } } })
  })
  return state
}

async function pageAlert(page, text) {
  await expect(page.locator('.el-alert').filter({ hasText: text })).toBeVisible()
}

async function fillForm(page, title = '发布测试通知') {
  await page.getByPlaceholder('在此输入通知标题').fill(title)
  await page.getByPlaceholder('在此撰写通知正文...').fill('通知正文内容')
}

test('新建通知：填写→创建→发布成功', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/#/notice/edit/0?compID=7')
  await fillForm(page)
  await page.getByRole('button', { name: /确认发布/ }).click()
  await expect.poll(() => state.published).toBe(1)
  // 发布成功 → router.back()（无历史 → about:blank）；toast 会被导航销毁，以导航为成功语义
  await page.waitForURL((u) => u.href === 'about:blank', { timeout: 5000 })
})

for (const setupOptions of [{ createFail: true }, { noId: true }]) {
  test(`保存结果待确认时防止重复创建 ${JSON.stringify(setupOptions)}`, async ({ page }) => {
    const state = await setup(page, setupOptions)
    await page.goto('/#/notice/edit/0?compID=7')
    await fillForm(page)
    const submit = page.getByRole('button', { name: '确认发布' })
    await submit.click()
    await pageAlert(page, '暂未确认通知是否保存成功')
    await expect(submit).toBeDisabled()
    expect(state.publishAttempts).toBe(0)
  })
}

for (const [setupOptions, reason] of [[{ uploadFail: true }, '上传失败'], [{ uploadBizFail: true }, '业务上传失败']]) {
  test(`附件失败时保留表单并显示文件原因 ${reason}`, async ({ page }) => {
    const state = await setup(page, setupOptions)
    await page.goto('/#/notice/edit/0?compID=7')
    await fillForm(page)
    await page.locator('input[type=file]').setInputFiles({
      name: '附件.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf'),
    })
    await page.getByRole('button', { name: '确认发布' }).click()
    await pageAlert(page, '附件尚未全部上传成功')
    await expect(page.locator('.file-upload-field__error')).toHaveText(reason)
    await expect(page.locator('.el-message--error')).toHaveCount(0)
    expect(state.created).toBe(0)
  })
}

test('缺赛事ID拦截', async ({ page }) => {
  await setup(page)
  await page.goto('/#/notice/edit/0')
  await fillForm(page)
  await page.getByRole('button', { name: /确认发布/ }).click()
  await pageAlert(page, '请从赛事通知列表进入此页')
})

test('编辑已发布通知只更新内容', async ({ page }) => {
  const state = await setup(page, { publishedNotice: true })
  await page.goto('/#/notice/edit/88')
  await expect(page.getByPlaceholder('在此输入通知标题')).toHaveValue('待编辑标题')
  await expect(page.getByText('a.pdf')).toBeVisible()

  await page.getByPlaceholder('在此输入通知标题').fill('编辑后的标题')
  await page.getByRole('button', { name: '保存修改' }).click()
  await expect.poll(() => state.updated).toBe(1)
  await page.waitForURL((u) => u.href === 'about:blank', { timeout: 5000 })
  expect(state.publishAttempts).toBe(0)
})

test('发布失败后重试使用原草稿', async ({ page }) => {
  const state = await setup(page, { publishFailOnce: true })
  await page.goto('/#/notice/edit/0?compID=7')
  await fillForm(page)
  await page.getByRole('button', { name: '确认发布' }).click()
  await pageAlert(page, '草稿已保存，发布未完成')
  await expect(page.getByPlaceholder('在此输入通知标题')).toHaveValue('发布测试通知')
  await page.getByRole('button', { name: '重新发布' }).click()
  await expect.poll(() => state.published).toBe(1)
  expect(state.created).toBe(1)
  expect(state.updated).toBe(0)
  expect(state.publishAttempts).toBe(2)
})
