import {
  configureStore,
  createAsyncThunk,
  createSlice,
  type Middleware,
  type PayloadAction,
} from '@reduxjs/toolkit'
import type { UserRole } from '@/src/constants/roles'
import type { AgeStatus, GuardianScope } from '@/src/types/api'
import { setAuthSessionBridge } from '@/src/lib/api'
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
  type PersistedAuthSession,
} from './authStorage'

export type AuthUser = {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
  roles: UserRole[]
  activeRole: UserRole
}

/** The signed-in account's age, as the server last said (not saved: asked at every start). */
export type AccountAge = { status: AgeStatus; scopes: GuardianScope[] }

/** A newer version of the terms than the account accepted (09.46): to accept again, or only told. */
export type TermsUpdate = { version: number; publishedAt: string | null; changeSummary: string | null; mustAccept: boolean }

type AuthState = {
  user: AuthUser | null
  age: AccountAge | null
  terms: TermsUpdate | null
  accessToken: string | null
  refreshToken: string | null
  /** "Remember me": false keeps this session in memory only, refreshed tokens included. */
  persist: boolean
  bootstrapped: boolean
}

const initialState: AuthState = {
  user: null,
  age: null,
  terms: null,
  accessToken: null,
  refreshToken: null,
  persist: true,
  bootstrapped: false,
}

/** Restore session from AsyncStorage on app launch. */
export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async () => {
  return loadAuthSession()
})

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setSession(
      state,
      action: PayloadAction<{
        user: AuthUser
        accessToken: string
        refreshToken: string
        persist?: boolean
      }>,
    ) {
      state.user = action.payload.user
      state.accessToken = action.payload.accessToken
      state.refreshToken = action.payload.refreshToken
      // A sign-in states its choice; a token refresh or role switch keeps the session's own.
      if (action.payload.persist !== undefined) {
        state.persist = action.payload.persist
      }
    },
    // An admin may have granted the second role since sign-in. Keep the current mode and tokens.
    syncGrantedRoles(state, action: PayloadAction<Pick<AuthUser, 'id' | 'roles'>>) {
      const user = state.user
      if (!user || user.id !== action.payload.id) return
      for (const role of action.payload.roles) {
        if ((role === 'DESIGNER' || role === 'JEWELER') && !user.roles.includes(role)) user.roles.push(role)
      }
    },
    setActiveRole(state, action: PayloadAction<UserRole>) {
      if (state.user) {
        state.user.activeRole = action.payload
      }
    },
    setAccountAge(state, action: PayloadAction<AccountAge | null>) {
      state.age = action.payload
    },
    setTermsUpdate(state, action: PayloadAction<TermsUpdate | null>) {
      state.terms = action.payload
    },
    clearSession(state) {
      state.user = null
      state.age = null
      state.terms = null
      state.accessToken = null
      state.refreshToken = null
      // Kept: a session lost to the server (a password change, a refused refresh) is followed by
      // a sign-in that states no choice; the sign-in screens always state theirs.
    },
    /** Dev/demo: enter app without API */
    enterDemo(state, action: PayloadAction<UserRole>) {
      state.user = {
        id: 'demo',
        email: 'demo@mailnvosky.local',
        firstName: 'Demo',
        lastName: 'User',
        roles: [action.payload],
        activeRole: action.payload,
      }
      state.accessToken = 'demo'
      state.refreshToken = 'demo'
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        const session = action.payload
        if (session) {
          state.user = session.user
          state.accessToken = session.accessToken
          state.refreshToken = session.refreshToken
        }
        state.bootstrapped = true
      })
      .addCase(bootstrapAuth.rejected, (state) => {
        state.bootstrapped = true
      })
  },
})

export const { setSession, syncGrantedRoles, setActiveRole, setAccountAge, setTermsUpdate, clearSession, enterDemo } = authSlice.actions

const authPersistMiddleware: Middleware = (api) => (next) => (action) => {
  const result = next(action)

  if (setSession.match(action) && action.payload.persist === false) {
    void clearAuthSession()
  } else if (enterDemo.match(action) || setSession.match(action) || setActiveRole.match(action)) {
    const { user, accessToken, refreshToken, persist } = (api.getState() as RootState).auth
    if (persist && user && accessToken && refreshToken) {
      const session: PersistedAuthSession = { user, accessToken, refreshToken }
      void saveAuthSession(session)
    }
  }

  if (clearSession.match(action)) {
    void clearAuthSession()
  }

  return result
}

export const store = configureStore({
  reducer: {
    auth: authSlice.reducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authPersistMiddleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

setAuthSessionBridge({
  getAccessToken: () => store.getState().auth.accessToken,
  getRefreshToken: () => store.getState().auth.refreshToken,
  applyTokens: ({ accessToken, refreshToken }) => {
    const user = store.getState().auth.user
    if (!user) return
    store.dispatch(setSession({ user, accessToken, refreshToken }))
  },
  onAuthLost: () => {
    store.dispatch(clearSession())
  },
})
