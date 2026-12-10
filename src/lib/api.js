const CONCERTS_CACHE_TTL_MS = 10 * 60 * 1000 // 10분
const TICKET_OPENS_CACHE_TTL_MS = 5 * 60 * 1000 // 5분
const CONCERT_DETAIL_CACHE_TTL_MS = 10 * 60 * 1000 // 10분
const MAX_CONCERT_DETAIL_CACHE = 80

let concertsCache = { data: null, fetchedAt: 0, promise: null }
let ticketOpensCache = { data: null, fetchedAt: 0, promise: null }
const concertDetailCache = new Map()

async function readJson(response) {
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error || '요청 처리에 실패했습니다.')
    error.status = response.status
    throw error
  }
  return data
}

export function getCachedConcerts() {
  return concertsCache.data
}

export function isConcertsCacheFresh() {
  return Boolean(
    concertsCache.data && Date.now() - concertsCache.fetchedAt < CONCERTS_CACHE_TTL_MS
  )
}

export function getConcerts({ refresh = false } = {}) {
  if (!refresh && isConcertsCacheFresh()) {
    return Promise.resolve(concertsCache.data)
  }
  if (!refresh && concertsCache.promise) {
    return concertsCache.promise
  }

  const query = refresh ? '?refresh=1' : ''
  const promise = fetch(`/api/concerts${query}`)
    .then(readJson)
    .then((data) => {
      concertsCache = { data, fetchedAt: Date.now(), promise: null }
      return data
    })
    .catch((err) => {
      concertsCache.promise = null
      throw err
    })

  concertsCache.promise = promise
  return promise
}

/**
 * 클래식 공연 티켓 오픈 일정 목록 조회 (GET /api/ticket-opens)
 */
export function getCachedTicketOpens() {
  return ticketOpensCache.data
}

export function isTicketOpensCacheFresh() {
  return Boolean(
    ticketOpensCache.data &&
      Date.now() - ticketOpensCache.fetchedAt < TICKET_OPENS_CACHE_TTL_MS
  )
}

export function getTicketOpens({ refresh = false } = {}) {
  if (!refresh && isTicketOpensCacheFresh()) {
    return Promise.resolve(ticketOpensCache.data)
  }
  if (!refresh && ticketOpensCache.promise) {
    return ticketOpensCache.promise
  }

  const promise = fetch('/api/ticket-opens')
    .then(readJson)
    .then((data) => {
      ticketOpensCache = { data, fetchedAt: Date.now(), promise: null }
      return data
    })
    .catch((err) => {
      ticketOpensCache.promise = null
      throw err
    })

  ticketOpensCache.promise = promise
  return promise
}

export function getCachedConcert(id) {
  const entry = concertDetailCache.get(String(id || ''))
  return entry?.data || null
}

export function getConcert(id, { refresh = false } = {}) {
  const key = String(id || '')
  const existing = concertDetailCache.get(key)

  if (
    !refresh &&
    existing?.data &&
    Date.now() - existing.fetchedAt < CONCERT_DETAIL_CACHE_TTL_MS
  ) {
    return Promise.resolve(existing.data)
  }
  if (!refresh && existing?.promise) {
    return existing.promise
  }

  const promise = fetch(`/api/concerts/${encodeURIComponent(key)}`)
    .then(readJson)
    .then((data) => {
      if (concertDetailCache.size >= MAX_CONCERT_DETAIL_CACHE) {
        const oldestKey = concertDetailCache.keys().next().value
        if (oldestKey) concertDetailCache.delete(oldestKey)
      }
      concertDetailCache.set(key, { data, fetchedAt: Date.now(), promise: null })
      return data
    })
    .catch((err) => {
      const curr = concertDetailCache.get(key)
      if (curr) curr.promise = null
      throw err
    })

  concertDetailCache.set(key, {
    data: existing?.data || null,
    fetchedAt: existing?.fetchedAt || 0,
    promise,
  })
  return promise
}

export function fetchConcertProgram(id, { forceAI = false, apiKey = '' } = {}) {
  const query = forceAI ? '?force=1' : ''
  return fetch(`/api/concerts/${encodeURIComponent(id)}/program${query}`, {
    method: apiKey ? 'POST' : 'GET',
    headers: apiKey ? { 'Content-Type': 'application/json' } : undefined,
    body: apiKey ? JSON.stringify({ apiKey, forceAI }) : undefined,
  }).then(readJson)
}

export function findMatches(kind, query) {
  const params = new URLSearchParams({ kind, q: query })
  return fetch(`/api/matches?${params}`).then(readJson)
}

/**
 * 이메일 + 키워드 알림 구독 신청 (POST /api/subscribe)
 */
export function subscribeKeyword({ email, keyword, sendMagicLink = false }) {
  return fetch('/api/subscribe', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, keyword, sendMagicLink }),
  }).then(readJson)
}

