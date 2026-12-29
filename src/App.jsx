import { Routes, Route, useLocation, Navigate } from 'react-router-dom'
import { useState, useEffect, lazy, Suspense } from 'react'

// Core pages - loaded immediately
import Dashboard from './pages/Dashboard'

// Public pages (for unauthenticated users)
const Home = lazy(() => import('./pages/open/Home'))
const Auth = lazy(() => import('./pages/Auth'))
const Terms = lazy(() => import('./pages/Terms'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Sources = lazy(() => import('./pages/Sources'))
const Coverage = lazy(() => import('./pages/Coverage'))
const NotFound = lazy(() => import('./pages/NotFound'))
// Open sections: the claims and trends pages read only what may be shown without an account
const OpenClaims = lazy(() => import('./pages/open/Claims'))
const OpenTrends = lazy(() => import('./pages/open/Trends'))

// Lazy loaded pages - code split for smaller initial bundle
const Activity = lazy(() => import('./pages/Activity'))
const ThreatActors = lazy(() => import('./pages/ThreatActors'))
const Vulnerabilities = lazy(() => import('./pages/Vulnerabilities'))
const Advisories = lazy(() => import('./pages/Advisories'))
const VendorResearch = lazy(() => import('./pages/VendorResearch'))
const IOCs = lazy(() => import('./pages/IOCs'))
const Techniques = lazy(() => import('./pages/Techniques'))
const Watchlists = lazy(() => import('./pages/Watchlists'))
const SettingsLayout = lazy(() => import('./pages/SettingsLayout'))
const Alerts = lazy(() => import('./pages/Alerts'))
const AdvancedSearch = lazy(() => import('./pages/AdvancedSearch'))
const TrendAnalysis = lazy(() => import('./pages/TrendAnalysis'))
const ReviewQueue = lazy(() => import('./pages/ReviewQueue'))
const ReviewReading = lazy(() => import('./pages/ReviewReading'))
const ContestedClaims = lazy(() => import('./pages/ContestedClaims'))
const FinancialCrime = lazy(() => import('./pages/FinancialCrime'))
const Sanctions = lazy(() => import('./pages/Sanctions'))
const RansomPayments = lazy(() => import('./pages/RansomPayments'))
const Disclosures = lazy(() => import('./pages/Disclosures'))
const UpperMidwest = lazy(() => import('./pages/UpperMidwest'))
const ThreatHunts = lazy(() => import('./pages/ThreatHunts'))
const ApiDocs = lazy(() => import('./pages/ApiDocs'))
const Reports = lazy(() => import('./pages/Reports'))
const Investigations = lazy(() => import('./pages/Investigations'))
const Assets = lazy(() => import('./pages/Assets'))
const AuditLogs = lazy(() => import('./pages/AuditLogs'))
const Status = lazy(() => import('./pages/Status'))
const Webhooks = lazy(() => import('./pages/Webhooks'))
const Help = lazy(() => import('./pages/Help'))
const Vendors = lazy(() => import('./pages/Vendors'))
const Benchmarks = lazy(() => import('./pages/Benchmarks'))
const ChatIntegrations = lazy(() => import('./pages/ChatIntegrations'))
const Compare = lazy(() => import('./pages/Compare'))
const Patterns = lazy(() => import('./pages/Patterns'))
const AttackChains = lazy(() => import('./pages/AttackChains'))
const GeographicAnalysis = lazy(() => import('./pages/GeographicAnalysis'))
const OpsDashboard = lazy(() => import('./pages/admin/OpsDashboard'))

// Components
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import { ErrorBoundary } from './components'
import SearchModal from './components/SearchModal'
import { KeyboardShortcutsModal, OnboardingTour } from './components'
import PersonalizationWizard, { usePersonalizationWizard } from './components/PersonalizationWizard'
import TermsUpdateModal from './components/TermsUpdateModal'
import SessionWarningModal from './components/SessionWarningModal'
import SiteFooter from './components/common/SiteFooter'
import SiteHeader from './components/site/SiteHeader'
import PublicFooter from './components/site/PublicFooter'

// Hooks
import { useAuth } from './hooks/useAuth'
import { useOnlineStatus } from './hooks/useOnlineStatus'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import { usePageTracking } from './hooks/useAnalytics'
import { useTermsAcceptance } from './hooks/useTermsAcceptance'
import { useSessionManager } from './hooks/useSessionManager'
import { useRouteTitle } from './hooks/useRouteTitle'

// Contexts
import { TenantProvider } from './contexts/TenantContext'
import { ToastProvider } from './contexts/ToastContext'
import { FocusModeProvider } from './hooks/useFocusMode'
import { DemoProvider, useDemo } from './contexts/DemoContext'
import { DemoBanner } from './components/demo'
import DemoWatermark from './components/demo/DemoWatermark'
import { isAppSection } from './lib/appSections'
import { publicTitle } from './lib/routeTitles'

// Loading fallback for lazy routes
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="text-center">
        <div className="animate-spin w-8 h-8 border-2 border-cyber-accent border-t-transparent rounded-full mx-auto mb-4"></div>
        <div className="text-gray-400 text-sm">Loading...</div>
      </div>
    </div>
  )
}

