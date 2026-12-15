const appBase = import.meta.env.BASE_URL.replace(/\/$/, '')

export function appPath(path: string) {
  return appBase + path
}

export function sharePagePath(kind: 'join' | 'shared', code: string) {
  return appPath('/') + '?' + new URLSearchParams({ [kind]: code })
}

export function currentRoute(pathname = location.pathname, search = location.search) {
  const route = pathname === appBase ? '/' : pathname.startsWith(appBase + '/') ? pathname.slice(appBase.length) : pathname
  if (route !== '/') return route
  const params = new URLSearchParams(search)
  for (const kind of ['join', 'shared']) {
    const code = params.get(kind)
    if (code && /^[a-z0-9-]+$/i.test(code)) return '/' + kind + '/' + code
  }
  return route
}

export function photoPath(path: string) {
  return path.startsWith('/images/') ? appPath(path) : path
}