/**
 * 현재 기기의 쿠키(manageToken) 기반 구독 정보 조회 (GET /api/my-keywords)
 */
export async function getMyKeywords() {
  const response = await fetch('/api/my-keywords', {
    method: 'GET',
    credentials: 'include',
  })
  if (response.status === 401) {
    return { authenticated: false, email: '', keywords: [] }
  }
  const data = await readJson(response)
  return {
    authenticated: true,
    email: data.email || '',
    keywords: Array.isArray(data.keywords) ? data.keywords : [],
  }
}

/**
 * 인증된 기기에서 새 키워드 추가 (POST /api/my-keywords)
 */
export function addMyKeyword(keyword) {
  return fetch('/api/my-keywords', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keyword }),
  }).then(readJson)
}

/**
 * 인증된 기기에서 키워드 개별 삭제 (DELETE /api/my-keywords)
 */
export function deleteMyKeyword(keyword) {
  return fetch('/api/my-keywords', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keyword }),
  }).then(readJson)
}

/**
 * 기기에서 연결 해제 (POST /api/disconnect)
 */
export function disconnectDevice() {
  return fetch('/api/disconnect', {
    method: 'POST',
    credentials: 'include',
  }).then(readJson)
}

/**
 * 구독자 이메일 및 모든 알림 키워드 서버에서 영구 완전 삭제
 */
export function unsubscribeAllData(payload = {}) {
  return fetch('/api/alerts/unsubscribe', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then(readJson)
}

/**
 * 공개 트래킹: 방문자 집계 (POST /api/track/visit)
 */
export function trackVisit(
  path = typeof window !== 'undefined' ? window.location.pathname : '/',
  referrer = typeof document !== 'undefined' ? document.referrer : ''
) {
  return fetch('/api/track/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, referrer }),
  }).catch(() => {})
}

/**
 * 공개 트래킹: 검색어 집계 (POST /api/track/search)
 */
export function trackSearch(query) {
  const clean = String(query || '').trim()
  if (clean.length <= 1) return Promise.resolve()
  return fetch('/api/track/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: clean }),
  }).catch(() => {})
}

// =========================================================================
// 관리자(Admin) 전용 API (/api/admin/*)
// =========================================================================

export function adminLogin(password) {
  return fetch('/api/admin/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  }).then(readJson)
}

export function adminLogout() {
  return fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
  }).then(readJson)
}

export function getAdminDashboard() {
  return fetch('/api/admin/dashboard', {
    method: 'GET',
    credentials: 'include',
  }).then(readJson)
}

export function runAdminBatch() {
  return fetch('/api/admin/run-batch', {
    method: 'POST',
    credentials: 'include',
  }).then(readJson)
}

export function getAdminSubscribers() {
  return fetch('/api/admin/subscribers', {
    method: 'GET',
    credentials: 'include',
  }).then(readJson)
}

export function deleteAdminSubscriber(email) {
  return fetch(`/api/admin/subscribers/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    credentials: 'include',
  }).then(readJson)
}

export function toggleAdminSubscriberVerify(email, verified) {
  return fetch(`/api/admin/subscribers/${encodeURIComponent(email)}/verify`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(typeof verified === 'boolean' ? { verified } : {}),
  }).then(readJson)
}

export function getAdminCache() {
  return fetch('/api/admin/cache', {
    method: 'GET',
    credentials: 'include',
  }).then(readJson)
}

export function updateAdminCache(concertId, payload) {
  return fetch(`/api/admin/cache/${encodeURIComponent(concertId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then(readJson)
}

export async function reextractEmptyPrograms() {
  return fetch('/api/admin/reextract-empty', {
    method: 'POST',
    credentials: 'include',
  }).then(readJson)
}

export function crawlNolUpcoming() {
  return fetch('/api/admin/crawl-nol', {
    method: 'POST',
    credentials: 'include',
  }).then(readJson)
}

export function crawlTicketOpens() {
  return fetch('/api/admin/crawl-ticket-opens', {
    method: 'POST',
    credentials: 'include',
  }).then(readJson)
}

/**
 * 공개 문의/건의사항 접수 (POST /api/inquiries)
 */
export function submitInquiry({ email, content, category = '일반/개인정보 문의' }) {
  return fetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, content, category }),
  }).then(readJson)
}

/**
 * 관리자 문의/건의사항 목록 조회 (GET /api/admin/inquiries)
 */
export function getAdminInquiries() {
  return fetch('/api/admin/inquiries', {
    method: 'GET',
    credentials: 'include',
  }).then(readJson)
}

/**
 * 관리자 문의/건의사항 처리 상태 변경 (PATCH /api/admin/inquiries/:id)
 */
export function updateAdminInquiryStatus(id, status) {
  return fetch(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  }).then(readJson)
}

/**
 * 관리자 문의/건의사항 삭제 (DELETE /api/admin/inquiries/:id)
 */
export function deleteAdminInquiry(id) {
  return fetch(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  }).then(readJson)
}