// Full-page loader for auth checking
function AuthLoader() {
  return (
    <div className="min-h-screen bg-cyber-darker flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin w-10 h-10 border-2 border-cyber-accent border-t-transparent rounded-full mx-auto mb-4"></div>
        <div className="text-cyber-accent animate-pulse">Loading Vigil...</div>
      </div>
    </div>
  )
}

function PublicFallback() {
  const { pathname } = useLocation()
  return isAppSection(pathname) ? <Navigate to="/" replace /> : <NotFound />
}

/**
 * A page open without an account, in the suite layout's <main> (the skip link's target). Watch, save
 * and export are left out by the pages themselves (useSignedIn).
 */
function OpenSection({ children }) {
  return (
    <main id="main-content" tabIndex={-1} className="wrap skip-target">
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </main>
  )
}

function skipToMain(event) {
  const main = document.querySelector('main')
  if (!main) return
  event.preventDefault()
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
  main.focus()
}

// Public routes wrapper (no sidebar/header)
function PublicLayout() {
  const { pathname, search } = useLocation()

  // Other addresses are left alone: the Not found page sets its own title.
  useEffect(() => {
    const registering = pathname === '/auth' && search.includes('mode=register')
    const title = registering ? 'New accounts are closed | Vigil' : publicTitle(pathname)
    if (title) document.title = title
    // A group's page is served with the home page's address in its head; it has its own.
    const address = `https://vigil.theintelligence.company${pathname}`
    if (title) document.querySelector('link[rel="canonical"]')?.setAttribute('href', address)
  }, [pathname, search])

  return (
    <ErrorBoundary name="PublicLayout" title="Application Error">
      <div className="vg">
        <SiteHeader />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route
              path="/"
              element={
                <OpenSection>
                  <Home />
                </OpenSection>
              }
            />
            <Route path="/auth" element={<Auth />} />
            <Route path="/login" element={<Navigate to="/auth" replace />} />
            <Route path="/register" element={<Navigate to="/auth?mode=register" replace />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route
              path="/sources"
              element={
                <OpenSection>
                  <Sources />
                </OpenSection>
              }
            />
            <Route
              path="/coverage"
              element={
                <OpenSection>
                  <Coverage />
                </OpenSection>
              }
            />
            <Route
              path="/actors"
              element={
                <OpenSection>
                  <ThreatActors />
                </OpenSection>
              }
            />
            <Route
              path="/actors/:actorKey"
              element={
                <OpenSection>
                  <ThreatActors />
                </OpenSection>
              }
            />
            <Route
              path="/events"
              element={
                <OpenSection>
                  <OpenClaims />
                </OpenSection>
              }
            />
            <Route path="/incidents" element={<Navigate to="/events?view=ransomware" replace />} />
            <Route path="/ransomware" element={<Navigate to="/events?view=ransomware" replace />} />
            <Route
              path="/vulnerabilities"
              element={
                <OpenSection>
                  <Vulnerabilities />
                </OpenSection>
              }
            />
            <Route
              path="/iocs"
              element={
                <OpenSection>
                  <IOCs />
                </OpenSection>
              }
            />
            <Route
              path="/trends"
              element={
                <OpenSection>
                  <OpenTrends />
                </OpenSection>
              }
            />
            {/* A signed-in section goes to landing; any other address says so (ideas#300) */}
            <Route path="*" element={<PublicFallback />} />
          </Routes>
        </Suspense>
        <PublicFooter />
      </div>
    </ErrorBoundary>
  )
}

// Protected app with sidebar/header
function ProtectedApp() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [showPersonalization, setShowPersonalization] = useState(false)
  const { user } = useAuth()
  const isOnline = useOnlineStatus()
  const location = useLocation()

  // Page title per signed-in route
  useRouteTitle()

  // Terms acceptance check
  const {
    loading: termsLoading,
    needsAcceptance: needsTermsAcceptance,
    termsVersion,
    accepting: acceptingTerms,
    error: termsError,
    acceptTerms: handleAcceptTerms,
  } = useTermsAcceptance()

  // Session management (idle timeout, absolute timeout)
  const {
    showWarning: showSessionWarning,
    warningInfo,
    extendSession,
    dismissWarning: dismissSessionWarning,
  } = useSessionManager()

  // Track page views
  usePageTracking()
  const {
    shouldShow: shouldShowPersonalization,
    loading: personalizationLoading,
    dismiss: dismissPersonalization,
  } = usePersonalizationWizard()

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onToggleSidebar: () => setSidebarCollapsed((prev) => !prev),
    onOpenSearch: () => setSearchOpen(true),
    onShowHelp: () => setHelpOpen(true),
  })

  // Cmd+K / Ctrl+K to open search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Close mobile sidebar on route change
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  return (
    <TenantProvider>
      <ToastProvider>
        <FocusModeProvider>
          <div className="min-h-screen bg-cyber-darker flex flex-col">
            {/* Demo mode banner: starts right of the fixed sidebar on desktop, which would cover its left end */}
            <DemoBanner
              className={`transition-all duration-300 ${sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'}`}
            />

            <DemoWatermark />

            <div className="flex flex-1">
              {/* Sidebar */}
              <Sidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                isCollapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              />

              {/* Main content. min-w-0 lets this flex item be narrower than its
                  widest child, so a wide table scrolls inside its own box
                  instead of pushing the whole page past the screen edge. */}
              <div
                className={`flex-1 min-w-0 flex flex-col min-h-screen transition-all duration-300 ${sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64'}`}
              >
                <Header
                  onMenuClick={() => setSidebarOpen(true)}
                  onSearchClick={() => setSearchOpen(true)}
                  user={user}
                  isOnline={isOnline}
                />

                <main
                  id="main-content"
                  role="main"
                  className="flex-1 p-4 lg:p-6 overflow-auto"
                  tabIndex={-1}
                >
                  <ErrorBoundary name="PageContent" title="Page Error">
                    <Suspense fallback={<PageLoader />}>
                      <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/events" element={<Activity />} />
                        <Route path="/actors" element={<ThreatActors />} />
                        {/* The panel is the detail view; the url selects which */}
                        <Route path="/actors/:actorKey" element={<ThreatActors />} />
                        <Route
                          path="/ransomware"
                          element={<Navigate to="/events?view=ransomware" replace />}
                        />
                        <Route
                          path="/incidents"
                          element={<Navigate to="/events?view=ransomware" replace />}
                        />
                        <Route path="/vulnerabilities" element={<Vulnerabilities />} />
                        <Route path="/advisories" element={<Advisories />} />
                        <Route path="/research" element={<VendorResearch />} />
                        <Route path="/sources" element={<Sources />} />
                        <Route path="/coverage" element={<Coverage />} />
                        <Route path="/iocs" element={<IOCs />} />
                        <Route
                          path="/bulk-search"
                          element={<Navigate to="/iocs?tab=bulk" replace />}
                        />
                        <Route
                          path="/custom-iocs"
                          element={<Navigate to="/iocs?tab=custom" replace />}
                        />
                        <Route path="/advanced-search" element={<AdvancedSearch />} />
                        <Route path="/techniques" element={<Techniques />} />
                        <Route path="/watchlists" element={<Watchlists />} />
                        <Route path="/alerts" element={<Alerts />} />
                        <Route path="/trends" element={<TrendAnalysis />} />
                        <Route path="/review" element={<ReviewQueue />} />
                        <Route path="/review/reading" element={<ReviewReading />} />
                        <Route path="/contested-claims" element={<ContestedClaims />} />
                        <Route path="/financial-crime" element={<FinancialCrime />} />
                        <Route path="/sanctions" element={<Sanctions />} />
                        <Route path="/ransom-payments" element={<RansomPayments />} />
                        <Route path="/disclosures" element={<Disclosures />} />
                        <Route path="/upper-midwest" element={<UpperMidwest />} />
                        <Route path="/threat-hunts" element={<ThreatHunts />} />
                        <Route path="/api-docs" element={<ApiDocs />} />
                        <Route path="/reports" element={<Reports />} />
                        <Route path="/investigations" element={<Investigations />} />
                        <Route path="/assets" element={<Assets />} />
                        <Route path="/audit-logs" element={<AuditLogs />} />
                        <Route path="/status" element={<Status />} />
                        <Route path="/webhooks" element={<Webhooks />} />
                        <Route path="/vendors" element={<Vendors />} />
                        <Route path="/benchmarks" element={<Benchmarks />} />
                        <Route path="/chat" element={<ChatIntegrations />} />
                        <Route path="/compare" element={<Compare />} />
                        <Route path="/help" element={<Help />} />
                        <Route path="/settings" element={<SettingsLayout />} />
                        <Route path="/ops" element={<OpsDashboard />} />
                        <Route path="/patterns" element={<Patterns />} />
                        <Route path="/attack-chains" element={<AttackChains />} />
                        <Route path="/geographic-analysis" element={<GeographicAnalysis />} />
                        {/* Redirect auth pages to dashboard if already logged in */}
                        <Route path="/auth" element={<Navigate to="/" replace />} />
                        <Route path="/login" element={<Navigate to="/" replace />} />
                        <Route path="/register" element={<Navigate to="/" replace />} />
                        {/* Sign-in, and the links in sign-up and OAuth mail, land here */}
                        <Route path="/dashboard" element={<Navigate to="/" replace />} />
                        {/*
                            Without this, an unmatched path signed in matched no
                            route and <main> rendered nothing at all: sidebar and
                            header intact, content blank. A visitor cannot tell
                            that apart from a page that failed to load.
                          */}
                        <Route path="*" element={<NotFound signedIn />} />
                      </Routes>
                    </Suspense>
                  </ErrorBoundary>
                </main>

                <SiteFooter />

                {/* Offline indicator */}
                {!isOnline && (
                  <div className="fixed bottom-4 right-4 bg-yellow-900/90 text-yellow-200 px-4 py-2 rounded-lg text-sm flex items-center gap-2">
                    <span className="w-2 h-2 bg-yellow-400 rounded-full"></span>
                    Offline - Using cached data
                  </div>
                )}
              </div>
            </div>

            {/* Search Modal */}
            <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

            {/* Keyboard Shortcuts Help Modal */}
            <KeyboardShortcutsModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />

            {/* Personalization Wizard - shows for first-time users, takes priority over tour */}
            {(shouldShowPersonalization || showPersonalization) && (
              <PersonalizationWizard
                onComplete={() => {
                  setShowPersonalization(false)
                  dismissPersonalization()
                }}
                onSkip={() => {
                  setShowPersonalization(false)
                  dismissPersonalization()
                }}
              />
            )}

            {/* Onboarding Tour - only shows after personalization check completes and wizard is not needed */}
            {!personalizationLoading && !shouldShowPersonalization && !showPersonalization && (
              <OnboardingTour />
            )}

            {/* Terms Update Modal - blocks app until terms are accepted */}
            {!termsLoading && needsTermsAcceptance && (
              <TermsUpdateModal
                termsVersion={termsVersion}
                onAccept={handleAcceptTerms}
                accepting={acceptingTerms}
                error={termsError}
              />
            )}

            {/* Session Warning Modal - shows before timeout */}
            {showSessionWarning && warningInfo && (
              <SessionWarningModal
                minutes={warningInfo.minutes}
                onExtend={extendSession}
                onDismiss={dismissSessionWarning}
              />
            )}
          </div>
        </FocusModeProvider>
      </ToastProvider>
    </TenantProvider>
  )
}

// Inner component that uses demo context
function AppContent() {
  const { user, loading: authLoading } = useAuth()
  const { isDemoMode } = useDemo()

  // Show loading state while checking auth
  if (authLoading) {
    return <AuthLoader />
  }

  // Demo mode bypasses auth - show protected app with demo data
  if (isDemoMode) {
    return (
      <ErrorBoundary name="AppRoot" title="Application Error">
        <ProtectedApp />
      </ErrorBoundary>
    )
  }

  // Auth gate: show public layout if not authenticated
  if (!user) {
    return <PublicLayout />
  }

  // Show protected app for authenticated users
  return (
    <ErrorBoundary name="AppRoot" title="Application Error">
      <ProtectedApp />
    </ErrorBoundary>
  )
}

function App() {
  // The skip link lives in index.html, outside React. Public pages each render
  // their own <main> without a fixed id, so focus the first one (ideas#300).
  useEffect(() => {
    const link = document.querySelector('a.vigil-skip-link')
    link?.addEventListener('click', skipToMain)
    return () => link?.removeEventListener('click', skipToMain)
  }, [])

  return (
    <DemoProvider>
      <AppContent />
    </DemoProvider>
  )
}

export default App
