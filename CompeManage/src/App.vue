<script setup>
import { onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { checkSessionStorage } from '@/utils/sessionCredentials'

const router = useRouter()
const user = useUserStore()
let reloading = false

function reloadForNewSession() {
  if (reloading) return
  reloading = true
  window.location.reload()
}

function handleStorage(event) {
  if (event.key === 'token' || event.key === null) checkSessionStorage()
}

async function refreshSession() {
  if (!checkSessionStorage() || router.currentRoute.value.path === '/login') return
  await user.refreshSession({ maxAge: 1_000 })
  if (reloading) return
  const route = router.currentRoute.value
  if (!user.token) {
    await router.replace('/login')
  } else if (route.meta.roles && !route.meta.roles.includes(user.role)) {
    await router.replace('/home')
  }
}

onMounted(() => {
  window.addEventListener('storage', handleStorage)
  window.addEventListener('focus', refreshSession)
  window.addEventListener('auth-session-check', refreshSession)
  window.addEventListener('auth-session-replaced', reloadForNewSession)
  checkSessionStorage()
})

onUnmounted(() => {
  window.removeEventListener('storage', handleStorage)
  window.removeEventListener('focus', refreshSession)
  window.removeEventListener('auth-session-check', refreshSession)
  window.removeEventListener('auth-session-replaced', reloadForNewSession)
})
</script>

<template>
  <router-view :key="user.scopeRevision" />
</template>

<style>
  html, body, #app {
    height: 100%;
    margin: 0;
    padding: 0;
    font-family:"Helvetica Neue", Helvetica, "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
}
#app {
    display: flex;
    flex-direction: column;
    
}
</style>