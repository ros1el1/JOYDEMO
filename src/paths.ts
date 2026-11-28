const appBase = import.meta.env.BASE_URL.replace(/\/$/, '')

export function appPath(path: string) {
  return appBase + path
}

export function currentRoute() {
  const { pathname } = location
  if (pathname === appBase) return '/'
  return pathname.startsWith(appBase + '/') ? pathname.slice(appBase.length) : pathname
}

export function photoPath(path: string) {
  return path.startsWith('/images/') ? appPath(path) : path
}
