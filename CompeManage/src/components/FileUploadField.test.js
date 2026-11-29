import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import api from '@/api'
import FileUploadField from './FileUploadField.vue'

vi.mock('@/api', () => ({
  default: {
    uploadFile: vi.fn(),
    cleanupUploadedFile: vi.fn().mockResolvedValue({}),
  },
}))

test('upload progress preserves the uploading status until the server responds', async () => {
  let onProgress
  let finishUpload
  api.uploadFile.mockClear()
  api.uploadFile.mockImplementation((file, businessType, options) => {
    onProgress = options.onUploadProgress
    return new Promise(resolve => { finishUpload = resolve })
  })

  const wrapper = mount(FileUploadField, {
    props: {
      autoUpload: true,
      businessType: 'work',
      'onUpdate:modelValue': files => wrapper.setProps({ modelValue: files }),
    },
    global: { stubs: { ElButton: true, ElIcon: true, ElProgress: true } },
  })
  const input = wrapper.get('input[type=file]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['work'], 'work.zip')],
  })

  await input.trigger('change')
  await flushPromises()
  expect(wrapper.vm.isUploading).toBe(true)
  onProgress({ loaded: 5, total: 10 })
  await flushPromises()
  const currentFile = () => wrapper.emitted('update:modelValue').at(-1)[0][0]
  expect(currentFile()).toMatchObject({ status: 'uploading', progress: 50 })
  expect(wrapper.vm.isUploading).toBe(true)

  let pendingFinished = false
  const pending = wrapper.vm.uploadPending().then(() => { pendingFinished = true })
  await flushPromises()
  expect(pendingFinished).toBe(false)
  expect(api.uploadFile).toHaveBeenCalledTimes(1)

  finishUpload({ code: 200, data: { url: '/mock/work.zip' } })
  await pending
  await flushPromises()
  expect(currentFile()).toMatchObject({ status: 'success', progress: 100, url: '/mock/work.zip' })
  expect(wrapper.vm.isUploading).toBe(false)
  wrapper.unmount()
})

test('a gateway rejection shows a reason next to the file and allows retry', async () => {
  api.uploadFile.mockReset()
    .mockRejectedValueOnce({ response: { status: 403, data: '<html>Forbidden</html>' } })
    .mockResolvedValueOnce({ code: 200, data: { url: '/mock/work.zip' } })

  const wrapper = mount(FileUploadField, {
    props: {
      autoUpload: true,
      businessType: 'work',
      'onUpdate:modelValue': files => wrapper.setProps({ modelValue: files }),
    },
    global: { stubs: { ElIcon: true } },
  })
  const input = wrapper.get('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [new File(['work'], 'work.zip')] })
  await input.trigger('change')
  await flushPromises()

  expect(wrapper.get('[role=alert]').text()).toBe('服务器拒绝了上传，请联系管理员')
  await wrapper.get('button[aria-label="重试上传"]').trigger('click')
  await flushPromises()

  expect(wrapper.find('[role=alert]').exists()).toBe(false)
  expect(wrapper.text()).toContain('已上传')
  expect(api.uploadFile).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})
